package com.felipemelozx.kairos.service;

import com.felipemelozx.kairos.dto.request.CreateChecklistItemRequest;
import com.felipemelozx.kairos.dto.request.UpdateChecklistItemRequest;
import com.felipemelozx.kairos.dto.response.ChecklistItemResponse;
import com.felipemelozx.kairos.entity.ChecklistItem;
import com.felipemelozx.kairos.entity.TimeBlock;
import com.felipemelozx.kairos.exception.ResourceNotFoundException;
import com.felipemelozx.kairos.repository.ChecklistItemRepository;
import com.felipemelozx.kairos.repository.TimeBlockRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ChecklistItemServiceTest {

    @Mock
    private ChecklistItemRepository checklistItemRepository;

    @Mock
    private TimeBlockRepository timeBlockRepository;

    @InjectMocks
    private ChecklistItemService checklistItemService;

    private UUID userId;
    private UUID timeBlockId;
    private TimeBlock validTimeBlock;

    @BeforeEach
    void setUp() {
        userId = UUID.randomUUID();
        timeBlockId = UUID.randomUUID();
        validTimeBlock = new TimeBlock();
        validTimeBlock.setId(timeBlockId);
        validTimeBlock.setUserId(userId);
        validTimeBlock.setTitle("Test Block");
        validTimeBlock.setStartDateTime(Instant.parse("2026-10-01T09:00:00Z"));
        validTimeBlock.setEndDateTime(Instant.parse("2026-10-01T10:00:00Z"));
        validTimeBlock.setCreatedAt(Instant.now());
    }

    @Test
    void listItems_shouldReturnItems_whenTimeBlockOwnedByUser() {
        ChecklistItem item1 = new ChecklistItem(UUID.randomUUID(), timeBlockId, "Item 1", false, Instant.now().minusSeconds(10));
        ChecklistItem item2 = new ChecklistItem(UUID.randomUUID(), timeBlockId, "Item 2", true, Instant.now());

        when(timeBlockRepository.findById(timeBlockId)).thenReturn(Optional.of(validTimeBlock));
        when(checklistItemRepository.findByTimeBlockIdOrderByCreatedAtAsc(timeBlockId)).thenReturn(List.of(item1, item2));

        List<ChecklistItemResponse> items = checklistItemService.listItems(timeBlockId, userId);

        assertThat(items).hasSize(2);
        assertThat(items.get(0).title()).isEqualTo("Item 1");
        assertThat(items.get(0).done()).isFalse();
        assertThat(items.get(1).title()).isEqualTo("Item 2");
        assertThat(items.get(1).done()).isTrue();
    }

    @Test
    void listItems_shouldThrow_whenTimeBlockDoesNotExist() {
        when(timeBlockRepository.findById(timeBlockId)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> checklistItemService.listItems(timeBlockId, userId))
                .isInstanceOf(ResourceNotFoundException.class)
                .hasMessageContaining("Time block not found");

        verify(checklistItemRepository, never()).findByTimeBlockIdOrderByCreatedAtAsc(any());
    }

    @Test
    void listItems_shouldThrow_whenTimeBlockSoftDeleted() {
        validTimeBlock.setDeletedAt(Instant.now());
        when(timeBlockRepository.findById(timeBlockId)).thenReturn(Optional.of(validTimeBlock));

        assertThatThrownBy(() -> checklistItemService.listItems(timeBlockId, userId))
                .isInstanceOf(ResourceNotFoundException.class)
                .hasMessageContaining("Time block not found");
    }

    @Test
    void listItems_shouldThrow_whenTimeBlockOwnedByAnotherUser() {
        UUID anotherUser = UUID.randomUUID();
        validTimeBlock.setUserId(anotherUser);
        when(timeBlockRepository.findById(timeBlockId)).thenReturn(Optional.of(validTimeBlock));

        assertThatThrownBy(() -> checklistItemService.listItems(timeBlockId, userId))
                .isInstanceOf(ResourceNotFoundException.class)
                .hasMessageContaining("Time block not found");
    }

    @Test
    void createItem_shouldCreateAndReturnItem() {
        CreateChecklistItemRequest request = new CreateChecklistItemRequest("New task");
        when(timeBlockRepository.findById(timeBlockId)).thenReturn(Optional.of(validTimeBlock));
        when(checklistItemRepository.save(any(ChecklistItem.class))).thenAnswer(invocation -> {
            ChecklistItem item = invocation.getArgument(0);
            item.setId(UUID.randomUUID());
            return item;
        });

        ChecklistItemResponse response = checklistItemService.createItem(timeBlockId, request, userId);

        assertThat(response.id()).isNotNull();
        assertThat(response.timeBlockId()).isEqualTo(timeBlockId);
        assertThat(response.title()).isEqualTo("New task");
        assertThat(response.done()).isFalse();
        assertThat(response.createdAt()).isNotNull();
        verify(checklistItemRepository).save(any(ChecklistItem.class));
    }

    @Test
    void createItem_shouldThrow_whenTimeBlockNotFound() {
        CreateChecklistItemRequest request = new CreateChecklistItemRequest("New task");
        when(timeBlockRepository.findById(timeBlockId)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> checklistItemService.createItem(timeBlockId, request, userId))
                .isInstanceOf(ResourceNotFoundException.class)
                .hasMessageContaining("Time block not found");

        verify(checklistItemRepository, never()).save(any());
    }

    @Test
    void createItem_shouldThrow_whenTimeBlockNotOwnedByUser() {
        CreateChecklistItemRequest request = new CreateChecklistItemRequest("New task");
        validTimeBlock.setUserId(UUID.randomUUID());
        when(timeBlockRepository.findById(timeBlockId)).thenReturn(Optional.of(validTimeBlock));

        assertThatThrownBy(() -> checklistItemService.createItem(timeBlockId, request, userId))
                .isInstanceOf(ResourceNotFoundException.class);

        verify(checklistItemRepository, never()).save(any());
    }

    @Test
    void updateItem_shouldUpdateTitleAndDone() {
        UUID itemId = UUID.randomUUID();
        ChecklistItem existing = new ChecklistItem(itemId, timeBlockId, "Old title", false, Instant.now());
        UpdateChecklistItemRequest request = new UpdateChecklistItemRequest("Updated title", true);

        when(timeBlockRepository.findById(timeBlockId)).thenReturn(Optional.of(validTimeBlock));
        when(checklistItemRepository.findByIdAndTimeBlockId(itemId, timeBlockId)).thenReturn(Optional.of(existing));
        when(checklistItemRepository.save(existing)).thenReturn(existing);

        ChecklistItemResponse response = checklistItemService.updateItem(timeBlockId, itemId, request, userId);

        assertThat(response.title()).isEqualTo("Updated title");
        assertThat(response.done()).isTrue();
        verify(checklistItemRepository).save(existing);
    }

    @Test
    void updateItem_shouldUpdatePartialTitleOnly() {
        UUID itemId = UUID.randomUUID();
        ChecklistItem existing = new ChecklistItem(itemId, timeBlockId, "Old title", true, Instant.now());
        UpdateChecklistItemRequest request = new UpdateChecklistItemRequest("Updated title", null);

        when(timeBlockRepository.findById(timeBlockId)).thenReturn(Optional.of(validTimeBlock));
        when(checklistItemRepository.findByIdAndTimeBlockId(itemId, timeBlockId)).thenReturn(Optional.of(existing));
        when(checklistItemRepository.save(existing)).thenReturn(existing);

        ChecklistItemResponse response = checklistItemService.updateItem(timeBlockId, itemId, request, userId);

        assertThat(response.title()).isEqualTo("Updated title");
        assertThat(response.done()).isTrue();
    }

    @Test
    void updateItem_shouldUpdatePartialDoneOnly() {
        UUID itemId = UUID.randomUUID();
        ChecklistItem existing = new ChecklistItem(itemId, timeBlockId, "Old title", false, Instant.now());
        UpdateChecklistItemRequest request = new UpdateChecklistItemRequest(null, true);

        when(timeBlockRepository.findById(timeBlockId)).thenReturn(Optional.of(validTimeBlock));
        when(checklistItemRepository.findByIdAndTimeBlockId(itemId, timeBlockId)).thenReturn(Optional.of(existing));
        when(checklistItemRepository.save(existing)).thenReturn(existing);

        ChecklistItemResponse response = checklistItemService.updateItem(timeBlockId, itemId, request, userId);

        assertThat(response.title()).isEqualTo("Old title");
        assertThat(response.done()).isTrue();
    }

    @Test
    void updateItem_shouldThrow_whenItemNotFoundInTimeBlock() {
        UUID itemId = UUID.randomUUID();
        UpdateChecklistItemRequest request = new UpdateChecklistItemRequest("New title", true);

        when(timeBlockRepository.findById(timeBlockId)).thenReturn(Optional.of(validTimeBlock));
        when(checklistItemRepository.findByIdAndTimeBlockId(itemId, timeBlockId)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> checklistItemService.updateItem(timeBlockId, itemId, request, userId))
                .isInstanceOf(ResourceNotFoundException.class)
                .hasMessageContaining("Checklist item not found");

        verify(checklistItemRepository, never()).save(any());
    }

    @Test
    void updateItem_shouldThrow_whenTimeBlockBelongsToAnotherUser() {
        UUID itemId = UUID.randomUUID();
        validTimeBlock.setUserId(UUID.randomUUID());
        UpdateChecklistItemRequest request = new UpdateChecklistItemRequest("New title", true);

        when(timeBlockRepository.findById(timeBlockId)).thenReturn(Optional.of(validTimeBlock));

        assertThatThrownBy(() -> checklistItemService.updateItem(timeBlockId, itemId, request, userId))
                .isInstanceOf(ResourceNotFoundException.class);
    }

    @Test
    void deleteItem_shouldDeleteItem_whenFoundAndOwned() {
        UUID itemId = UUID.randomUUID();
        ChecklistItem existing = new ChecklistItem(itemId, timeBlockId, "To delete", false, Instant.now());

        when(timeBlockRepository.findById(timeBlockId)).thenReturn(Optional.of(validTimeBlock));
        when(checklistItemRepository.findByIdAndTimeBlockId(itemId, timeBlockId)).thenReturn(Optional.of(existing));

        checklistItemService.deleteItem(timeBlockId, itemId, userId);

        verify(checklistItemRepository).delete(existing);
    }

    @Test
    void deleteItem_shouldThrow_whenItemNotFound() {
        UUID itemId = UUID.randomUUID();

        when(timeBlockRepository.findById(timeBlockId)).thenReturn(Optional.of(validTimeBlock));
        when(checklistItemRepository.findByIdAndTimeBlockId(itemId, timeBlockId)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> checklistItemService.deleteItem(timeBlockId, itemId, userId))
                .isInstanceOf(ResourceNotFoundException.class)
                .hasMessageContaining("Checklist item not found");

        verify(checklistItemRepository, never()).delete(any());
    }

    @Test
    void deleteItem_shouldThrow_whenTimeBlockBelongsToAnotherUser() {
        UUID itemId = UUID.randomUUID();
        validTimeBlock.setUserId(UUID.randomUUID());

        when(timeBlockRepository.findById(timeBlockId)).thenReturn(Optional.of(validTimeBlock));

        assertThatThrownBy(() -> checklistItemService.deleteItem(timeBlockId, itemId, userId))
                .isInstanceOf(ResourceNotFoundException.class);

        verify(checklistItemRepository, never()).delete(any());
    }
}
