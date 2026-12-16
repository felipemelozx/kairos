package com.felipemelozx.kairos.controller;

import com.felipemelozx.kairos.common.ErrorCode;
import com.felipemelozx.kairos.common.Result;
import com.felipemelozx.kairos.dto.request.LogWorkSessionRequest;
import com.felipemelozx.kairos.dto.response.ApiResponse;
import com.felipemelozx.kairos.dto.response.WorkSessionResponse;
import com.felipemelozx.kairos.service.WorkSessionService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.userdetails.UserDetails;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class WorkSessionControllerTest {

    @Mock
    private WorkSessionService workSessionService;

    private WorkSessionController controller;

    @BeforeEach
    void setUp() {
        controller = new WorkSessionController(workSessionService);
    }

    @Test
    void shouldLogSessionSuccessfully() {
        UUID userId = UUID.randomUUID();
        UserDetails principal = mock(UserDetails.class);
        when(principal.getUsername()).thenReturn(userId.toString());

        Instant startedAt = Instant.parse("2026-09-24T10:00:00Z");
        Instant endedAt = Instant.parse("2026-09-24T10:45:00Z");
        LogWorkSessionRequest request = new LogWorkSessionRequest(
                startedAt, endedAt, 45, null, null, "Focus note");

        WorkSessionResponse expectedResponse = new WorkSessionResponse(
                UUID.randomUUID(), userId, startedAt, endedAt, 45, null, null, "Focus note", Instant.now());

        when(workSessionService.logSession(request, userId)).thenReturn(Result.ok(expectedResponse));

        ResponseEntity<ApiResponse<WorkSessionResponse>> response = controller.log(request, principal);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().success()).isTrue();
        assertThat(response.getBody().data()).isEqualTo(expectedResponse);
    }

    @Test
    void shouldReturn401WhenPrincipalIsNull() {
        LogWorkSessionRequest request = new LogWorkSessionRequest(
                Instant.now(), Instant.now().plusSeconds(60), 1, null, null, null);

        ResponseEntity<ApiResponse<WorkSessionResponse>> response = controller.log(request, null);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().success()).isFalse();
        assertThat(response.getBody().error().code()).isEqualTo(ErrorCode.UNAUTHORIZED.code());
    }

    @Test
    void shouldReturn400WhenServiceReturnsInvalidTimeRange() {
        UUID userId = UUID.randomUUID();
        UserDetails principal = mock(UserDetails.class);
        when(principal.getUsername()).thenReturn(userId.toString());

        LogWorkSessionRequest request = new LogWorkSessionRequest(
                Instant.now(), Instant.now().minusSeconds(60), null, null, null, null);

        when(workSessionService.logSession(request, userId))
                .thenReturn(Result.err(ErrorCode.INVALID_TIME_RANGE, "Ended at must not be before started at"));

        ResponseEntity<ApiResponse<WorkSessionResponse>> response = controller.log(request, principal);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().success()).isFalse();
        assertThat(response.getBody().error().code()).isEqualTo(ErrorCode.INVALID_TIME_RANGE.code());
    }

    @Test
    void shouldReturn404WhenServiceReturnsNotFoundOnLog() {
        UUID userId = UUID.randomUUID();
        UserDetails principal = mock(UserDetails.class);
        when(principal.getUsername()).thenReturn(userId.toString());

        UUID projectId = UUID.randomUUID();
        LogWorkSessionRequest request = new LogWorkSessionRequest(
                Instant.now(), Instant.now().plusSeconds(60), 1, projectId, null, null);

        when(workSessionService.logSession(request, userId))
                .thenReturn(Result.err(ErrorCode.NOT_FOUND, "Project not found"));

        ResponseEntity<ApiResponse<WorkSessionResponse>> response = controller.log(request, principal);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().success()).isFalse();
        assertThat(response.getBody().error().code()).isEqualTo(ErrorCode.NOT_FOUND.code());
    }

    @Test
    void shouldListSessionsSuccessfully() {
        UUID userId = UUID.randomUUID();
        UserDetails principal = mock(UserDetails.class);
        when(principal.getUsername()).thenReturn(userId.toString());

        Instant from = Instant.parse("2026-09-01T00:00:00Z");
        Instant to = Instant.parse("2026-09-30T23:59:59Z");
        UUID projectId = UUID.randomUUID();

        WorkSessionResponse session = new WorkSessionResponse(
                UUID.randomUUID(), userId, from, to, 60, projectId, null, null, Instant.now());

        when(workSessionService.listSessions(from, to, projectId, userId))
                .thenReturn(Result.ok(List.of(session)));

        ResponseEntity<ApiResponse<List<WorkSessionResponse>>> response =
                controller.list(from, to, projectId, principal);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().success()).isTrue();
        assertThat(response.getBody().data()).hasSize(1);
    }

    @Test
    void shouldGetSessionSuccessfully() {
        UUID userId = UUID.randomUUID();
        UUID sessionId = UUID.randomUUID();
        UserDetails principal = mock(UserDetails.class);
        when(principal.getUsername()).thenReturn(userId.toString());

        WorkSessionResponse session = new WorkSessionResponse(
                sessionId, userId, Instant.now(), Instant.now().plusSeconds(1800), 30, null, null, null, Instant.now());

        when(workSessionService.getSession(sessionId, userId)).thenReturn(Result.ok(session));

        ResponseEntity<ApiResponse<WorkSessionResponse>> response = controller.get(sessionId, principal);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().success()).isTrue();
        assertThat(response.getBody().data().id()).isEqualTo(sessionId);
    }

    @Test
    void shouldReturn404WhenGetSessionNotFound() {
        UUID userId = UUID.randomUUID();
        UUID sessionId = UUID.randomUUID();
        UserDetails principal = mock(UserDetails.class);
        when(principal.getUsername()).thenReturn(userId.toString());

        when(workSessionService.getSession(sessionId, userId))
                .thenReturn(Result.err(ErrorCode.NOT_FOUND, "Work session not found"));

        ResponseEntity<ApiResponse<WorkSessionResponse>> response = controller.get(sessionId, principal);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().success()).isFalse();
    }

    @Test
    void shouldDeleteSessionSuccessfully() {
        UUID userId = UUID.randomUUID();
        UUID sessionId = UUID.randomUUID();
        UserDetails principal = mock(UserDetails.class);
        when(principal.getUsername()).thenReturn(userId.toString());

        when(workSessionService.deleteSession(sessionId, userId)).thenReturn(Result.ok(null));

        ResponseEntity<ApiResponse<Void>> response = controller.delete(sessionId, principal);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().success()).isTrue();
    }

    @Test
    void shouldReturn404WhenDeleteSessionNotFound() {
        UUID userId = UUID.randomUUID();
        UUID sessionId = UUID.randomUUID();
        UserDetails principal = mock(UserDetails.class);
        when(principal.getUsername()).thenReturn(userId.toString());

        when(workSessionService.deleteSession(sessionId, userId))
                .thenReturn(Result.err(ErrorCode.NOT_FOUND, "Work session not found"));

        ResponseEntity<ApiResponse<Void>> response = controller.delete(sessionId, principal);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().success()).isFalse();
    }
}
