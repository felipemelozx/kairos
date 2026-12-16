package com.felipemelozx.kairos.service;

import com.felipemelozx.kairos.dto.request.CreateChecklistItemRequest;
import com.felipemelozx.kairos.dto.request.UpdateChecklistItemRequest;
import com.felipemelozx.kairos.dto.response.ChecklistItemResponse;
import com.felipemelozx.kairos.entity.ChecklistItem;
import com.felipemelozx.kairos.entity.TimeBlock;
import com.felipemelozx.kairos.exception.ResourceNotFoundException;
import com.felipemelozx.kairos.repository.ChecklistItemRepository;
import com.felipemelozx.kairos.repository.TimeBlockRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

@Service
public class ChecklistItemService {

    private static final Logger log = LoggerFactory.getLogger(ChecklistItemService.class);

    private final ChecklistItemRepository checklistItemRepository;
    private final TimeBlockRepository timeBlockRepository;

    public ChecklistItemService(ChecklistItemRepository checklistItemRepository,
                                TimeBlockRepository timeBlockRepository) {
        this.checklistItemRepository = checklistItemRepository;
        this.timeBlockRepository = timeBlockRepository;
    }

    @Transactional(readOnly = true)
    public List<ChecklistItemResponse> listItems(UUID timeBlockId, UUID userId) {
        log.info("Listing checklist items for timeBlockId={}, userId={}", timeBlockId, userId);
        verifyTimeBlockOwnership(timeBlockId, userId);
        return checklistItemRepository.findByTimeBlockIdOrderByCreatedAtAsc(timeBlockId)
                .stream()
                .map(ChecklistItemResponse::from)
                .toList();
    }

    @Transactional
    public ChecklistItemResponse createItem(UUID timeBlockId, CreateChecklistItemRequest request, UUID userId) {
        log.info("Creating checklist item for timeBlockId={}, userId={}", timeBlockId, userId);
        verifyTimeBlockOwnership(timeBlockId, userId);

        ChecklistItem item = new ChecklistItem();
        item.setTimeBlockId(timeBlockId);
        item.setTitle(request.title());
        item.setDone(false);
        item.setCreatedAt(Instant.now());

        ChecklistItem saved = checklistItemRepository.save(item);
        log.info("Checklist item created: id={}, timeBlockId={}", saved.getId(), timeBlockId);
        return ChecklistItemResponse.from(saved);
    }

    @Transactional
    public ChecklistItemResponse updateItem(UUID timeBlockId, UUID itemId, UpdateChecklistItemRequest request, UUID userId) {
        log.info("Updating checklist item: id={}, timeBlockId={}, userId={}", itemId, timeBlockId, userId);
        verifyTimeBlockOwnership(timeBlockId, userId);

        ChecklistItem item = checklistItemRepository.findByIdAndTimeBlockId(itemId, timeBlockId)
                .orElseThrow(() -> new ResourceNotFoundException("Checklist item not found: " + itemId));

        if (request.title() != null) {
            item.setTitle(request.title());
        }
        if (request.done() != null) {
            item.setDone(request.done());
        }

        ChecklistItem updated = checklistItemRepository.save(item);
        log.info("Checklist item updated: id={}, timeBlockId={}", updated.getId(), timeBlockId);
        return ChecklistItemResponse.from(updated);
    }

    @Transactional
    public void deleteItem(UUID timeBlockId, UUID itemId, UUID userId) {
        log.info("Deleting checklist item: id={}, timeBlockId={}, userId={}", itemId, timeBlockId, userId);
        verifyTimeBlockOwnership(timeBlockId, userId);

        ChecklistItem item = checklistItemRepository.findByIdAndTimeBlockId(itemId, timeBlockId)
                .orElseThrow(() -> new ResourceNotFoundException("Checklist item not found: " + itemId));

        checklistItemRepository.delete(item);
        log.info("Checklist item deleted: id={}, timeBlockId={}", itemId, timeBlockId);
    }

    private void verifyTimeBlockOwnership(UUID timeBlockId, UUID userId) {
        TimeBlock block = timeBlockRepository.findById(timeBlockId)
                .orElseThrow(() -> new ResourceNotFoundException("Time block not found: " + timeBlockId));

        if (block.getDeletedAt() != null || !block.getUserId().equals(userId)) {
            throw new ResourceNotFoundException("Time block not found: " + timeBlockId);
        }
    }
}
