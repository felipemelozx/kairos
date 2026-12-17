package com.felipemelozx.kairos.controller;

import com.felipemelozx.kairos.dto.request.CreateProjectRequest;
import com.felipemelozx.kairos.dto.request.CreateTimeBlockRequest;
import com.felipemelozx.kairos.dto.request.LogWorkSessionRequest;
import com.felipemelozx.kairos.dto.request.LoginRequest;
import com.felipemelozx.kairos.dto.request.RegisterRequest;
import com.felipemelozx.kairos.dto.response.ApiResponse;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.jdbc.test.autoconfigure.AutoConfigureTestDatabase;
import org.springframework.boot.resttestclient.TestRestTemplate;
import org.springframework.boot.resttestclient.autoconfigure.AutoConfigureTestRestTemplate;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@AutoConfigureTestRestTemplate
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Testcontainers
class MetricsControllerIntegrationTest {

    private static final String ALLOWED_ORIGIN = "http://localhost:3000";

    @Container
    static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:16.8-alpine");

    @DynamicPropertySource
    static void configureProperties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", postgres::getJdbcUrl);
        registry.add("spring.datasource.username", postgres::getUsername);
        registry.add("spring.datasource.password", postgres::getPassword);
        registry.add("spring.datasource.driver-class-name", () -> "org.postgresql.Driver");
        registry.add("spring.flyway.enabled", () -> "true");
        registry.add("spring.flyway.baseline-on-migrate", () -> "true");
        registry.add("spring.flyway.locations", () -> "classpath:db/migration");
    }

    @Autowired
    private TestRestTemplate restTemplate;

    @Test
    void shouldReturn401WhenNotAuthenticated() {
        HttpHeaders headers = new HttpHeaders();
        headers.setAccept(List.of(MediaType.APPLICATION_JSON));

        ResponseEntity<String> response = restTemplate.exchange(
                "/metrics/review?startDate=2026-10-01&endDate=2026-10-07",
                HttpMethod.GET,
                new HttpEntity<>(headers),
                String.class);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
    }

    @Test
    void shouldReturn400WhenRangeIsInvalid() {
        LoginSession session = login(uniqueEmail());

        ResponseEntity<ApiResponse> response = restTemplate.exchange(
                "/metrics/review?startDate=2026-10-10&endDate=2026-10-01",
                HttpMethod.GET,
                new HttpEntity<>(readHeaders(session)),
                ApiResponse.class);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
    }

    @Test
    void shouldAggregateMetricsAndIsolateOwners() {
        LoginSession userA = login(uniqueEmail());
        LoginSession userB = login(uniqueEmail());

        String projectAId = createProject(userA, "Core Backend", "#0F766E");
        String projectBId = createProject(userB, "User B Project", "#1D4ED8");

        LocalDate today = LocalDate.now(ZoneOffset.UTC);
        LocalDate yesterday = today.minusDays(1);
        Instant day1Start = yesterday.atTime(9, 0).toInstant(ZoneOffset.UTC);
        Instant day1End = yesterday.atTime(11, 0).toInstant(ZoneOffset.UTC); // 120m planned
        Instant day2Start = today.atTime(10, 0).toInstant(ZoneOffset.UTC);
        Instant day2End = today.atTime(11, 0).toInstant(ZoneOffset.UTC); // 60m planned

        createTimeBlock(userA, "User A Block 1", day1Start, day1End, UUID.fromString(projectAId));
        createTimeBlock(userA, "User A Unassigned", day2Start, day2End, null);
        logWorkSession(userA, day1Start, day1Start.plusSeconds(90 * 60L), 90, UUID.fromString(projectAId));
        logWorkSession(userA, day2Start, day2Start.plusSeconds(45 * 60L), 45, UUID.fromString(projectAId));

        // User B data that must NOT leak into User A metrics
        createTimeBlock(userB, "User B Block", day1Start, day1End, UUID.fromString(projectBId));
        logWorkSession(userB, day1Start, day1Start.plusSeconds(180 * 60L), 180, UUID.fromString(projectBId));

        ResponseEntity<ApiResponse> responseA = restTemplate.exchange(
                "/metrics/review?startDate=" + yesterday + "&endDate=" + today,
                HttpMethod.GET,
                new HttpEntity<>(readHeaders(userA)),
                ApiResponse.class);

        assertThat(responseA.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(responseA.getBody()).isNotNull();
        assertThat(responseA.getBody().success()).isTrue();

        Map<String, Object> dataA = data(responseA);
        assertThat(((Number) dataA.get("totalPlannedMinutes")).longValue()).isEqualTo(180L);
        assertThat(((Number) dataA.get("totalExecutedMinutes")).longValue()).isEqualTo(135L);
        assertThat(((Number) dataA.get("totalDeltaMinutes")).longValue()).isEqualTo(-45L);
        assertThat(((Number) dataA.get("totalPlannedHours")).doubleValue()).isEqualTo(3.0);
        assertThat(((Number) dataA.get("totalExecutedHours")).doubleValue()).isEqualTo(2.25);
        assertThat(((Number) dataA.get("totalDeltaHours")).doubleValue()).isEqualTo(-0.75);
        assertThat(((Number) dataA.get("activeDays")).intValue()).isEqualTo(2);
        assertThat(((Number) dataA.get("currentStreakDays")).intValue()).isEqualTo(2);
        assertThat(((Number) dataA.get("longestStreakDays")).intValue()).isEqualTo(2);

        @SuppressWarnings("unchecked")
        List<Map<String, Object>> dailyA = (List<Map<String, Object>>) dataA.get("dailyBreakdown");
        assertThat(dailyA).hasSize(2);

        @SuppressWarnings("unchecked")
        List<Map<String, Object>> projectsA = (List<Map<String, Object>>) dataA.get("projectBreakdown");
        assertThat(projectsA).hasSize(2);
        assertThat(projectsA.get(0).get("projectName")).isEqualTo("Core Backend");
        assertThat(projectsA.get(1).get("projectName")).isEqualTo("Unassigned");
        assertThat(projectsA).noneMatch(p -> "User B Project".equals(p.get("projectName")));

        ResponseEntity<ApiResponse> responseB = restTemplate.exchange(
                "/metrics/review?startDate=" + yesterday + "&endDate=" + today,
                HttpMethod.GET,
                new HttpEntity<>(readHeaders(userB)),
                ApiResponse.class);

        assertThat(responseB.getStatusCode()).isEqualTo(HttpStatus.OK);
        Map<String, Object> dataB = data(responseB);
        assertThat(((Number) dataB.get("totalPlannedMinutes")).longValue()).isEqualTo(120L);
        assertThat(((Number) dataB.get("totalExecutedMinutes")).longValue()).isEqualTo(180L);
        assertThat(((Number) dataB.get("activeDays")).intValue()).isEqualTo(1);
    }

    private String createProject(LoginSession session, String name, String color) {
        ResponseEntity<ApiResponse> response = restTemplate.postForEntity("/projects",
                new HttpEntity<>(new CreateProjectRequest(name, "desc", color), mutationHeaders(session)),
                ApiResponse.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        return (String) data(response).get("id");
    }

    private void createTimeBlock(LoginSession session, String title, Instant start, Instant end, UUID projectId) {
        ResponseEntity<ApiResponse> response = restTemplate.postForEntity("/time-blocks",
                new HttpEntity<>(new CreateTimeBlockRequest(title, start, end, projectId, null),
                        mutationHeaders(session)),
                ApiResponse.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CREATED);
    }

    private void logWorkSession(LoginSession session, Instant start, Instant end, int durationMinutes, UUID projectId) {
        ResponseEntity<ApiResponse> response = restTemplate.postForEntity("/work-sessions",
                new HttpEntity<>(new LogWorkSessionRequest(start, end, durationMinutes, projectId, null, null),
                        mutationHeaders(session)),
                ApiResponse.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CREATED);
    }

    private LoginSession login(String email) {
        restTemplate.postForEntity("/auth/register",
                new RegisterRequest(email, "password123", "Test User"), ApiResponse.class);
        ResponseEntity<ApiResponse> login = restTemplate.postForEntity("/auth/login",
                new LoginRequest(email, "password123"), ApiResponse.class);
        return new LoginSession(cookieValue(login, "ACCESS_TOKEN"), cookieValue(login, "CSRF_TOKEN"));
    }

    private HttpHeaders readHeaders(LoginSession session) {
        HttpHeaders headers = new HttpHeaders();
        headers.add(HttpHeaders.COOKIE, "ACCESS_TOKEN=" + session.accessToken());
        return headers;
    }

    private HttpHeaders mutationHeaders(LoginSession session) {
        HttpHeaders headers = new HttpHeaders();
        headers.add(HttpHeaders.COOKIE,
                "ACCESS_TOKEN=" + session.accessToken() + "; CSRF_TOKEN=" + session.csrfToken());
        headers.add("X-CSRF-Token", session.csrfToken());
        headers.add(HttpHeaders.ORIGIN, ALLOWED_ORIGIN);
        return headers;
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> data(ResponseEntity<ApiResponse> response) {
        return (Map<String, Object>) response.getBody().data();
    }

    private String cookieValue(ResponseEntity<?> response, String name) {
        List<String> cookies = response.getHeaders().get(HttpHeaders.SET_COOKIE);
        if (cookies == null) {
            return "";
        }
        return cookies.stream()
                .filter(cookie -> cookie.startsWith(name + "="))
                .map(cookie -> cookie.substring(name.length() + 1).split(";")[0])
                .findFirst()
                .orElse("");
    }

    private String uniqueEmail() {
        return "metrics-" + UUID.randomUUID() + "@example.com";
    }

    private record LoginSession(String accessToken, String csrfToken) {
    }
}
