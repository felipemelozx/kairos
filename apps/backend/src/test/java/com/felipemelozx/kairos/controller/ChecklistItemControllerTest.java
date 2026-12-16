package com.felipemelozx.kairos.controller;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import com.felipemelozx.kairos.dto.request.CreateChecklistItemRequest;
import com.felipemelozx.kairos.dto.request.UpdateChecklistItemRequest;
import com.felipemelozx.kairos.dto.response.ApiResponse;
import com.felipemelozx.kairos.dto.response.ChecklistItemResponse;
import com.felipemelozx.kairos.exception.GlobalExceptionHandler;
import com.felipemelozx.kairos.exception.ResourceNotFoundException;
import com.felipemelozx.kairos.service.ChecklistItemService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.core.MethodParameter;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.bind.support.WebDataBinderFactory;
import org.springframework.web.context.request.NativeWebRequest;
import org.springframework.web.method.support.HandlerMethodArgumentResolver;
import org.springframework.web.method.support.ModelAndViewContainer;

import java.security.Principal;
import java.time.Instant;
import java.util.Collections;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doNothing;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class ChecklistItemControllerTest {

    @Mock
    private ChecklistItemService checklistItemService;

    @InjectMocks
    private ChecklistItemController checklistItemController;

    private MockMvc mockMvc;
    private ObjectMapper objectMapper;
    private UUID userId;
    private UUID timeBlockId;
    private UserDetails userDetails;

    @BeforeEach
    void setUp() {
        HandlerMethodArgumentResolver authenticationPrincipalResolver = new HandlerMethodArgumentResolver() {
            @Override
            public boolean supportsParameter(MethodParameter parameter) {
                return parameter.hasParameterAnnotation(AuthenticationPrincipal.class);
            }

            @Override
            public Object resolveArgument(MethodParameter parameter, ModelAndViewContainer mavContainer,
                                          NativeWebRequest webRequest, WebDataBinderFactory binderFactory) {
                Principal principal = webRequest.getUserPrincipal();
                if (principal instanceof Authentication authentication) {
                    return authentication.getPrincipal();
                }
                return null;
            }
        };

        mockMvc = MockMvcBuilders.standaloneSetup(checklistItemController)
                .setCustomArgumentResolvers(authenticationPrincipalResolver)
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
        objectMapper = new ObjectMapper().registerModule(new JavaTimeModule());
        userId = UUID.randomUUID();
        timeBlockId = UUID.randomUUID();
        userDetails = new User(userId.toString(), "", Collections.emptyList());
    }

    @Test
    void list_shouldReturnOkWithItems() throws Exception {
        UUID itemId = UUID.randomUUID();
        ChecklistItemResponse item = new ChecklistItemResponse(itemId, timeBlockId, "Task 1", false, Instant.now());
        when(checklistItemService.listItems(timeBlockId, userId)).thenReturn(List.of(item));

        mockMvc.perform(get("/time-blocks/{timeBlockId}/items", timeBlockId)
                        .principal(new UsernamePasswordAuthenticationToken(userDetails, null)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data[0].id").value(itemId.toString()))
                .andExpect(jsonPath("$.data[0].title").value("Task 1"))
                .andExpect(jsonPath("$.data[0].done").value(false));

        verify(checklistItemService).listItems(timeBlockId, userId);
    }

    @Test
    void list_shouldReturnUnauthorized_whenPrincipalNull() throws Exception {
        mockMvc.perform(get("/time-blocks/{timeBlockId}/items", timeBlockId))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("UNAUTHORIZED"));
    }

    @Test
    void create_shouldReturnCreated() throws Exception {
        CreateChecklistItemRequest request = new CreateChecklistItemRequest("New task");
        UUID itemId = UUID.randomUUID();
        ChecklistItemResponse response = new ChecklistItemResponse(itemId, timeBlockId, "New task", false, Instant.now());

        when(checklistItemService.createItem(eq(timeBlockId), any(CreateChecklistItemRequest.class), eq(userId)))
                .thenReturn(response);

        mockMvc.perform(post("/time-blocks/{timeBlockId}/items", timeBlockId)
                        .principal(new UsernamePasswordAuthenticationToken(userDetails, null))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.id").value(itemId.toString()))
                .andExpect(jsonPath("$.data.title").value("New task"));

        verify(checklistItemService).createItem(eq(timeBlockId), any(CreateChecklistItemRequest.class), eq(userId));
    }

    @Test
    void create_shouldReturnBadRequest_whenTitleBlank() throws Exception {
        CreateChecklistItemRequest request = new CreateChecklistItemRequest("");

        mockMvc.perform(post("/time-blocks/{timeBlockId}/items", timeBlockId)
                        .principal(new UsernamePasswordAuthenticationToken(userDetails, null))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("VALIDATION_ERROR"));
    }

    @Test
    void create_shouldReturnNotFound_whenTimeBlockNotFound() throws Exception {
        CreateChecklistItemRequest request = new CreateChecklistItemRequest("New task");

        when(checklistItemService.createItem(eq(timeBlockId), any(CreateChecklistItemRequest.class), eq(userId)))
                .thenThrow(new ResourceNotFoundException("Time block not found: " + timeBlockId));

        mockMvc.perform(post("/time-blocks/{timeBlockId}/items", timeBlockId)
                        .principal(new UsernamePasswordAuthenticationToken(userDetails, null))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("NOT_FOUND"));
    }

    @Test
    void update_shouldReturnOk() throws Exception {
        UUID itemId = UUID.randomUUID();
        UpdateChecklistItemRequest request = new UpdateChecklistItemRequest("Updated title", true);
        ChecklistItemResponse response = new ChecklistItemResponse(itemId, timeBlockId, "Updated title", true, Instant.now());

        when(checklistItemService.updateItem(eq(timeBlockId), eq(itemId), any(UpdateChecklistItemRequest.class), eq(userId)))
                .thenReturn(response);

        mockMvc.perform(patch("/time-blocks/{timeBlockId}/items/{itemId}", timeBlockId, itemId)
                        .principal(new UsernamePasswordAuthenticationToken(userDetails, null))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.title").value("Updated title"))
                .andExpect(jsonPath("$.data.done").value(true));

        verify(checklistItemService).updateItem(eq(timeBlockId), eq(itemId), any(UpdateChecklistItemRequest.class), eq(userId));
    }

    @Test
    void delete_shouldReturnOk() throws Exception {
        UUID itemId = UUID.randomUUID();
        doNothing().when(checklistItemService).deleteItem(timeBlockId, itemId, userId);

        mockMvc.perform(delete("/time-blocks/{timeBlockId}/items/{itemId}", timeBlockId, itemId)
                        .principal(new UsernamePasswordAuthenticationToken(userDetails, null)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));

        verify(checklistItemService).deleteItem(timeBlockId, itemId, userId);
    }

    @Test
    void delete_shouldReturnNotFound_whenItemNotFound() throws Exception {
        UUID itemId = UUID.randomUUID();
        doThrow(new ResourceNotFoundException("Checklist item not found: " + itemId))
                .when(checklistItemService).deleteItem(timeBlockId, itemId, userId);

        mockMvc.perform(delete("/time-blocks/{timeBlockId}/items/{itemId}", timeBlockId, itemId)
                        .principal(new UsernamePasswordAuthenticationToken(userDetails, null)))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("NOT_FOUND"));
    }

    @Test
    void directControllerCalls_invalidPrincipal() {
        UserDetails invalidUser = new User("not-a-uuid", "", Collections.emptyList());

        ResponseEntity<ApiResponse<List<ChecklistItemResponse>>> listRes =
                checklistItemController.list(timeBlockId, invalidUser);
        assertThat(listRes.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);

        ResponseEntity<ApiResponse<ChecklistItemResponse>> createRes =
                checklistItemController.create(timeBlockId, new CreateChecklistItemRequest("A"), invalidUser);
        assertThat(createRes.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);

        ResponseEntity<ApiResponse<ChecklistItemResponse>> updateRes =
                checklistItemController.update(timeBlockId, UUID.randomUUID(), new UpdateChecklistItemRequest("B", true), invalidUser);
        assertThat(updateRes.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);

        ResponseEntity<ApiResponse<Void>> deleteRes =
                checklistItemController.delete(timeBlockId, UUID.randomUUID(), invalidUser);
        assertThat(deleteRes.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
    }
}
