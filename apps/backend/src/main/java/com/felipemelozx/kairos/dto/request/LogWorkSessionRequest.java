package com.felipemelozx.kairos.dto.request;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.util.UUID;

public record LogWorkSessionRequest(
        @NotNull(message = "Started at is required")
        Instant startedAt,

        @NotNull(message = "Ended at is required")
        Instant endedAt,

        Integer durationMinutes,

        UUID projectId,

        UUID timeBlockId,

        @Size(max = 1000, message = "Notes must not exceed 1000 characters")
        String notes
) {
}
