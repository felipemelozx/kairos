package com.felipemelozx.kairos.dto.response;

import java.util.UUID;

public record ProjectReviewMetric(
        UUID projectId,
        String projectName,
        String projectColor,
        long plannedMinutes,
        long executedMinutes,
        long deltaMinutes,
        double plannedHours,
        double executedHours,
        double deltaHours
) {
}
