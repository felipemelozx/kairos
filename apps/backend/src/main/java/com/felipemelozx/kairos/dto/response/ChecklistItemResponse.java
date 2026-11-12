package com.felipemelozx.kairos.dto.response;

import com.felipemelozx.kairos.entity.ChecklistItem;

import java.time.Instant;
import java.util.UUID;

public record ChecklistItemResponse(
        UUID id,
        UUID timeBlockId,
        String title,
        boolean done,
        Instant createdAt
) {
    public static ChecklistItemResponse from(ChecklistItem item) {
        return new ChecklistItemResponse(
                item.getId(),
                item.getTimeBlockId(),
                item.getTitle(),
                item.isDone(),
                item.getCreatedAt()
        );
    }
}
