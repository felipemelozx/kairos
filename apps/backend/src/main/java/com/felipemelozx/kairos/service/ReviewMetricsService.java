package com.felipemelozx.kairos.service;

import com.felipemelozx.kairos.common.ErrorCode;
import com.felipemelozx.kairos.common.Result;
import com.felipemelozx.kairos.dto.response.DailyReviewMetric;
import com.felipemelozx.kairos.dto.response.ProjectReviewMetric;
import com.felipemelozx.kairos.dto.response.ReviewMetricsResponse;
import com.felipemelozx.kairos.entity.Project;
import com.felipemelozx.kairos.entity.TimeBlock;
import com.felipemelozx.kairos.entity.WorkSession;
import com.felipemelozx.kairos.repository.ProjectRepository;
import com.felipemelozx.kairos.repository.TimeBlockRepository;
import com.felipemelozx.kairos.repository.WorkSessionRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
public class ReviewMetricsService {

    private static final Logger log = LoggerFactory.getLogger(ReviewMetricsService.class);
    private static final long MAX_RANGE_DAYS = 366;
    private static final String UNASSIGNED_PROJECT_NAME = "Unassigned";
    private static final String ARCHIVED_PROJECT_NAME = "Archived Project";
    private static final String FALLBACK_PROJECT_COLOR = "#A1A1AA";

    private final TimeBlockRepository timeBlockRepository;
    private final WorkSessionRepository workSessionRepository;
    private final ProjectRepository projectRepository;
    private final Clock clock;

    @Autowired
    public ReviewMetricsService(
            TimeBlockRepository timeBlockRepository,
            WorkSessionRepository workSessionRepository,
            ProjectRepository projectRepository) {
        this(timeBlockRepository, workSessionRepository, projectRepository, Clock.systemUTC());
    }

