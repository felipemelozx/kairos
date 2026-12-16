package com.felipemelozx.kairos.api;

import com.felipemelozx.kairos.dto.request.CreateChecklistItemRequest;
import com.felipemelozx.kairos.dto.request.UpdateChecklistItemRequest;
import com.felipemelozx.kairos.dto.response.ApiResponse;
import com.felipemelozx.kairos.dto.response.ChecklistItemResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.userdetails.UserDetails;

import java.util.List;
import java.util.UUID;

@Tag(name = "Checklist Items", description = "Checklist item management endpoints")
@SecurityRequirement(name = "cookieAuth")
public interface ChecklistItemApi {

    @Operation(summary = "List checklist items", description = "Lists checklist items for a time block owned by the authenticated user")
    @ApiResponses({
        @io.swagger.v3.oas.annotations.responses.ApiResponse(responseCode = "200", description = "Checklist items listed successfully"),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(responseCode = "401", description = "Not authenticated"),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(responseCode = "404", description = "Time block not found")
    })
    ResponseEntity<ApiResponse<List<ChecklistItemResponse>>> list(
            UUID timeBlockId,
            UserDetails principal);

    @Operation(summary = "Create a checklist item", description = "Creates a checklist item for a time block owned by the authenticated user")
    @ApiResponses({
        @io.swagger.v3.oas.annotations.responses.ApiResponse(responseCode = "201", description = "Checklist item created successfully"),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(responseCode = "400", description = "Validation error"),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(responseCode = "401", description = "Not authenticated"),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(responseCode = "404", description = "Time block not found")
    })
    ResponseEntity<ApiResponse<ChecklistItemResponse>> create(
            UUID timeBlockId,
            CreateChecklistItemRequest request,
            UserDetails principal);

    @Operation(summary = "Update a checklist item", description = "Partially updates a checklist item for a time block owned by the authenticated user")
    @ApiResponses({
        @io.swagger.v3.oas.annotations.responses.ApiResponse(responseCode = "200", description = "Checklist item updated successfully"),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(responseCode = "400", description = "Validation error"),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(responseCode = "401", description = "Not authenticated"),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(responseCode = "404", description = "Time block or item not found")
    })
    ResponseEntity<ApiResponse<ChecklistItemResponse>> update(
            UUID timeBlockId,
            UUID itemId,
            UpdateChecklistItemRequest request,
            UserDetails principal);

    @Operation(summary = "Delete a checklist item", description = "Deletes a checklist item for a time block owned by the authenticated user")
    @ApiResponses({
        @io.swagger.v3.oas.annotations.responses.ApiResponse(responseCode = "200", description = "Checklist item deleted successfully"),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(responseCode = "401", description = "Not authenticated"),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(responseCode = "404", description = "Time block or item not found")
    })
    ResponseEntity<ApiResponse<Void>> delete(
            UUID timeBlockId,
            UUID itemId,
            UserDetails principal);
}
