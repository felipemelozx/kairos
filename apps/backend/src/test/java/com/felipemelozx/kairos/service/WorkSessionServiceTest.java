package com.felipemelozx.kairos.service;

import com.felipemelozx.kairos.common.AppError;
import com.felipemelozx.kairos.common.ErrorCode;
import com.felipemelozx.kairos.common.Result;
import com.felipemelozx.kairos.dto.request.LogWorkSessionRequest;
import com.felipemelozx.kairos.dto.response.WorkSessionResponse;
import com.felipemelozx.kairos.entity.Project;
import com.felipemelozx.kairos.entity.TimeBlock;
import com.felipemelozx.kairos.entity.WorkSession;
import com.felipemelozx.kairos.repository.ProjectRepository;
import com.felipemelozx.kairos.repository.TimeBlockRepository;
import com.felipemelozx.kairos.repository.WorkSessionRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.lang.reflect.Method;
import java.time.Instant;
import java.util.Arrays;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class WorkSessionServiceTest {

    @Mock
    private WorkSessionRepository workSessionRepository;

    @Mock
    private ProjectRepository projectRepository;

    @Mock
    private TimeBlockRepository timeBlockRepository;

    @InjectMocks
    private WorkSessionService workSessionService;

    @Test
    void shouldLogSessionWithExplicitDuration() {
        UUID userId = UUID.randomUUID();
        Instant startedAt = Instant.parse("2026-09-24T10:00:00Z");
        Instant endedAt = Instant.parse("2026-09-24T10:45:00Z");
        LogWorkSessionRequest request = new LogWorkSessionRequest(
                startedAt, endedAt, 45, null, null, "Focus work");

        when(workSessionRepository.save(any(WorkSession.class))).thenAnswer(invocation -> {
            WorkSession ws = invocation.getArgument(0);
            ws.setId(UUID.randomUUID());
            return ws;
        });

        WorkSessionResponse response = assertOk(workSessionService.logSession(request, userId));

        assertThat(response.userId()).isEqualTo(userId);
        assertThat(response.startedAt()).isEqualTo(startedAt);
        assertThat(response.endedAt()).isEqualTo(endedAt);
        assertThat(response.durationMinutes()).isEqualTo(45);
        assertThat(response.notes()).isEqualTo("Focus work");
        assertThat(response.projectId()).isNull();
        assertThat(response.timeBlockId()).isNull();

        ArgumentCaptor<WorkSession> captor = ArgumentCaptor.forClass(WorkSession.class);
        verify(workSessionRepository).save(captor.capture());
        assertThat(captor.getValue().getDurationMinutes()).isEqualTo(45);
    }

    @Test
    void shouldCalculateDurationAutomaticallyWhenNullOrZero() {
        UUID userId = UUID.randomUUID();
        Instant startedAt = Instant.parse("2026-09-24T10:00:00Z");
        Instant endedAt = Instant.parse("2026-09-24T11:15:00Z"); // 75 minutes
        LogWorkSessionRequest request = new LogWorkSessionRequest(
                startedAt, endedAt, null, null, null, "Null duration");

        when(workSessionRepository.save(any(WorkSession.class))).thenAnswer(invocation -> {
            WorkSession ws = invocation.getArgument(0);
            ws.setId(UUID.randomUUID());
            return ws;
        });

        WorkSessionResponse response = assertOk(workSessionService.logSession(request, userId));
        assertThat(response.durationMinutes()).isEqualTo(75);

        LogWorkSessionRequest requestZero = new LogWorkSessionRequest(
                startedAt, endedAt, 0, null, null, "Zero duration");
        WorkSessionResponse responseZero = assertOk(workSessionService.logSession(requestZero, userId));
        assertThat(responseZero.durationMinutes()).isEqualTo(75);
    }

    @Test
    void shouldRejectWhenEndedAtBeforeStartedAt() {
        UUID userId = UUID.randomUUID();
        Instant startedAt = Instant.parse("2026-09-24T11:00:00Z");
        Instant endedAt = Instant.parse("2026-09-24T10:00:00Z");
        LogWorkSessionRequest request = new LogWorkSessionRequest(
                startedAt, endedAt, 60, null, null, null);

        AppError error = assertErr(workSessionService.logSession(request, userId));

        assertThat(error.code()).isEqualTo(ErrorCode.INVALID_TIME_RANGE.code());
        verify(workSessionRepository, never()).save(any());
    }

    @Test
    void shouldLogSessionWithValidProject() {
        UUID userId = UUID.randomUUID();
        UUID projectId = UUID.randomUUID();
        Instant startedAt = Instant.parse("2026-09-24T10:00:00Z");
        Instant endedAt = Instant.parse("2026-09-24T10:30:00Z");

        Project project = new Project();
        project.setId(projectId);
        project.setUserId(userId);

        when(projectRepository.findByIdAndUserIdAndDeletedAtIsNull(projectId, userId))
                .thenReturn(Optional.of(project));
        when(workSessionRepository.save(any(WorkSession.class))).thenAnswer(invocation -> {
            WorkSession ws = invocation.getArgument(0);
            ws.setId(UUID.randomUUID());
            return ws;
        });

        LogWorkSessionRequest request = new LogWorkSessionRequest(
                startedAt, endedAt, 30, projectId, null, null);

        WorkSessionResponse response = assertOk(workSessionService.logSession(request, userId));
        assertThat(response.projectId()).isEqualTo(projectId);
    }

    @Test
    void shouldRejectWhenProjectNotFoundOrNotOwned() {
        UUID userId = UUID.randomUUID();
        UUID projectId = UUID.randomUUID();
        Instant startedAt = Instant.parse("2026-09-24T10:00:00Z");
        Instant endedAt = Instant.parse("2026-09-24T10:30:00Z");

        when(projectRepository.findByIdAndUserIdAndDeletedAtIsNull(projectId, userId))
                .thenReturn(Optional.empty());

        LogWorkSessionRequest request = new LogWorkSessionRequest(
                startedAt, endedAt, 30, projectId, null, null);

        AppError error = assertErr(workSessionService.logSession(request, userId));
        assertThat(error.code()).isEqualTo(ErrorCode.NOT_FOUND.code());
        verify(workSessionRepository, never()).save(any());
    }

    @Test
    void shouldInheritProjectIdFromTimeBlockWhenNotExplicitlyProvided() {
        UUID userId = UUID.randomUUID();
        UUID timeBlockId = UUID.randomUUID();
        UUID inheritedProjectId = UUID.randomUUID();
        Instant startedAt = Instant.parse("2026-09-24T10:00:00Z");
        Instant endedAt = Instant.parse("2026-09-24T10:30:00Z");

        TimeBlock block = new TimeBlock();
        block.setId(timeBlockId);
        block.setUserId(userId);
        block.setProjectId(inheritedProjectId);

        when(timeBlockRepository.findByIdAndUserIdAndDeletedAtIsNull(timeBlockId, userId))
                .thenReturn(Optional.of(block));
        when(workSessionRepository.save(any(WorkSession.class))).thenAnswer(invocation -> {
            WorkSession ws = invocation.getArgument(0);
            ws.setId(UUID.randomUUID());
            return ws;
        });

        LogWorkSessionRequest request = new LogWorkSessionRequest(
                startedAt, endedAt, 30, null, timeBlockId, "Inherit project");

        WorkSessionResponse response = assertOk(workSessionService.logSession(request, userId));
        assertThat(response.projectId()).isEqualTo(inheritedProjectId);
        assertThat(response.timeBlockId()).isEqualTo(timeBlockId);
    }

    @Test
    void shouldPreserveExplicitProjectIdWhenTimeBlockAlsoProvided() {
        UUID userId = UUID.randomUUID();
        UUID explicitProjectId = UUID.randomUUID();
        UUID timeBlockId = UUID.randomUUID();
        Instant startedAt = Instant.parse("2026-09-24T10:00:00Z");
        Instant endedAt = Instant.parse("2026-09-24T10:30:00Z");

        Project project = new Project();
        project.setId(explicitProjectId);
        project.setUserId(userId);

        TimeBlock block = new TimeBlock();
        block.setId(timeBlockId);
        block.setUserId(userId);
        block.setProjectId(UUID.randomUUID()); // different project in block

        when(projectRepository.findByIdAndUserIdAndDeletedAtIsNull(explicitProjectId, userId))
                .thenReturn(Optional.of(project));
        when(timeBlockRepository.findByIdAndUserIdAndDeletedAtIsNull(timeBlockId, userId))
                .thenReturn(Optional.of(block));
        when(workSessionRepository.save(any(WorkSession.class))).thenAnswer(invocation -> {
            WorkSession ws = invocation.getArgument(0);
            ws.setId(UUID.randomUUID());
            return ws;
        });

        LogWorkSessionRequest request = new LogWorkSessionRequest(
                startedAt, endedAt, 30, explicitProjectId, timeBlockId, null);

        WorkSessionResponse response = assertOk(workSessionService.logSession(request, userId));
        assertThat(response.projectId()).isEqualTo(explicitProjectId);
        assertThat(response.timeBlockId()).isEqualTo(timeBlockId);
    }

    @Test
    void shouldRejectWhenTimeBlockNotFoundOrNotOwned() {
        UUID userId = UUID.randomUUID();
        UUID timeBlockId = UUID.randomUUID();
        Instant startedAt = Instant.parse("2026-09-24T10:00:00Z");
        Instant endedAt = Instant.parse("2026-09-24T10:30:00Z");

        when(timeBlockRepository.findByIdAndUserIdAndDeletedAtIsNull(timeBlockId, userId))
                .thenReturn(Optional.empty());

        LogWorkSessionRequest request = new LogWorkSessionRequest(
                startedAt, endedAt, 30, null, timeBlockId, null);

        AppError error = assertErr(workSessionService.logSession(request, userId));
        assertThat(error.code()).isEqualTo(ErrorCode.NOT_FOUND.code());
        verify(workSessionRepository, never()).save(any());
    }

    @Test
    void shouldListSessionsWithFilters() {
        UUID userId = UUID.randomUUID();
        Instant from = Instant.parse("2026-09-01T00:00:00Z");
        Instant to = Instant.parse("2026-09-30T23:59:59Z");
        UUID projectId = UUID.randomUUID();

        WorkSession ws = new WorkSession();
        ws.setId(UUID.randomUUID());
        ws.setUserId(userId);
        ws.setStartedAt(from.plusSeconds(3600));
        ws.setEndedAt(from.plusSeconds(7200));
        ws.setDurationMinutes(60);
        ws.setProjectId(projectId);
        ws.setCreatedAt(Instant.now());

        when(workSessionRepository.findByUserIdWithFilters(userId, projectId, from, to))
                .thenReturn(List.of(ws));

        List<WorkSessionResponse> list = assertOk(workSessionService.listSessions(from, to, projectId, userId));
        assertThat(list).hasSize(1);
        assertThat(list.get(0).id()).isEqualTo(ws.getId());
    }

    @Test
    void shouldRejectListWhenToBeforeFrom() {
        UUID userId = UUID.randomUUID();
        Instant from = Instant.parse("2026-09-30T00:00:00Z");
        Instant to = Instant.parse("2026-09-01T00:00:00Z");

        AppError error = assertErr(workSessionService.listSessions(from, to, null, userId));
        assertThat(error.code()).isEqualTo(ErrorCode.INVALID_TIME_RANGE.code());
        verify(workSessionRepository, never()).findByUserIdWithFilters(any(), any(), any(), any());
    }

    @Test
    void shouldGetSessionByIdAndUserId() {
        UUID userId = UUID.randomUUID();
        UUID sessionId = UUID.randomUUID();

        WorkSession ws = new WorkSession();
        ws.setId(sessionId);
        ws.setUserId(userId);
        ws.setStartedAt(Instant.now());
        ws.setEndedAt(Instant.now().plusSeconds(1800));
        ws.setDurationMinutes(30);
        ws.setCreatedAt(Instant.now());

        when(workSessionRepository.findByIdAndUserId(sessionId, userId)).thenReturn(Optional.of(ws));

        WorkSessionResponse response = assertOk(workSessionService.getSession(sessionId, userId));
        assertThat(response.id()).isEqualTo(sessionId);
    }

    @Test
    void shouldReturnNotFoundWhenSessionDoesNotExistOrBelongsToAnotherUser() {
        UUID userId = UUID.randomUUID();
        UUID sessionId = UUID.randomUUID();

        when(workSessionRepository.findByIdAndUserId(sessionId, userId)).thenReturn(Optional.empty());

        AppError error = assertErr(workSessionService.getSession(sessionId, userId));
        assertThat(error.code()).isEqualTo(ErrorCode.NOT_FOUND.code());
    }

    @Test
    void shouldDeleteSessionPhysically() {
        UUID userId = UUID.randomUUID();
        UUID sessionId = UUID.randomUUID();

        WorkSession ws = new WorkSession();
        ws.setId(sessionId);
        ws.setUserId(userId);

        when(workSessionRepository.findByIdAndUserId(sessionId, userId)).thenReturn(Optional.of(ws));

        assertOk(workSessionService.deleteSession(sessionId, userId));

        verify(workSessionRepository).delete(ws);
    }

    @Test
    void shouldReturnNotFoundWhenDeletingNonExistentSession() {
        UUID userId = UUID.randomUUID();
        UUID sessionId = UUID.randomUUID();

        when(workSessionRepository.findByIdAndUserId(sessionId, userId)).thenReturn(Optional.empty());

        AppError error = assertErr(workSessionService.deleteSession(sessionId, userId));
        assertThat(error.code()).isEqualTo(ErrorCode.NOT_FOUND.code());
        verify(workSessionRepository, never()).delete(any());
    }

    @Test
    void verifyImmutabilityNoUpdateMethodExists() {
        // Work sessions are strictly immutable: once logged, they cannot be updated
        List<String> methodNames = Arrays.stream(WorkSessionService.class.getDeclaredMethods())
                .map(Method::getName)
                .toList();

        assertThat(methodNames)
                .noneMatch(name -> name.toLowerCase().contains("update"))
                .noneMatch(name -> name.toLowerCase().contains("patch"))
                .noneMatch(name -> name.toLowerCase().contains("edit"));
    }

    private static <T> T assertOk(Result<T> result) {
        if (result instanceof Result.Ok<T> ok) {
            return ok.value();
        }
        throw new AssertionError("Expected Ok, got: " + ((Result.Err<T>) result).error());
    }

    private static AppError assertErr(Result<?> result) {
        if (result instanceof Result.Err<?> err) {
            return err.error();
        }
        throw new AssertionError("Expected Err, got: " + result);
    }
}
