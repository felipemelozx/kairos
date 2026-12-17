package com.felipemelozx.kairos.controller;

import com.felipemelozx.kairos.api.MetricsApi;
import com.felipemelozx.kairos.common.ErrorCode;
import com.felipemelozx.kairos.common.Result;
import com.felipemelozx.kairos.dto.response.ApiResponse;
import com.felipemelozx.kairos.dto.response.ReviewMetricsResponse;
import com.felipemelozx.kairos.service.ReviewMetricsService;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.UUID;

@RestController
@RequestMapping("/metrics")
public class MetricsController implements MetricsApi {

    private final ReviewMetricsService reviewMetricsService;

    public MetricsController(ReviewMetricsService reviewMetricsService) {
        this.reviewMetricsService = reviewMetricsService;
    }

    @Override
    @GetMapping("/review")
    public ResponseEntity<ApiResponse<ReviewMetricsResponse>> getReviewMetrics(
            @RequestParam("startDate") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate startDate,
            @RequestParam("endDate") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate endDate,
            @AuthenticationPrincipal UserDetails principal) {
        Result<UUID> userId = currentUserId(principal);
        if (userId instanceof Result.Err<UUID> err) {
            return HttpErrorMapper.toResponse(err.error());
        }
        UUID id = ((Result.Ok<UUID>) userId).value();
        return reviewMetricsService.getReviewMetrics(id, startDate, endDate).fold(
                metrics -> ResponseEntity.ok(ApiResponse.success(metrics)),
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
