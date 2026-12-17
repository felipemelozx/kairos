package com.felipemelozx.kairos.dto.response;

import java.time.LocalDate;
import java.util.List;

public record ReviewMetricsResponse(
        LocalDate startDate,
        LocalDate endDate,
        long totalPlannedMinutes,
        long totalExecutedMinutes,
        long totalDeltaMinutes,
        double totalPlannedHours,
        double totalExecutedHours,
        double totalDeltaHours,
        int activeDays,
        int currentStreakDays,
        int longestStreakDays,
        List<DailyReviewMetric> dailyBreakdown,
        List<ProjectReviewMetric> projectBreakdown
) {
}
