package com.felipemelozx.kairos.controller;

import com.felipemelozx.kairos.common.ErrorCode;
import com.felipemelozx.kairos.common.Result;
import com.felipemelozx.kairos.dto.response.ApiResponse;
import com.felipemelozx.kairos.dto.response.DailyReviewMetric;
import com.felipemelozx.kairos.dto.response.ProjectReviewMetric;
import com.felipemelozx.kairos.dto.response.ReviewMetricsResponse;
import com.felipemelozx.kairos.exception.GlobalExceptionHandler;
import com.felipemelozx.kairos.service.ReviewMetricsService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.core.MethodParameter;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.bind.support.WebDataBinderFactory;
import org.springframework.web.context.request.NativeWebRequest;
import org.springframework.web.method.support.HandlerMethodArgumentResolver;
import org.springframework.web.method.support.ModelAndViewContainer;

import java.security.Principal;
import java.time.LocalDate;
import java.util.Collections;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class MetricsControllerTest {

    @Mock
    private ReviewMetricsService reviewMetricsService;

    private MetricsController controller;
    private MockMvc mockMvc;
    private UUID userId;
    private UserDetails userDetails;

    @BeforeEach
    void setUp() {
        controller = new MetricsController(reviewMetricsService);
        HandlerMethodArgumentResolver authenticationPrincipalResolver = new HandlerMethodArgumentResolver() {
            @Override
            public boolean supportsParameter(MethodParameter parameter) {
                return parameter.hasParameterAnnotation(AuthenticationPrincipal.class);
            }

            @Override
            public Object resolveArgument(MethodParameter parameter, ModelAndViewContainer mavContainer,
                                          NativeWebRequest webRequest, WebDataBinderFactory binderFactory) {
                Principal principal = webRequest.getUserPrincipal();
                if (principal instanceof Authentication authentication) {
                    return authentication.getPrincipal();
                }
                return null;
            }
        };

        mockMvc = MockMvcBuilders.standaloneSetup(controller)
                .setCustomArgumentResolvers(authenticationPrincipalResolver)
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
        userId = UUID.randomUUID();
        userDetails = new User(userId.toString(), "", Collections.emptyList());
    }

    @Test
    void shouldReturn200WithReviewMetrics() throws Exception {
        LocalDate start = LocalDate.of(2026, 10, 1);
        LocalDate end = LocalDate.of(2026, 10, 2);
        UUID projectId = UUID.randomUUID();

        ReviewMetricsResponse metrics = new ReviewMetricsResponse(
                start,
                end,
                120,
                90,
                -30,
                2.0,
                1.5,
                -0.5,
                1,
                1,
                3,
                List.of(
                        new DailyReviewMetric(start, 60, 90, 30, 1.0, 1.5, 0.5, true),
                        new DailyReviewMetric(end, 60, 0, -60, 1.0, 0.0, -1.0, false)
                ),
                List.of(
                        new ProjectReviewMetric(projectId, "Deep Work", "#0F766E", 120, 90, -30, 2.0, 1.5, -0.5)
                )
        );

        when(reviewMetricsService.getReviewMetrics(userId, start, end)).thenReturn(Result.ok(metrics));

        mockMvc.perform(get("/metrics/review")
                        .param("startDate", "2026-10-01")
                        .param("endDate", "2026-10-02")
                        .principal(new UsernamePasswordAuthenticationToken(userDetails, null)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.totalPlannedMinutes").value(120))
                .andExpect(jsonPath("$.data.totalExecutedMinutes").value(90))
                .andExpect(jsonPath("$.data.totalDeltaMinutes").value(-30))
                .andExpect(jsonPath("$.data.activeDays").value(1))
                .andExpect(jsonPath("$.data.currentStreakDays").value(1))
                .andExpect(jsonPath("$.data.longestStreakDays").value(3))
                .andExpect(jsonPath("$.data.dailyBreakdown.length()").value(2))
                .andExpect(jsonPath("$.data.projectBreakdown[0].projectName").value("Deep Work"));
    }

    @Test
    void shouldReturn401WhenPrincipalIsNullOrInvalid() {
        LocalDate start = LocalDate.of(2026, 10, 1);
        LocalDate end = LocalDate.of(2026, 10, 7);

        ResponseEntity<ApiResponse<ReviewMetricsResponse>> nullPrincipal =
                controller.getReviewMetrics(start, end, null);
        assertThat(nullPrincipal.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(nullPrincipal.getBody()).isNotNull();
        assertThat(nullPrincipal.getBody().error().code()).isEqualTo(ErrorCode.UNAUTHORIZED.code());

        UserDetails invalidPrincipal = mock(UserDetails.class);
        when(invalidPrincipal.getUsername()).thenReturn("not-a-uuid");
        ResponseEntity<ApiResponse<ReviewMetricsResponse>> invalidResponse =
                controller.getReviewMetrics(start, end, invalidPrincipal);
        assertThat(invalidResponse.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        verifyNoInteractions(reviewMetricsService);
    }

    @Test
    void shouldReturn400WhenServiceRejectsDateRange() throws Exception {
        LocalDate start = LocalDate.of(2026, 10, 10);
        LocalDate end = LocalDate.of(2026, 10, 1);

        when(reviewMetricsService.getReviewMetrics(userId, start, end))
                .thenReturn(Result.err(ErrorCode.INVALID_TIME_RANGE, "End date must not be before start date"));

        mockMvc.perform(get("/metrics/review")
                        .param("startDate", "2026-10-10")
                        .param("endDate", "2026-10-01")
                        .principal(new UsernamePasswordAuthenticationToken(userDetails, null)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value(ErrorCode.INVALID_TIME_RANGE.code()));
    }

    @Test
    void shouldReturn400WhenQueryParamsMissingOrMalformed() throws Exception {
        mockMvc.perform(get("/metrics/review")
                        .param("startDate", "2026-10-01")
                        .principal(new UsernamePasswordAuthenticationToken(userDetails, null)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("VALIDATION_ERROR"));

        mockMvc.perform(get("/metrics/review")
                        .param("startDate", "not-a-date")
                        .param("endDate", "2026-10-02")
                        .principal(new UsernamePasswordAuthenticationToken(userDetails, null)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("VALIDATION_ERROR"));
    }
}
