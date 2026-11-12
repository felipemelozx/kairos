package com.felipemelozx.kairos.dto.response;

import com.felipemelozx.kairos.entity.WorkSession;

import java.time.Instant;
import java.util.UUID;

public record WorkSessionResponse(
        UUID id,
        UUID userId,
        Instant startedAt,
        Instant endedAt,
        int durationMinutes,
        UUID projectId,
        UUID timeBlockId,
        String notes,
        Instant createdAt
) {
    public static WorkSessionResponse from(WorkSession ws) {
        return new WorkSessionResponse(
                ws.getId(),
                ws.getUserId(),
                ws.getStartedAt(),
                ws.getEndedAt(),
                ws.getDurationMinutes(),
                ws.getProjectId(),
                ws.getTimeBlockId(),
                ws.getNotes(),
                ws.getCreatedAt()
        );
    }
}
