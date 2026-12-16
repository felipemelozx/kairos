package com.felipemelozx.kairos.api;

import com.felipemelozx.kairos.dto.request.LogWorkSessionRequest;
import com.felipemelozx.kairos.dto.response.ApiResponse;
import com.felipemelozx.kairos.dto.response.WorkSessionResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.userdetails.UserDetails;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

@Tag(name = "Work Sessions", description = "Work session and timer logging endpoints")
@SecurityRequirement(name = "cookieAuth")
public interface WorkSessionApi {

    @Operation(summary = "Log a work session", description = "Logs a completed work session for the authenticated user")
    @ApiResponses({
        @io.swagger.v3.oas.annotations.responses.ApiResponse(responseCode = "201", description = "Work session logged successfully"),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(responseCode = "400", description = "Validation error or invalid time range"),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(responseCode = "401", description = "Not authenticated"),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(responseCode = "404", description = "Project or time block not found")
    })
    ResponseEntity<ApiResponse<WorkSessionResponse>> log(
            LogWorkSessionRequest request,
            UserDetails principal);

    @Operation(summary = "List work sessions", description = "Lists work sessions owned by the authenticated user, optionally filtered by range and project")
    @ApiResponses({
        @io.swagger.v3.oas.annotations.responses.ApiResponse(responseCode = "200", description = "Work sessions listed successfully"),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(responseCode = "400", description = "Invalid range filter"),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(responseCode = "401", description = "Not authenticated")
    })
    ResponseEntity<ApiResponse<List<WorkSessionResponse>>> list(
            Instant from,
            Instant to,
            UUID projectId,
            UserDetails principal);

    @Operation(summary = "Get a work session", description = "Returns a work session owned by the authenticated user")
    @ApiResponses({
        @io.swagger.v3.oas.annotations.responses.ApiResponse(responseCode = "200", description = "Work session found"),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(responseCode = "401", description = "Not authenticated"),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(responseCode = "404", description = "Work session not found")
    })
    ResponseEntity<ApiResponse<WorkSessionResponse>> get(
            UUID sessionId,
            UserDetails principal);

    @Operation(summary = "Delete a work session", description = "Physically deletes a work session owned by the authenticated user")
    @ApiResponses({
        @io.swagger.v3.oas.annotations.responses.ApiResponse(responseCode = "200", description = "Work session deleted successfully"),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(responseCode = "401", description = "Not authenticated"),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(responseCode = "404", description = "Work session not found")
    })
    ResponseEntity<ApiResponse<Void>> delete(
            UUID sessionId,
            UserDetails principal);
}
