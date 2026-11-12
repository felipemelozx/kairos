package com.felipemelozx.kairos.repository;

import com.felipemelozx.kairos.entity.ChecklistItem;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ChecklistItemRepository extends JpaRepository<ChecklistItem, UUID> {

    List<ChecklistItem> findByTimeBlockIdOrderByCreatedAtAsc(UUID timeBlockId);

    Optional<ChecklistItem> findByIdAndTimeBlockId(UUID id, UUID timeBlockId);
}
