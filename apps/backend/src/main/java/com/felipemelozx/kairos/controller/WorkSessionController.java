package com.felipemelozx.kairos.controller;

import com.felipemelozx.kairos.api.WorkSessionApi;
import com.felipemelozx.kairos.common.ErrorCode;
import com.felipemelozx.kairos.common.Result;
import com.felipemelozx.kairos.dto.request.LogWorkSessionRequest;
import com.felipemelozx.kairos.dto.response.ApiResponse;
import com.felipemelozx.kairos.dto.response.WorkSessionResponse;
import com.felipemelozx.kairos.service.WorkSessionService;
import jakarta.validation.Valid;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/work-sessions")
public class WorkSessionController implements WorkSessionApi {

    private final WorkSessionService workSessionService;

    public WorkSessionController(WorkSessionService workSessionService) {
        this.workSessionService = workSessionService;
    }

    @Override
    @PostMapping
    public ResponseEntity<ApiResponse<WorkSessionResponse>> log(
            @Valid @RequestBody LogWorkSessionRequest request,
            @AuthenticationPrincipal UserDetails principal) {
        Result<UUID> userId = currentUserId(principal);
        if (userId instanceof Result.Err<UUID> err) {
            return HttpErrorMapper.toResponse(err.error());
        }
        UUID id = ((Result.Ok<UUID>) userId).value();
        return workSessionService.logSession(request, id).fold(
                session -> ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.success(session)),
                HttpErrorMapper::toResponse);
    }

    @Override
    @GetMapping
    public ResponseEntity<ApiResponse<List<WorkSessionResponse>>> list(
            @RequestParam(value = "from", required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant from,
            @RequestParam(value = "to", required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant to,
            @RequestParam(value = "projectId", required = false) UUID projectId,
            @AuthenticationPrincipal UserDetails principal) {
        Result<UUID> userId = currentUserId(principal);
        if (userId instanceof Result.Err<UUID> err) {
            return HttpErrorMapper.toResponse(err.error());
        }
        UUID id = ((Result.Ok<UUID>) userId).value();
        return workSessionService.listSessions(from, to, projectId, id).fold(
                sessions -> ResponseEntity.ok(ApiResponse.success(sessions)),
                HttpErrorMapper::toResponse);
    }

    @Override
    @GetMapping("/{sessionId}")
    public ResponseEntity<ApiResponse<WorkSessionResponse>> get(
            @PathVariable("sessionId") UUID sessionId,
            @AuthenticationPrincipal UserDetails principal) {
        Result<UUID> userId = currentUserId(principal);
        if (userId instanceof Result.Err<UUID> err) {
            return HttpErrorMapper.toResponse(err.error());
        }
        UUID id = ((Result.Ok<UUID>) userId).value();
        return workSessionService.getSession(sessionId, id).fold(
                session -> ResponseEntity.ok(ApiResponse.success(session)),
                HttpErrorMapper::toResponse);
    }

    @Override
    @DeleteMapping("/{sessionId}")
    public ResponseEntity<ApiResponse<Void>> delete(
            @PathVariable("sessionId") UUID sessionId,
            @AuthenticationPrincipal UserDetails principal) {
        Result<UUID> userId = currentUserId(principal);
        if (userId instanceof Result.Err<UUID> err) {
            return HttpErrorMapper.toResponse(err.error());
        }
        UUID id = ((Result.Ok<UUID>) userId).value();
        return workSessionService.deleteSession(sessionId, id).fold(
                ignored -> ResponseEntity.ok(ApiResponse.success(null)),
                HttpErrorMapper::toResponse);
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