    public ReviewMetricsService(
            TimeBlockRepository timeBlockRepository,
            WorkSessionRepository workSessionRepository,
            ProjectRepository projectRepository,
            Clock clock) {
        this.timeBlockRepository = timeBlockRepository;
        this.workSessionRepository = workSessionRepository;
        this.projectRepository = projectRepository;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public Result<ReviewMetricsResponse> getReviewMetrics(UUID userId, LocalDate startDate, LocalDate endDate) {
        log.info("Computing review metrics for userId={}, startDate={}, endDate={}", userId, startDate, endDate);

        if (startDate == null || endDate == null) {
            log.warn("Missing date range parameters for userId={}: startDate={}, endDate={}", userId, startDate, endDate);
            return Result.err(ErrorCode.INVALID_TIME_RANGE, "Start date and end date are required");
        }
        if (endDate.isBefore(startDate)) {
            log.warn("Invalid date range for userId={}: endDate={} is before startDate={}", userId, endDate, startDate);
            return Result.err(ErrorCode.INVALID_TIME_RANGE, "End date must not be before start date");
        }
        if (ChronoUnit.DAYS.between(startDate, endDate) > MAX_RANGE_DAYS) {
            log.warn("Date range exceeds {} days for userId={}: startDate={}, endDate={}",
                    MAX_RANGE_DAYS, userId, startDate, endDate);
            return Result.err(ErrorCode.INVALID_TIME_RANGE, "Date range must not exceed 366 days");
        }

        Instant from = startDate.atStartOfDay(ZoneOffset.UTC).toInstant();
        Instant toExclusive = endDate.plusDays(1).atStartOfDay(ZoneOffset.UTC).toInstant();

        List<TimeBlock> blocks = timeBlockRepository
                .findByUserIdAndStartDateTimeGreaterThanEqualAndStartDateTimeLessThanAndDeletedAtIsNullOrderByStartDateTimeAsc(
                        userId, from, toExclusive);
        List<WorkSession> sessions = workSessionRepository
                .findByUserIdAndStartedAtGreaterThanEqualAndStartedAtLessThanOrderByStartedAtAsc(
                        userId, from, toExclusive);

        List<DailyReviewMetric> dailyBreakdown = buildDailyBreakdown(startDate, endDate, blocks, sessions);
        List<ProjectReviewMetric> projectBreakdown = buildProjectBreakdown(userId, blocks, sessions);

        long totalPlannedMinutes = 0;
        long totalExecutedMinutes = 0;
        int activeDays = 0;
        for (DailyReviewMetric day : dailyBreakdown) {
            totalPlannedMinutes += day.plannedMinutes();
            totalExecutedMinutes += day.executedMinutes();
            if (day.activeDay()) {
                activeDays++;
            }
        }
        long totalDeltaMinutes = totalExecutedMinutes - totalPlannedMinutes;

        Set<LocalDate> allActiveDates = extractAllActiveDates(userId);
        int currentStreakDays = computeCurrentStreak(allActiveDates, LocalDate.now(clock));
        int longestStreakDays = computeLongestStreak(allActiveDates);

        ReviewMetricsResponse response = new ReviewMetricsResponse(
                startDate,
                endDate,
                totalPlannedMinutes,
                totalExecutedMinutes,
                totalDeltaMinutes,
                toHours(totalPlannedMinutes),
                toHours(totalExecutedMinutes),
                toHours(totalDeltaMinutes),
                activeDays,
                currentStreakDays,
                longestStreakDays,
                dailyBreakdown,
                projectBreakdown
        );

        log.info("Computed review metrics for userId={}, plannedMinutes={}, executedMinutes={}, activeDays={}, currentStreakDays={}",
                userId, totalPlannedMinutes, totalExecutedMinutes, activeDays, currentStreakDays);
        return Result.ok(response);
    }

    private List<DailyReviewMetric> buildDailyBreakdown(
            LocalDate startDate,
            LocalDate endDate,
            List<TimeBlock> blocks,
            List<WorkSession> sessions) {
        Map<LocalDate, Long> plannedByDate = new HashMap<>();
        for (TimeBlock block : blocks) {
            LocalDate date = toUtcDate(block.getStartDateTime());
            long minutes = Math.max(0L, Duration.between(block.getStartDateTime(), block.getEndDateTime()).toMinutes());
            plannedByDate.merge(date, minutes, Long::sum);
        }

        Map<LocalDate, Long> executedByDate = new HashMap<>();
        Set<LocalDate> activeDatesInRange = new HashSet<>();
        for (WorkSession session : sessions) {
            LocalDate date = toUtcDate(session.getStartedAt());
            activeDatesInRange.add(date);
            executedByDate.merge(date, (long) session.getDurationMinutes(), Long::sum);
        }

        List<DailyReviewMetric> breakdown = new ArrayList<>();
        for (LocalDate current = startDate; !current.isAfter(endDate); current = current.plusDays(1)) {
            long planned = plannedByDate.getOrDefault(current, 0L);
            long executed = executedByDate.getOrDefault(current, 0L);
            long delta = executed - planned;
            breakdown.add(new DailyReviewMetric(
                    current,
                    planned,
                    executed,
                    delta,
                    toHours(planned),
                    toHours(executed),
                    toHours(delta),
                    activeDatesInRange.contains(current)
            ));
        }
        return breakdown;
    }

    private List<ProjectReviewMetric> buildProjectBreakdown(
            UUID userId,
            List<TimeBlock> blocks,
            List<WorkSession> sessions) {
        Map<UUID, long[]> totalsByProject = new HashMap<>();
        for (TimeBlock block : blocks) {
            long minutes = Math.max(0L, Duration.between(block.getStartDateTime(), block.getEndDateTime()).toMinutes());
            totalsByProject.computeIfAbsent(block.getProjectId(), ignored -> new long[2])[0] += minutes;
        }
        for (WorkSession session : sessions) {
            totalsByProject.computeIfAbsent(session.getProjectId(), ignored -> new long[2])[1] += session.getDurationMinutes();
        }

        if (totalsByProject.isEmpty()) {
            return List.of();
        }

        Map<UUID, Project> activeProjects = projectRepository.findByUserIdAndDeletedAtIsNull(userId).stream()
                .collect(Collectors.toMap(Project::getId, Function.identity(), (first, ignored) -> first));

        List<ProjectReviewMetric> metrics = new ArrayList<>(totalsByProject.size());
        for (Map.Entry<UUID, long[]> entry : totalsByProject.entrySet()) {
            UUID projectId = entry.getKey();
            long planned = entry.getValue()[0];
            long executed = entry.getValue()[1];
            long delta = executed - planned;

            String name;
            String color;
            if (projectId == null) {
                name = UNASSIGNED_PROJECT_NAME;
                color = FALLBACK_PROJECT_COLOR;
            } else {
                Project project = activeProjects.get(projectId);
                if (project != null) {
                    name = project.getName();
                    color = project.getColor();
                } else {
                    name = ARCHIVED_PROJECT_NAME;
                    color = FALLBACK_PROJECT_COLOR;
                }
            }

            metrics.add(new ProjectReviewMetric(
                    projectId,
                    name,
                    color,
                    planned,
                    executed,
                    delta,
                    toHours(planned),
                    toHours(executed),
                    toHours(delta)
            ));
        }

        metrics.sort(Comparator
                .comparingLong(ProjectReviewMetric::executedMinutes).reversed()
                .thenComparing(Comparator.comparingLong(ProjectReviewMetric::plannedMinutes).reversed())
                .thenComparing(ProjectReviewMetric::projectName));
        return metrics;
    }

    private Set<LocalDate> extractAllActiveDates(UUID userId) {
        return workSessionRepository.findByUserIdOrderByStartedAtDesc(userId).stream()
                .map(session -> toUtcDate(session.getStartedAt()))
                .collect(Collectors.toSet());
    }

    private static int computeCurrentStreak(Set<LocalDate> activeDates, LocalDate today) {
        LocalDate cursor;
        if (activeDates.contains(today)) {
            cursor = today;
        } else if (activeDates.contains(today.minusDays(1))) {
            cursor = today.minusDays(1);
        } else {
            return 0;
        }

        int streak = 0;
        while (activeDates.contains(cursor)) {
            streak++;
            cursor = cursor.minusDays(1);
        }
        return streak;
    }

    private static int computeLongestStreak(Set<LocalDate> activeDates) {
        if (activeDates.isEmpty()) {
            return 0;
        }
        List<LocalDate> sorted = activeDates.stream().sorted().toList();
        int longest = 1;
        int current = 1;
        for (int i = 1; i < sorted.size(); i++) {
            if (sorted.get(i).equals(sorted.get(i - 1).plusDays(1))) {
                current++;
                if (current > longest) {
                    longest = current;
                }
            } else {
                current = 1;
            }
        }
        return longest;
    }

    private static LocalDate toUtcDate(Instant instant) {
        return instant.atZone(ZoneOffset.UTC).toLocalDate();
    }

    private static double toHours(long minutes) {
        return Math.round((minutes / 60.0) * 100.0) / 100.0;
    }
}
