package com.felipemelozx.kairos.service;

import com.felipemelozx.kairos.common.AppError;
import com.felipemelozx.kairos.common.ErrorCode;
import com.felipemelozx.kairos.common.Result;
import com.felipemelozx.kairos.dto.response.DailyReviewMetric;
import com.felipemelozx.kairos.dto.response.ProjectReviewMetric;
import com.felipemelozx.kairos.dto.response.ReviewMetricsResponse;
import com.felipemelozx.kairos.entity.Project;
import com.felipemelozx.kairos.entity.TimeBlock;
import com.felipemelozx.kairos.entity.WorkSession;
import com.felipemelozx.kairos.entity.enums.ProjectStatus;
import com.felipemelozx.kairos.repository.ProjectRepository;
import com.felipemelozx.kairos.repository.TimeBlockRepository;
import com.felipemelozx.kairos.repository.WorkSessionRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ReviewMetricsServiceTest {

    private static final Instant FIXED_NOW = Instant.parse("2026-10-10T12:00:00Z");
    private static final Clock FIXED_CLOCK = Clock.fixed(FIXED_NOW, ZoneOffset.UTC);

    @Mock
    private TimeBlockRepository timeBlockRepository;

    @Mock
    private WorkSessionRepository workSessionRepository;

    @Mock
    private ProjectRepository projectRepository;

    private ReviewMetricsService service;

    @BeforeEach
    void setUp() {
        service = new ReviewMetricsService(
                timeBlockRepository,
                workSessionRepository,
                projectRepository,
                FIXED_CLOCK);
    }

    @Test
    void shouldAggregateDailyAndProjectMetricsWithActiveTodayStreak() {
        UUID userId = UUID.randomUUID();
        UUID projectAId = UUID.randomUUID();
        UUID projectBId = UUID.randomUUID();
        UUID deletedProjectId = UUID.randomUUID();

        Project projectA = project(projectAId, userId, "Deep Focus", "#0F766E");
        Project projectB = project(projectBId, userId, "Meetings", "#FFD4B8");

        LocalDate startDate = LocalDate.of(2026, 10, 8);
        LocalDate endDate = LocalDate.of(2026, 10, 10);
        Instant from = Instant.parse("2026-10-08T00:00:00Z");
        Instant toExclusive = Instant.parse("2026-10-11T00:00:00Z");

        List<TimeBlock> blocks = List.of(
                timeBlock(userId, projectAId, "2026-10-08T09:00:00Z", "2026-10-08T11:00:00Z"), // 120m
                timeBlock(userId, projectBId, "2026-10-09T14:00:00Z", "2026-10-09T14:45:00Z"), // 45m
                timeBlock(userId, null, "2026-10-10T10:00:00Z", "2026-10-10T10:30:00Z") // 30m unassigned
        );

        WorkSession s1 = workSession(userId, projectAId, "2026-10-08T09:05:00Z", 90);
        WorkSession s2 = workSession(userId, deletedProjectId, "2026-10-09T15:00:00Z", 60);
        WorkSession s3 = workSession(userId, projectAId, "2026-10-10T08:00:00Z", 45);
        WorkSession sOlderStreak1 = workSession(userId, projectAId, "2026-10-01T08:00:00Z", 30);
        WorkSession sOlderStreak2 = workSession(userId, projectAId, "2026-10-02T08:00:00Z", 30);
        WorkSession sOlderStreak3 = workSession(userId, projectAId, "2026-10-03T08:00:00Z", 30);
        WorkSession sOlderStreak4 = workSession(userId, projectAId, "2026-10-04T08:00:00Z", 30);

        when(timeBlockRepository
                .findByUserIdAndStartDateTimeGreaterThanEqualAndStartDateTimeLessThanAndDeletedAtIsNullOrderByStartDateTimeAsc(
                        userId, from, toExclusive))
                .thenReturn(blocks);
        when(workSessionRepository
                .findByUserIdAndStartedAtGreaterThanEqualAndStartedAtLessThanOrderByStartedAtAsc(
                        userId, from, toExclusive))
                .thenReturn(List.of(s1, s2, s3));
        when(projectRepository.findByUserIdAndDeletedAtIsNull(userId))
                .thenReturn(List.of(projectA, projectB));
        when(workSessionRepository.findByUserIdOrderByStartedAtDesc(userId))
                .thenReturn(List.of(s3, s2, s1, sOlderStreak4, sOlderStreak3, sOlderStreak2, sOlderStreak1));

        ReviewMetricsResponse response = assertOk(service.getReviewMetrics(userId, startDate, endDate));

        assertThat(response.startDate()).isEqualTo(startDate);
        assertThat(response.endDate()).isEqualTo(endDate);
        assertThat(response.totalPlannedMinutes()).isEqualTo(195);
        assertThat(response.totalExecutedMinutes()).isEqualTo(195);
        assertThat(response.totalDeltaMinutes()).isEqualTo(0);
        assertThat(response.totalPlannedHours()).isEqualTo(3.25);
        assertThat(response.totalExecutedHours()).isEqualTo(3.25);
        assertThat(response.totalDeltaHours()).isEqualTo(0.0);
        assertThat(response.activeDays()).isEqualTo(3);
        assertThat(response.currentStreakDays()).isEqualTo(3);
        assertThat(response.longestStreakDays()).isEqualTo(4);

        assertThat(response.dailyBreakdown()).hasSize(3);
        DailyReviewMetric day1 = response.dailyBreakdown().get(0);
        assertThat(day1).isEqualTo(new DailyReviewMetric(
                LocalDate.of(2026, 10, 8), 120, 90, -30, 2.0, 1.5, -0.5, true));
        DailyReviewMetric day2 = response.dailyBreakdown().get(1);
        assertThat(day2).isEqualTo(new DailyReviewMetric(
                LocalDate.of(2026, 10, 9), 45, 60, 15, 0.75, 1.0, 0.25, true));
        DailyReviewMetric day3 = response.dailyBreakdown().get(2);
        assertThat(day3).isEqualTo(new DailyReviewMetric(
                LocalDate.of(2026, 10, 10), 30, 45, 15, 0.5, 0.75, 0.25, true));

        assertThat(response.projectBreakdown()).hasSize(4);
        assertThat(response.projectBreakdown().get(0)).isEqualTo(new ProjectReviewMetric(
                projectAId, "Deep Focus", "#0F766E", 120, 135, 15, 2.0, 2.25, 0.25));
        assertThat(response.projectBreakdown().get(1)).isEqualTo(new ProjectReviewMetric(
                deletedProjectId, "Archived Project", "#A1A1AA", 0, 60, 60, 0.0, 1.0, 1.0));
        assertThat(response.projectBreakdown().get(2)).isEqualTo(new ProjectReviewMetric(
                projectBId, "Meetings", "#FFD4B8", 45, 0, -45, 0.75, 0.0, -0.75));
        assertThat(response.projectBreakdown().get(3)).isEqualTo(new ProjectReviewMetric(
                null, "Unassigned", "#A1A1AA", 30, 0, -30, 0.5, 0.0, -0.5));
    }

    @Test
    void shouldUseYesterdayGracePeriodForCurrentStreakWhenTodayHasNoSessions() {
        UUID userId = UUID.randomUUID();
        LocalDate startDate = LocalDate.of(2026, 10, 8);
        LocalDate endDate = LocalDate.of(2026, 10, 10);

        when(timeBlockRepository
                .findByUserIdAndStartDateTimeGreaterThanEqualAndStartDateTimeLessThanAndDeletedAtIsNullOrderByStartDateTimeAsc(
                        any(), any(), any()))
                .thenReturn(List.of());
        when(workSessionRepository
                .findByUserIdAndStartedAtGreaterThanEqualAndStartedAtLessThanOrderByStartedAtAsc(
                        any(), any(), any()))
                .thenReturn(List.of());

        WorkSession yesterday1 = workSession(userId, null, "2026-10-09T09:00:00Z", 25);
        WorkSession yesterday2 = workSession(userId, null, "2026-10-09T16:00:00Z", 25);
        WorkSession dayBefore = workSession(userId, null, "2026-10-08T09:00:00Z", 30);
        when(workSessionRepository.findByUserIdOrderByStartedAtDesc(userId))
                .thenReturn(List.of(yesterday2, yesterday1, dayBefore));

        ReviewMetricsResponse response = assertOk(service.getReviewMetrics(userId, startDate, endDate));

        assertThat(response.currentStreakDays()).isEqualTo(2);
        assertThat(response.longestStreakDays()).isEqualTo(2);
        assertThat(response.activeDays()).isEqualTo(0);
    }

    @Test
    void shouldReturnZeroCurrentStreakWhenNeitherTodayNorYesterdayIsActive() {
        UUID userId = UUID.randomUUID();
        LocalDate startDate = LocalDate.of(2026, 10, 10);
        LocalDate endDate = LocalDate.of(2026, 10, 10);

        when(timeBlockRepository
                .findByUserIdAndStartDateTimeGreaterThanEqualAndStartDateTimeLessThanAndDeletedAtIsNullOrderByStartDateTimeAsc(
                        any(), any(), any()))
                .thenReturn(List.of());
        when(workSessionRepository
                .findByUserIdAndStartedAtGreaterThanEqualAndStartedAtLessThanOrderByStartedAtAsc(
                        any(), any(), any()))
                .thenReturn(List.of());

        WorkSession s1 = workSession(userId, null, "2026-10-05T10:00:00Z", 20);
        WorkSession s2 = workSession(userId, null, "2026-10-06T10:00:00Z", 20);
        WorkSession s3 = workSession(userId, null, "2026-10-07T10:00:00Z", 20);
        when(workSessionRepository.findByUserIdOrderByStartedAtDesc(userId))
                .thenReturn(List.of(s3, s2, s1));

        ReviewMetricsResponse response = assertOk(service.getReviewMetrics(userId, startDate, endDate));

        assertThat(response.currentStreakDays()).isEqualTo(0);
        assertThat(response.longestStreakDays()).isEqualTo(3);
    }

    @Test
    void shouldReturnEmptyBreakdownAndZeroTotalsWhenNoDataExists() {
        UUID userId = UUID.randomUUID();
        LocalDate startDate = LocalDate.of(2026, 10, 9);
        LocalDate endDate = LocalDate.of(2026, 10, 10);

        when(timeBlockRepository
                .findByUserIdAndStartDateTimeGreaterThanEqualAndStartDateTimeLessThanAndDeletedAtIsNullOrderByStartDateTimeAsc(
                        any(), any(), any()))
                .thenReturn(List.of());
        when(workSessionRepository
                .findByUserIdAndStartedAtGreaterThanEqualAndStartedAtLessThanOrderByStartedAtAsc(
                        any(), any(), any()))
                .thenReturn(List.of());
        when(workSessionRepository.findByUserIdOrderByStartedAtDesc(userId))
                .thenReturn(List.of());

        ReviewMetricsResponse response = assertOk(service.getReviewMetrics(userId, startDate, endDate));

        assertThat(response.totalPlannedMinutes()).isZero();
        assertThat(response.totalExecutedMinutes()).isZero();
        assertThat(response.totalDeltaMinutes()).isZero();
        assertThat(response.activeDays()).isZero();
        assertThat(response.currentStreakDays()).isZero();
        assertThat(response.longestStreakDays()).isZero();
        assertThat(response.dailyBreakdown()).hasSize(2);
        assertThat(response.dailyBreakdown()).allMatch(d -> !d.activeDay() && d.plannedMinutes() == 0 && d.executedMinutes() == 0);
        assertThat(response.projectBreakdown()).isEmpty();
    }

    @Test
    void shouldRejectNullDates() {
        UUID userId = UUID.randomUUID();

        AppError missingStart = assertErr(service.getReviewMetrics(userId, null, LocalDate.of(2026, 10, 10)));
        assertThat(missingStart.code()).isEqualTo(ErrorCode.INVALID_TIME_RANGE.code());

        AppError missingEnd = assertErr(service.getReviewMetrics(userId, LocalDate.of(2026, 10, 10), null));
        assertThat(missingEnd.code()).isEqualTo(ErrorCode.INVALID_TIME_RANGE.code());

        verify(timeBlockRepository, never())
                .findByUserIdAndStartDateTimeGreaterThanEqualAndStartDateTimeLessThanAndDeletedAtIsNullOrderByStartDateTimeAsc(
                        any(), any(), any());
    }

    @Test
    void shouldRejectEndDateBeforeStartDate() {
        UUID userId = UUID.randomUUID();

        AppError error = assertErr(service.getReviewMetrics(
                userId, LocalDate.of(2026, 10, 10), LocalDate.of(2026, 10, 9)));

        assertThat(error.code()).isEqualTo(ErrorCode.INVALID_TIME_RANGE.code());
        verify(workSessionRepository, never()).findByUserIdOrderByStartedAtDesc(any());
    }

    @Test
    void shouldRejectRangeExceeding366DaysAndAllowExact366Days() {
        UUID userId = UUID.randomUUID();
        LocalDate start = LocalDate.of(2025, 10, 10);

        AppError tooLong = assertErr(service.getReviewMetrics(userId, start, start.plusDays(367)));
        assertThat(tooLong.code()).isEqualTo(ErrorCode.INVALID_TIME_RANGE.code());

        when(timeBlockRepository
                .findByUserIdAndStartDateTimeGreaterThanEqualAndStartDateTimeLessThanAndDeletedAtIsNullOrderByStartDateTimeAsc(
                        any(), any(), any()))
                .thenReturn(List.of());
        when(workSessionRepository
                .findByUserIdAndStartedAtGreaterThanEqualAndStartedAtLessThanOrderByStartedAtAsc(
                        any(), any(), any()))
                .thenReturn(List.of());
        when(workSessionRepository.findByUserIdOrderByStartedAtDesc(userId))
                .thenReturn(List.of());

        ReviewMetricsResponse exactMax = assertOk(service.getReviewMetrics(userId, start, start.plusDays(366)));
        assertThat(exactMax.dailyBreakdown()).hasSize(367);
    }

    @Test
    void shouldConstructWithDefaultSystemClock() {
        ReviewMetricsService defaultService = new ReviewMetricsService(
                timeBlockRepository, workSessionRepository, projectRepository);
        UUID userId = UUID.randomUUID();
        LocalDate today = LocalDate.now(ZoneOffset.UTC);

        when(timeBlockRepository
                .findByUserIdAndStartDateTimeGreaterThanEqualAndStartDateTimeLessThanAndDeletedAtIsNullOrderByStartDateTimeAsc(
                        any(), any(), any()))
                .thenReturn(List.of());
        when(workSessionRepository
                .findByUserIdAndStartedAtGreaterThanEqualAndStartedAtLessThanOrderByStartedAtAsc(
                        any(), any(), any()))
                .thenReturn(List.of());
        when(workSessionRepository.findByUserIdOrderByStartedAtDesc(userId))
                .thenReturn(List.of());

        ReviewMetricsResponse response = assertOk(defaultService.getReviewMetrics(userId, today, today));
        assertThat(response.dailyBreakdown()).hasSize(1);
    }

    private static Project project(UUID id, UUID userId, String name, String color) {
        Project project = new Project();
        project.setId(id);
        project.setUserId(userId);
        project.setName(name);
        project.setColor(color);
        project.setStatus(ProjectStatus.ACTIVE);
        return project;
    }

    private static TimeBlock timeBlock(UUID userId, UUID projectId, String startIso, String endIso) {
        TimeBlock block = new TimeBlock();
        block.setId(UUID.randomUUID());
        block.setUserId(userId);
        block.setProjectId(projectId);
        block.setTitle("Block");
        block.setStartDateTime(Instant.parse(startIso));
        block.setEndDateTime(Instant.parse(endIso));
        return block;
    }

    private static WorkSession workSession(UUID userId, UUID projectId, String startedIso, int durationMinutes) {
        WorkSession session = new WorkSession();
        session.setId(UUID.randomUUID());
        session.setUserId(userId);
        session.setProjectId(projectId);
        Instant start = Instant.parse(startedIso);
        session.setStartedAt(start);
        session.setEndedAt(start.plusSeconds(durationMinutes * 60L));
        session.setDurationMinutes(durationMinutes);
        return session;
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
