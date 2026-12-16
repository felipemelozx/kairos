package com.felipemelozx.kairos.service;

import com.felipemelozx.kairos.common.ErrorCode;
import com.felipemelozx.kairos.common.Result;
import com.felipemelozx.kairos.dto.request.LogWorkSessionRequest;
import com.felipemelozx.kairos.dto.response.WorkSessionResponse;
import com.felipemelozx.kairos.entity.TimeBlock;
import com.felipemelozx.kairos.entity.WorkSession;
import com.felipemelozx.kairos.repository.ProjectRepository;
import com.felipemelozx.kairos.repository.TimeBlockRepository;
import com.felipemelozx.kairos.repository.WorkSessionRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Service
public class WorkSessionService {

    private static final Logger log = LoggerFactory.getLogger(WorkSessionService.class);

    private final WorkSessionRepository workSessionRepository;
    private final ProjectRepository projectRepository;
    private final TimeBlockRepository timeBlockRepository;

    public WorkSessionService(
            WorkSessionRepository workSessionRepository,
            ProjectRepository projectRepository,
            TimeBlockRepository timeBlockRepository) {
        this.workSessionRepository = workSessionRepository;
        this.projectRepository = projectRepository;
        this.timeBlockRepository = timeBlockRepository;
    }

    @Transactional
    public Result<WorkSessionResponse> logSession(LogWorkSessionRequest request, UUID userId) {
        log.info("Logging work session for userId={}", userId);

        if (request.endedAt().isBefore(request.startedAt())) {
            log.warn("Invalid time range: startedAt={}, endedAt={}", request.startedAt(), request.endedAt());
            return Result.err(ErrorCode.INVALID_TIME_RANGE, "Ended at must not be before started at");
        }

        UUID resolvedProjectId = request.projectId();
        if (resolvedProjectId != null) {
            if (projectRepository.findByIdAndUserIdAndDeletedAtIsNull(resolvedProjectId, userId).isEmpty()) {
                log.warn("Project not found or deleted: projectId={}, userId={}", resolvedProjectId, userId);
                return Result.err(ErrorCode.NOT_FOUND, "Project not found");
            }
        }

        if (request.timeBlockId() != null) {
            Optional<TimeBlock> maybeBlock = timeBlockRepository.findByIdAndUserIdAndDeletedAtIsNull(request.timeBlockId(), userId);
            if (maybeBlock.isEmpty()) {
                log.warn("Time block not found or deleted: timeBlockId={}, userId={}", request.timeBlockId(), userId);
                return Result.err(ErrorCode.NOT_FOUND, "Time block not found");
            }
            TimeBlock block = maybeBlock.get();
            if (resolvedProjectId == null && block.getProjectId() != null) {
                resolvedProjectId = block.getProjectId();
            }
        }

        int durationMinutes = (request.durationMinutes() != null && request.durationMinutes() > 0)
                ? request.durationMinutes()
                : (int) Duration.between(request.startedAt(), request.endedAt()).toMinutes();

        WorkSession session = new WorkSession();
        session.setUserId(userId);
        session.setStartedAt(request.startedAt());
        session.setEndedAt(request.endedAt());
        session.setDurationMinutes(durationMinutes);
        session.setProjectId(resolvedProjectId);
        session.setTimeBlockId(request.timeBlockId());
        session.setNotes(request.notes());
        session.setCreatedAt(Instant.now());

        WorkSession saved = workSessionRepository.save(session);
        log.info("Work session logged: id={}, userId={}, durationMinutes={}", saved.getId(), userId, durationMinutes);
        return Result.ok(WorkSessionResponse.from(saved));
    }

    @Transactional(readOnly = true)
    public Result<List<WorkSessionResponse>> listSessions(Instant from, Instant to, UUID projectId, UUID userId) {
        log.info("Listing work sessions for userId={}, projectId={}, from={}, to={}", userId, projectId, from, to);

        if (from != null && to != null && to.isBefore(from)) {
            log.warn("Invalid filter range: from={}, to={}", from, to);
            return Result.err(ErrorCode.INVALID_TIME_RANGE, "To datetime must not be before from datetime");
        }

        List<WorkSession> sessions = workSessionRepository.findByUserIdWithFilters(userId, projectId, from, to);
        List<WorkSessionResponse> result = sessions.stream().map(WorkSessionResponse::from).toList();
        log.info("Found {} work sessions for userId={}", result.size(), userId);
        return Result.ok(result);
    }

    @Transactional(readOnly = true)
    public Result<WorkSessionResponse> getSession(UUID sessionId, UUID userId) {
        log.info("Fetching work session: id={}, userId={}", sessionId, userId);
        return workSessionRepository.findByIdAndUserId(sessionId, userId)
                .map(ws -> Result.ok(WorkSessionResponse.from(ws)))
                .orElseGet(() -> {
                    log.warn("Work session not found: id={}, userId={}", sessionId, userId);
                    return Result.err(ErrorCode.NOT_FOUND, "Work session not found");
                });
    }

    @Transactional
    public Result<Void> deleteSession(UUID sessionId, UUID userId) {
        log.info("Deleting work session: id={}, userId={}", sessionId, userId);
        Optional<WorkSession> maybeSession = workSessionRepository.findByIdAndUserId(sessionId, userId);
        if (maybeSession.isEmpty()) {
            log.warn("Work session not found for deletion: id={}, userId={}", sessionId, userId);
            return Result.err(ErrorCode.NOT_FOUND, "Work session not found");
        }

        workSessionRepository.delete(maybeSession.get());
        log.info("Work session deleted physically: id={}, userId={}", sessionId, userId);
        return Result.ok(null);
    }
}
