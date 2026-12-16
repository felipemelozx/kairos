package com.felipemelozx.kairos.service;

import com.felipemelozx.kairos.entity.TimeBlock;
import com.felipemelozx.kairos.entity.TimeBlockSeries;
import com.felipemelozx.kairos.repository.TimeBlockRepository;
import com.felipemelozx.kairos.repository.TimeBlockSeriesRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.scheduling.annotation.Scheduled;

import java.lang.reflect.Method;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.Collections;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class SeriesRollForwardServiceTest {

    private static final Instant FIXED_NOW = Instant.parse("2026-09-25T00:00:00Z");
    private static final Clock FIXED_CLOCK = Clock.fixed(FIXED_NOW, ZoneOffset.UTC);

    @Mock
    private TimeBlockSeriesRepository seriesRepository;

    @Mock
    private TimeBlockRepository timeBlockRepository;

    private SeriesRollForwardService rollForwardService;

    @BeforeEach
    void setUp() {
        rollForwardService = new SeriesRollForwardService(seriesRepository, timeBlockRepository, FIXED_CLOCK);
    }

    @Test
    void shouldExtendIndefiniteSeriesSkippingExisting() {
        TimeBlockSeries series = indefiniteSeries("DAILY", LocalDate.parse("2026-09-01"));
        TimeBlock existing = storedBlock(series, Instant.parse("2026-09-01T09:00:00Z"));
        when(seriesRepository.findActiveForRollForward(LocalDate.parse("2026-09-25")))
                .thenReturn(List.of(series));
        when(seriesRepository.findById(series.getId())).thenReturn(Optional.of(series));
        when(timeBlockRepository.findBySeriesIdAndUserIdAndDeletedAtIsNullOrderByStartDateTimeAsc(
                series.getId(), series.getUserId())).thenReturn(List.of(existing));

        int created = rollForwardService.extendIndefiniteSeries();

        // Incremental: window starts 2026-09-02, horizon 2027-09-25 -> capped at 366 new.
        assertThat(created).isEqualTo(366);
        @SuppressWarnings("unchecked")
        ArgumentCaptor<List<TimeBlock>> blocks = ArgumentCaptor.forClass(List.class);
        verify(timeBlockRepository).saveAll(blocks.capture());
        assertThat(blocks.getValue()).hasSize(366);
        assertThat(blocks.getValue().get(0).getStartDateTime()).isEqualTo(Instant.parse("2026-09-02T09:00:00Z"));
        assertThat(blocks.getValue()).allMatch(b -> b.getSeriesId().equals(series.getId()));
        assertThat(blocks.getValue()).allMatch(b -> !b.isOverride());
    }

    @Test
    void shouldResumeOldSeriesNearHorizon() {
        // FIX-002 regression: series older than 366 days must still reach the horizon.
        TimeBlockSeries series = indefiniteSeries("DAILY", LocalDate.parse("2024-01-01"));
        TimeBlock last = storedBlock(series, Instant.parse("2026-09-20T09:00:00Z"));
        when(seriesRepository.findActiveForRollForward(LocalDate.parse("2026-09-25")))
                .thenReturn(List.of(series));
        when(seriesRepository.findById(series.getId())).thenReturn(Optional.of(series));
        when(timeBlockRepository.findBySeriesIdAndUserIdAndDeletedAtIsNullOrderByStartDateTimeAsc(
                series.getId(), series.getUserId())).thenReturn(List.of(last));

        int created = rollForwardService.extendIndefiniteSeries();

        assertThat(created).isPositive();
        ArgumentCaptor<List<TimeBlock>> blocks = ArgumentCaptor.forClass(List.class);
        verify(timeBlockRepository).saveAll(blocks.capture());
        assertThat(blocks.getValue().get(0).getStartDateTime())
                .isEqualTo(Instant.parse("2026-09-21T09:00:00Z"));
    }

    @Test
    void shouldDoNothingWhenFullyMaterialized() {
        TimeBlockSeries series = indefiniteSeries("SINGLE", LocalDate.parse("2026-09-01"));
        TimeBlock existing = storedBlock(series, Instant.parse("2026-09-01T09:00:00Z"));
        when(seriesRepository.findActiveForRollForward(LocalDate.parse("2026-09-25")))
                .thenReturn(List.of(series));
        when(seriesRepository.findById(series.getId())).thenReturn(Optional.of(series));

        int created = rollForwardService.extendIndefiniteSeries();

        assertThat(created).isZero();
        verify(timeBlockRepository, never()).saveAll(any());
    }

    @Test
    void shouldSkipSeriesWithInvalidPattern() {
        TimeBlockSeries series = indefiniteSeries("DAILY", LocalDate.parse("2026-09-01"));
        series.setPattern("broken");
        when(seriesRepository.findActiveForRollForward(LocalDate.parse("2026-09-25")))
                .thenReturn(List.of(series));
        when(seriesRepository.findById(series.getId())).thenReturn(Optional.of(series));

        int created = rollForwardService.extendIndefiniteSeries();

        assertThat(created).isZero();
        verify(timeBlockRepository, never()).saveAll(any());
    }

    @Test
    void shouldHaveConfiguredCronAnnotationOnRollForwardMethod() throws NoSuchMethodException {
        Method method = SeriesRollForwardService.class.getMethod("rollForward");
        Scheduled scheduled = method.getAnnotation(Scheduled.class);

        assertThat(scheduled).isNotNull();
        assertThat(scheduled.cron()).isEqualTo("${kairos.scheduling.roll-forward-cron:0 0 3 * * *}");
    }

    @Test
    void shouldExecuteRollForwardCronMethodSuccessfully() {
        TimeBlockSeries series = indefiniteSeries("DAILY", LocalDate.parse("2026-09-24"));
        when(seriesRepository.findActiveForRollForward(LocalDate.parse("2026-09-25"))).thenReturn(List.of(series));
        when(seriesRepository.findById(series.getId())).thenReturn(Optional.of(series));
        when(timeBlockRepository.findBySeriesIdAndUserIdAndDeletedAtIsNullOrderByStartDateTimeAsc(
                series.getId(), series.getUserId())).thenReturn(Collections.emptyList());

        rollForwardService.rollForward();

        verify(timeBlockRepository).saveAll(any());
    }

    @Test
    void shouldHandleEmptySeriesListGracefully() {
        when(seriesRepository.findActiveForRollForward(LocalDate.parse("2026-09-25")))
                .thenReturn(Collections.emptyList());

        rollForwardService.rollForward();

        int created = rollForwardService.extendIndefiniteSeries();
        assertThat(created).isZero();
        verify(timeBlockRepository, never()).saveAll(any());
    }

    @Test
    void shouldSkipDeletedOrMissingSeries() {
        TimeBlockSeries deleted = indefiniteSeries("DAILY", LocalDate.parse("2026-09-01"));
        deleted.setDeletedAt(FIXED_NOW);
        TimeBlockSeries missing = indefiniteSeries("DAILY", LocalDate.parse("2026-09-01"));
        when(seriesRepository.findActiveForRollForward(LocalDate.parse("2026-09-25")))
                .thenReturn(List.of(deleted, missing));
        when(seriesRepository.findById(deleted.getId())).thenReturn(Optional.of(deleted));
        when(seriesRepository.findById(missing.getId())).thenReturn(Optional.empty());

        int created = rollForwardService.extendIndefiniteSeries();

        assertThat(created).isZero();
        verify(timeBlockRepository, never()).saveAll(any());
    }

    @Test
    void shouldContinueProcessingWhenOneSeriesHasCorruptedPattern() {
        TimeBlockSeries corruptedSeries = indefiniteSeries("DAILY", LocalDate.parse("2026-09-01"));
        corruptedSeries.setPattern("{invalid-json-pattern");

        TimeBlockSeries validSeries = indefiniteSeries("DAILY", LocalDate.parse("2026-09-25"));
        validSeries.setEndDate(LocalDate.parse("2026-09-25"));
        when(seriesRepository.findActiveForRollForward(LocalDate.parse("2026-09-25")))
                .thenReturn(List.of(corruptedSeries, validSeries));
        when(seriesRepository.findById(corruptedSeries.getId())).thenReturn(Optional.of(corruptedSeries));
        when(seriesRepository.findById(validSeries.getId())).thenReturn(Optional.of(validSeries));
        when(timeBlockRepository.findBySeriesIdAndUserIdAndDeletedAtIsNullOrderByStartDateTimeAsc(
                validSeries.getId(), validSeries.getUserId())).thenReturn(Collections.emptyList());

        SeriesRollForwardService.RollForwardResult result = rollForwardService.processRollForward();

        assertThat(result.seriesChecked()).isEqualTo(2);
        assertThat(result.occurrencesCreated()).isEqualTo(1);
        verify(timeBlockRepository).saveAll(any());
    }

    @Test
    void shouldSafelyHandleUnexpectedExceptionInSeriesProcessing() {
        TimeBlockSeries failingSeries = indefiniteSeries("DAILY", LocalDate.parse("2026-09-01"));
        TimeBlockSeries healthySeries = indefiniteSeries("DAILY", LocalDate.parse("2026-09-25"));
        healthySeries.setEndDate(LocalDate.parse("2026-09-25"));

        when(seriesRepository.findActiveForRollForward(LocalDate.parse("2026-09-25")))
                .thenReturn(List.of(failingSeries, healthySeries));
        when(seriesRepository.findById(failingSeries.getId())).thenReturn(Optional.of(failingSeries));
        when(seriesRepository.findById(healthySeries.getId())).thenReturn(Optional.of(healthySeries));
        when(timeBlockRepository.findBySeriesIdAndUserIdAndDeletedAtIsNullOrderByStartDateTimeAsc(
                failingSeries.getId(), failingSeries.getUserId()))
                .thenThrow(new RuntimeException("Simulated repository failure"));
        when(timeBlockRepository.findBySeriesIdAndUserIdAndDeletedAtIsNullOrderByStartDateTimeAsc(
                healthySeries.getId(), healthySeries.getUserId()))
                .thenReturn(Collections.emptyList());

        SeriesRollForwardService.RollForwardResult result = rollForwardService.processRollForward();

        assertThat(result.seriesChecked()).isEqualTo(2);
        assertThat(result.occurrencesCreated()).isEqualTo(1);
        verify(timeBlockRepository).saveAll(any());
    }

    @Test
    void shouldRespectFiniteEndDateBeforeHorizonAndSkipWhenAlreadyAtEnd() {
        TimeBlockSeries series = indefiniteSeries("DAILY", LocalDate.parse("2026-09-25"));
        series.setEndDate(LocalDate.parse("2026-09-27"));
        series.setVersion(1L);
        assertThat(series.getVersion()).isEqualTo(1L);

        when(seriesRepository.findActiveForRollForward(LocalDate.parse("2026-09-25")))
                .thenReturn(List.of(series));
        when(seriesRepository.findById(series.getId())).thenReturn(Optional.of(series));
        when(timeBlockRepository.findBySeriesIdAndUserIdAndDeletedAtIsNullOrderByStartDateTimeAsc(
                series.getId(), series.getUserId())).thenReturn(List.of());

        int created = rollForwardService.extendIndefiniteSeries();

        assertThat(created).isEqualTo(3);

        // Now mark up to endDate as materialized -> windowStart > horizon -> 0 created
        TimeBlock last = storedBlock(series, Instant.parse("2026-09-27T09:00:00Z"));
        when(timeBlockRepository.findBySeriesIdAndUserIdAndDeletedAtIsNullOrderByStartDateTimeAsc(
                series.getId(), series.getUserId())).thenReturn(List.of(last));

        assertThat(rollForwardService.extendIndefiniteSeries()).isZero();
    }

    @Test
    void shouldUseSelfProxyAndContinueAfterDataIntegrityViolation() {
        @SuppressWarnings("unchecked")
        org.springframework.beans.factory.ObjectProvider<SeriesRollForwardService> provider =
                org.mockito.Mockito.mock(org.springframework.beans.factory.ObjectProvider.class);
        SeriesRollForwardService proxied = new SeriesRollForwardService(
                seriesRepository, timeBlockRepository, FIXED_CLOCK, provider);
        SeriesRollForwardService delegate = org.mockito.Mockito.mock(SeriesRollForwardService.class);
        when(provider.getObject()).thenReturn(delegate);

        TimeBlockSeries conflictSeries = indefiniteSeries("DAILY", LocalDate.parse("2026-09-01"));
        TimeBlockSeries okSeries = indefiniteSeries("DAILY", LocalDate.parse("2026-09-01"));
        when(seriesRepository.findActiveForRollForward(LocalDate.parse("2026-09-25")))
                .thenReturn(List.of(conflictSeries, okSeries));
        when(delegate.extendOneSeries(conflictSeries.getId(), LocalDate.parse("2027-09-25"), FIXED_NOW))
                .thenThrow(new org.springframework.dao.DataIntegrityViolationException("dup"));
        when(delegate.extendOneSeries(okSeries.getId(), LocalDate.parse("2027-09-25"), FIXED_NOW))
                .thenReturn(5);

        int created = proxied.extendIndefiniteSeries();

        assertThat(created).isEqualTo(5);
    }

    @Test
    void shouldReturnZeroWhenNoDatesMatchRemainingWindow() {
        // 2026-09-25 is Friday (day 5); series asks only for Monday (day 1) ending 2026-09-26
        TimeBlockSeries series = indefiniteSeries("WEEKLY_WEEKDAYS", LocalDate.parse("2026-09-25"));
        series.setEndDate(LocalDate.parse("2026-09-26"));
        series.setPattern("{\"type\":\"WEEKLY_WEEKDAYS\",\"weekdays\":[1],\"time\":\"09:00\",\"durationMinutes\":60}");
        when(seriesRepository.findActiveForRollForward(LocalDate.parse("2026-09-25")))
                .thenReturn(List.of(series));
        when(seriesRepository.findById(series.getId())).thenReturn(Optional.of(series));
        when(timeBlockRepository.findBySeriesIdAndUserIdAndDeletedAtIsNullOrderByStartDateTimeAsc(
                series.getId(), series.getUserId())).thenReturn(List.of());

        int created = rollForwardService.extendIndefiniteSeries();

        assertThat(created).isZero();
        verify(timeBlockRepository, never()).saveAll(any());
    }

    @Test
    void shouldConstructWithDefaultClockAndProvider() {
        @SuppressWarnings("unchecked")
        org.springframework.beans.factory.ObjectProvider<SeriesRollForwardService> provider =
                org.mockito.Mockito.mock(org.springframework.beans.factory.ObjectProvider.class);
        SeriesRollForwardService service = new SeriesRollForwardService(
                seriesRepository, timeBlockRepository, provider);
        when(seriesRepository.findActiveForRollForward(any(LocalDate.class))).thenReturn(List.of());

        service.rollForward();

        verify(seriesRepository).findActiveForRollForward(any(LocalDate.class));
    }

    private TimeBlockSeries indefiniteSeries(String type, LocalDate start) {
        TimeBlockSeries series = new TimeBlockSeries();
        series.setId(UUID.randomUUID());
        series.setUserId(UUID.randomUUID());
        series.setTitle("Ingles");
        series.setStartDate(start);
        series.setEndDate(null);
        series.setPattern("{\"type\":\"" + type + "\",\"time\":\"09:00\",\"durationMinutes\":60}");
        series.setCreatedAt(FIXED_NOW);
        return series;
    }

    private TimeBlock storedBlock(TimeBlockSeries series, Instant start) {
        TimeBlock block = new TimeBlock();
        block.setId(UUID.randomUUID());
        block.setUserId(series.getUserId());
        block.setTitle(series.getTitle());
        block.setStartDateTime(start);
        block.setEndDateTime(start.plusSeconds(3600));
        block.setSeriesId(series.getId());
        block.setOverride(false);
        block.setCreatedAt(FIXED_NOW);
        return block;
    }
}
