package com.felipemelozx.kairos.repository;

import com.felipemelozx.kairos.entity.WorkSession;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface WorkSessionRepository extends JpaRepository<WorkSession, UUID> {

    Optional<WorkSession> findByIdAndUserId(UUID id, UUID userId);

    List<WorkSession> findByUserIdOrderByStartedAtDesc(UUID userId);

    List<WorkSession> findByUserIdAndStartedAtGreaterThanEqualAndStartedAtLessThanOrderByStartedAtAsc(
            UUID userId, Instant from, Instant toExclusive);

    @Query("SELECT ws FROM WorkSession ws WHERE ws.userId = :userId " +
           "AND (:projectId IS NULL OR ws.projectId = :projectId) " +
           "AND (:from IS NULL OR ws.startedAt >= :from) " +
           "AND (:to IS NULL OR ws.startedAt <= :to) " +
           "ORDER BY ws.startedAt DESC")
    List<WorkSession> findByUserIdWithFilters(
            @Param("userId") UUID userId,
            @Param("projectId") UUID projectId,
            @Param("from") Instant from,
            @Param("to") Instant to);
}
