package com.felipemelozx.kairos.dto.response;

import java.time.LocalDate;

public record DailyReviewMetric(
        LocalDate date,
        long plannedMinutes,
        long executedMinutes,
        long deltaMinutes,
        double plannedHours,
        double executedHours,
        double deltaHours,
        boolean activeDay
) {
}
