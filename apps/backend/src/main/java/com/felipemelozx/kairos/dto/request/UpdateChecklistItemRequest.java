package com.felipemelozx.kairos.dto.request;

import jakarta.validation.constraints.Size;

public record UpdateChecklistItemRequest(
        @Size(max = 255, message = "Title must not exceed 255 characters")
        String title,
        Boolean done
) {}
