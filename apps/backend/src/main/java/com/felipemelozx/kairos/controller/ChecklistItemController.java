package com.felipemelozx.kairos.controller;

import com.felipemelozx.kairos.api.ChecklistItemApi;
import com.felipemelozx.kairos.common.ErrorCode;
import com.felipemelozx.kairos.common.Result;
import com.felipemelozx.kairos.dto.request.CreateChecklistItemRequest;
import com.felipemelozx.kairos.dto.request.UpdateChecklistItemRequest;
import com.felipemelozx.kairos.dto.response.ApiResponse;
import com.felipemelozx.kairos.dto.response.ChecklistItemResponse;
import com.felipemelozx.kairos.service.ChecklistItemService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/time-blocks/{timeBlockId}/items")
public class ChecklistItemController implements ChecklistItemApi {

    private final ChecklistItemService checklistItemService;

    public ChecklistItemController(ChecklistItemService checklistItemService) {
        this.checklistItemService = checklistItemService;
    }

    @Override
    @GetMapping
    public ResponseEntity<ApiResponse<List<ChecklistItemResponse>>> list(
            @PathVariable("timeBlockId") UUID timeBlockId,
            @AuthenticationPrincipal UserDetails principal) {
        Result<UUID> userId = currentUserId(principal);
        if (userId instanceof Result.Err<UUID> err) {
            return HttpErrorMapper.toResponse(err.error());
        }
        UUID id = ((Result.Ok<UUID>) userId).value();
        List<ChecklistItemResponse> items = checklistItemService.listItems(timeBlockId, id);
        return ResponseEntity.ok(ApiResponse.success(items));
    }

    @Override
    @PostMapping
    public ResponseEntity<ApiResponse<ChecklistItemResponse>> create(
            @PathVariable("timeBlockId") UUID timeBlockId,
            @Valid @RequestBody CreateChecklistItemRequest request,
            @AuthenticationPrincipal UserDetails principal) {
        Result<UUID> userId = currentUserId(principal);
        if (userId instanceof Result.Err<UUID> err) {
            return HttpErrorMapper.toResponse(err.error());
        }
        UUID id = ((Result.Ok<UUID>) userId).value();
        ChecklistItemResponse item = checklistItemService.createItem(timeBlockId, request, id);
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.success(item));
    }

    @Override
    @PatchMapping("/{itemId}")
    public ResponseEntity<ApiResponse<ChecklistItemResponse>> update(
            @PathVariable("timeBlockId") UUID timeBlockId,
            @PathVariable("itemId") UUID itemId,
            @Valid @RequestBody UpdateChecklistItemRequest request,
            @AuthenticationPrincipal UserDetails principal) {
        Result<UUID> userId = currentUserId(principal);
        if (userId instanceof Result.Err<UUID> err) {
            return HttpErrorMapper.toResponse(err.error());
        }
        UUID id = ((Result.Ok<UUID>) userId).value();
        ChecklistItemResponse item = checklistItemService.updateItem(timeBlockId, itemId, request, id);
        return ResponseEntity.ok(ApiResponse.success(item));
    }

    @Override
    @DeleteMapping("/{itemId}")
    public ResponseEntity<ApiResponse<Void>> delete(
            @PathVariable("timeBlockId") UUID timeBlockId,
            @PathVariable("itemId") UUID itemId,
            @AuthenticationPrincipal UserDetails principal) {
        Result<UUID> userId = currentUserId(principal);
        if (userId instanceof Result.Err<UUID> err) {
            return HttpErrorMapper.toResponse(err.error());
        }
        UUID id = ((Result.Ok<UUID>) userId).value();
        checklistItemService.deleteItem(timeBlockId, itemId, id);
        return ResponseEntity.ok(ApiResponse.success(null));
    }

    private Result<UUID> currentUserId(UserDetails principal) {
        if (principal == null || principal.getUsername() == null) {
            return Result.err(ErrorCode.UNAUTHORIZED);
        }
        try {
            return Result.ok(UUID.fromString(principal.getUsername()));
        } catch (IllegalArgumentException ex) {
            return Result.err(ErrorCode.UNAUTHORIZED);
        }
    }
}
