package com.felipemelozx.kairos.api;

import com.felipemelozx.kairos.dto.response.ApiResponse;
import com.felipemelozx.kairos.dto.response.ReviewMetricsResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.userdetails.UserDetails;

import java.time.LocalDate;

@Tag(name = "Metrics", description = "Review and productivity metrics endpoints")
@SecurityRequirement(name = "cookieAuth")
public interface MetricsApi {

    @Operation(
            summary = "Get planned vs executed review metrics",
            description = "Returns planned vs executed time metrics, active streaks, daily breakdown, and project breakdown for a UTC date range"
    )
    @ApiResponses({
        @io.swagger.v3.oas.annotations.responses.ApiResponse(responseCode = "200", description = "Review metrics calculated successfully"),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(responseCode = "400", description = "Invalid date range"),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(responseCode = "401", description = "Not authenticated")
    })
    ResponseEntity<ApiResponse<ReviewMetricsResponse>> getReviewMetrics(
            LocalDate startDate,
            LocalDate endDate,
            UserDetails principal);
}
