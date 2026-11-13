package com.felipemelozx.kairos.service;

import com.felipemelozx.kairos.entity.TimeBlock;
import com.felipemelozx.kairos.entity.TimeBlockSeries;
import com.felipemelozx.kairos.repository.TimeBlockRepository;
import com.felipemelozx.kairos.repository.TimeBlockSeriesRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Extends indefinite series (endDate = null) up to the 12-month horizon.
 * Idempotent: occurrences already materialized are skipped, and the unique
 * partial index (series_id, start_datetime) WHERE deleted_at IS NULL
 * guards against concurrent duplicates.
 */
@Service
public class SeriesRollForwardService {

    private static final Logger log = LoggerFactory.getLogger(SeriesRollForwardService.class);

    private final TimeBlockSeriesRepository seriesRepository;
    private final TimeBlockRepository timeBlockRepository;
    private final Clock clock;

    public record RollForwardResult(int seriesChecked, int occurrencesCreated) {}

    @Autowired
    public SeriesRollForwardService(TimeBlockSeriesRepository seriesRepository,
            TimeBlockRepository timeBlockRepository) {
        this(seriesRepository, timeBlockRepository, Clock.systemUTC());
    }

    public SeriesRollForwardService(TimeBlockSeriesRepository seriesRepository,
            TimeBlockRepository timeBlockRepository,
            Clock clock) {
        this.seriesRepository = seriesRepository;
        this.timeBlockRepository = timeBlockRepository;
        this.clock = clock;
    }

    @Scheduled(cron = "${kairos.scheduling.roll-forward-cron:0 0 3 * * *}")
    @Transactional
    public void rollForward() {
        Instant startTimestamp = Instant.now(clock);
        long startTimeMs = System.currentTimeMillis();
        log.info("Starting series roll-forward at {}", startTimestamp);

        RollForwardResult result = processRollForward();

        long durationMs = System.currentTimeMillis() - startTimeMs;
        log.info("Series roll-forward completed in {} ms: {} series checked, {} total occurrences created",
                durationMs, result.seriesChecked(), result.occurrencesCreated());
    }

    int extendIndefiniteSeries() {
        return processRollForward().occurrencesCreated();
    }

    RollForwardResult processRollForward() {
        LocalDate horizon = LocalDate.now(clock).plusMonths(12);
        Instant now = Instant.now(clock);
        int created = 0;
        List<TimeBlockSeries> seriesList = seriesRepository.findByEndDateIsNullAndDeletedAtIsNull();
        int seriesChecked = seriesList.size();

        for (TimeBlockSeries series : seriesList) {
            try {
                Optional<RecurrenceRule> maybeRule = parseRule(series);
                if (maybeRule.isEmpty()) {
                    continue;
                }
                RecurrenceRule rule = maybeRule.get();
                Set<Instant> existing = timeBlockRepository
                        .findBySeriesIdAndUserIdAndDeletedAtIsNullOrderByStartDateTimeAsc(
                                series.getId(), series.getUserId())
                        .stream()
                        .map(TimeBlock::getStartDateTime)
                        .collect(Collectors.toSet());
                List<TimeBlock> missing = new ArrayList<>();
                for (LocalDate date : rule.datesBetween(series.getStartDate(), horizon)) {
                    Instant start = rule.startInstant(date);
                    if (existing.contains(start)) {
                        continue;
                    }
                    TimeBlock block = new TimeBlock();
                    block.setUserId(series.getUserId());
                    block.setTitle(series.getTitle());
                    block.setStartDateTime(start);
                    block.setEndDateTime(start.plusSeconds((long) rule.getDurationMinutes() * 60));
                    block.setProjectId(series.getProjectId());
                    block.setSeriesId(series.getId());
                    block.setOverride(false);
                    block.setCreatedAt(now);
                    missing.add(block);
                }
                if (!missing.isEmpty()) {
                    timeBlockRepository.saveAll(missing);
                    created += missing.size();
                    log.info("Series roll-forward extended series id={} with {} occurrences", series.getId(),
                            missing.size());
                }
            } catch (Exception ex) {
                log.error("Failed to process roll-forward for series id={}: {}",
                        series != null ? series.getId() : "null", ex.getMessage(), ex);
            }
        }
        log.info("Checked {} indefinite series for roll-forward, created {} total occurrences", seriesChecked, created);
        return new RollForwardResult(seriesChecked, created);
    }

    private Optional<RecurrenceRule> parseRule(TimeBlockSeries series) {
        try {
            return Optional.of(RecurrenceRule.parseJson(series.getPattern()));
        } catch (IllegalArgumentException ex) {
            log.warn("Skipping series with invalid pattern: id={}", series.getId(), ex);
            return Optional.empty();
        }
    }
}
