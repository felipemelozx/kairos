package com.felipemelozx.kairos.service;

import com.felipemelozx.kairos.common.AppError;
import com.felipemelozx.kairos.common.Result;
import com.felipemelozx.kairos.dto.request.RegisterRequest;
import com.felipemelozx.kairos.dto.response.UserResponse;
import com.felipemelozx.kairos.entity.User;
import com.felipemelozx.kairos.entity.enums.AuthProvider;
import com.felipemelozx.kairos.repository.UserRepository;
import com.felipemelozx.kairos.security.jwt.JwtService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AuthServiceTest {

    @Mock
    private UserRepository userRepository;

    @Mock
    private PasswordEncoder passwordEncoder;

    @Mock
    private JwtService jwtService;

    @InjectMocks
    private AuthService authService;

    @Test
    void shouldRegisterUserWhenEmailNotExists() {
        RegisterRequest request = new RegisterRequest("new@example.com", "password123", "John");
        when(userRepository.existsByEmail("new@example.com")).thenReturn(false);
        when(passwordEncoder.encode("password123")).thenReturn("hashedPassword");
        when(userRepository.save(any(User.class))).thenAnswer(inv -> {
            User u = inv.getArgument(0);
            u.setId(UUID.randomUUID());
            u.setCreatedAt(Instant.now());
            return u;
        });

        UserResponse result = assertOk(authService.register(request));

        assertThat(result.email()).isEqualTo("new@example.com");
        assertThat(result.name()).isEqualTo("John");
        verify(passwordEncoder).encode("password123");
    }

    @Test
    void shouldThrowWhenEmailAlreadyExists() {
        RegisterRequest request = new RegisterRequest("exists@example.com", "password123", "John");
        when(userRepository.existsByEmail("exists@example.com")).thenReturn(true);

        AppError error = assertErr(authService.register(request));

        assertThat(error.code()).isEqualTo("EMAIL_EXISTS");
        assertThat(error.message()).contains("already registered");
    }

    @Test
    void shouldLoginWhenValidCredentials() {
        User user = createUser("test@example.com", "hashedPassword", "Test");
        when(userRepository.findByEmailAndActiveIsTrue("test@example.com")).thenReturn(java.util.Optional.of(user));
        when(passwordEncoder.matches("password123", "hashedPassword")).thenReturn(true);

        UserResponse result = assertOk(authService.login(new com.felipemelozx.kairos.dto.request.LoginRequest("test@example.com", "password123")));

        assertThat(result.email()).isEqualTo("test@example.com");
    }

    @Test
    void shouldRejectLoginWhenInvalidPassword() {
        User user = createUser("test@example.com", "hashedPassword", "Test");
        when(userRepository.findByEmailAndActiveIsTrue("test@example.com")).thenReturn(java.util.Optional.of(user));
        when(passwordEncoder.matches("wrongPassword", "hashedPassword")).thenReturn(false);

        AppError error = assertErr(authService.login(new com.felipemelozx.kairos.dto.request.LoginRequest("test@example.com", "wrongPassword")));

        assertThat(error.code()).isEqualTo("INVALID_CREDENTIALS");
        assertThat(error.message()).contains("Invalid");
    }

    @Test
    void shouldCreateUserOnFirstGoogleLogin() {
        when(userRepository.findByEmailAndActiveIsTrue("google@example.com")).thenReturn(Optional.empty());
        when(userRepository.save(any(User.class))).thenAnswer(inv -> {
            User u = inv.getArgument(0);
            u.setId(UUID.randomUUID());
            u.setCreatedAt(Instant.now());
            return u;
        });

        UserResponse result = authService.findOrCreateGoogleUser("google@example.com", "Google User", "https://picture.url");

        assertThat(result.email()).isEqualTo("google@example.com");
        assertThat(result.name()).isEqualTo("Google User");
        assertThat(result.provider()).isEqualTo("GOOGLE");
        verify(userRepository).save(any(User.class));
    }

    @Test
    void shouldLoginExistingUserOnGoogleLogin() {
        User existingUser = createUser("google@example.com", null, "Google User");
        existingUser.setProvider(AuthProvider.GOOGLE);
        when(userRepository.findByEmailAndActiveIsTrue("google@example.com")).thenReturn(Optional.of(existingUser));

        UserResponse result = authService.findOrCreateGoogleUser("google@example.com", "Google User", "https://picture.url");

        assertThat(result.email()).isEqualTo("google@example.com");
        verify(userRepository, never()).save(any(User.class));
    }

    @Test
    void shouldNormalizeEmailOnRegister() {
        RegisterRequest request = new RegisterRequest("  New@Example.COM  ", "password123", "John");
        when(userRepository.existsByEmail("new@example.com")).thenReturn(false);
        when(passwordEncoder.encode("password123")).thenReturn("hashedPassword");
        when(userRepository.save(any(User.class))).thenAnswer(inv -> {
            User u = inv.getArgument(0);
            u.setId(UUID.randomUUID());
            u.setCreatedAt(Instant.now());
            return u;
        });

        UserResponse result = assertOk(authService.register(request));

        assertThat(result.email()).isEqualTo("new@example.com");
        verify(userRepository).existsByEmail("new@example.com");
    }

    @Test
    void shouldRejectRegisterWhenEmailExistsWithDifferentCase() {
        RegisterRequest request = new RegisterRequest("Example.com", "password123", "John");
        when(userRepository.existsByEmail("example.com")).thenReturn(true);

        AppError error = assertErr(authService.register(request));

        assertThat(error.code()).isEqualTo("EMAIL_EXISTS");
        assertThat(error.message()).contains("already registered");

        verify(userRepository).existsByEmail("example.com");
        verify(userRepository, never()).save(any(User.class));
    }

    @Test
    void shouldNormalizeEmailOnLogin() {
        User user = createUser("test@example.com", "hashedPassword", "Test");
        when(userRepository.findByEmailAndActiveIsTrue("test@example.com")).thenReturn(Optional.of(user));
        when(passwordEncoder.matches("password123", "hashedPassword")).thenReturn(true);

        UserResponse result = assertOk(authService.login(
                new com.felipemelozx.kairos.dto.request.LoginRequest("  TEST@Example.COM  ", "password123")));

        assertThat(result.email()).isEqualTo("test@example.com");
        verify(userRepository).findByEmailAndActiveIsTrue("test@example.com");
    }

    @Test
    void shouldNormalizeEmailOnGoogleLogin() {
        when(userRepository.findByEmailAndActiveIsTrue("google@example.com")).thenReturn(Optional.empty());
        when(userRepository.save(any(User.class))).thenAnswer(inv -> {
            User u = inv.getArgument(0);
            u.setId(UUID.randomUUID());
            u.setCreatedAt(Instant.now());
            return u;
        });

        UserResponse result = authService.findOrCreateGoogleUser("  Google@Example.COM  ", "Google User", "https://picture.url");

        assertThat(result.email()).isEqualTo("google@example.com");
        verify(userRepository).findByEmailAndActiveIsTrue("google@example.com");
    }

    @Test
    void shouldRotateRefreshTokenForActiveUser() {
        User user = createUser("active@example.com", "hash", "Active");
        user.setTokenVersion(1);
        when(jwtService.validateToken("refresh-jwt")).thenReturn(true);
        when(jwtService.isRefreshToken("refresh-jwt")).thenReturn(true);
        when(jwtService.getUserIdFromToken("refresh-jwt")).thenReturn(user.getId().toString());
        when(jwtService.getTokenVersionFromToken("refresh-jwt")).thenReturn(1);
        when(userRepository.findByIdForUpdateAndActiveIsTrue(user.getId())).thenReturn(Optional.of(user));

        AuthService.RotatedSession rotated = assertOk(authService.rotateRefreshToken("refresh-jwt"));

        assertThat(rotated.userId()).isEqualTo(user.getId());
        assertThat(rotated.tokenVersion()).isEqualTo(2);
        verify(userRepository).save(user);
    }

    @Test
    void shouldRejectRefreshTokenForInactiveUser() {
        UUID userId = UUID.randomUUID();
        when(jwtService.validateToken("refresh-jwt")).thenReturn(true);
        when(jwtService.isRefreshToken("refresh-jwt")).thenReturn(true);
        when(jwtService.getUserIdFromToken("refresh-jwt")).thenReturn(userId.toString());
        when(jwtService.getTokenVersionFromToken("refresh-jwt")).thenReturn(0);
        when(userRepository.findByIdForUpdateAndActiveIsTrue(userId)).thenReturn(Optional.empty());

        AppError error = assertErr(authService.rotateRefreshToken("refresh-jwt"));

        assertThat(error.code()).isEqualTo("UNAUTHORIZED");
    }

    @Test
    void shouldFindActiveUserByIdAndRejectInactive() {
        User user = createUser("me@example.com", "hash", "Me");
        when(userRepository.findByIdAndActiveIsTrue(user.getId())).thenReturn(Optional.of(user));
        UUID inactiveId = UUID.randomUUID();
        when(userRepository.findByIdAndActiveIsTrue(inactiveId)).thenReturn(Optional.empty());

        User found = assertOk(authService.findUserById(user.getId()));
        AppError notFound = assertErr(authService.findUserById(inactiveId));

        assertThat(found.getId()).isEqualTo(user.getId());
        assertThat(notFound.code()).isEqualTo("NOT_FOUND");
    }

    @Test
    void shouldHandleNullFieldsInAuthRequestRecords() {
        com.felipemelozx.kairos.dto.request.LoginRequest login =
                new com.felipemelozx.kairos.dto.request.LoginRequest(null, "secret");
        RegisterRequest register = new RegisterRequest(null, "secret123", null);

        assertThat(login.email()).isNull();
        assertThat(register.email()).isNull();
        assertThat(register.name()).isNull();
    }

    private <T> T assertOk(Result<T> result) {
        assertThat(result).isInstanceOf(Result.Ok.class);
        return ((Result.Ok<T>) result).value();
    }

    private <T> AppError assertErr(Result<T> result) {
        assertThat(result).isInstanceOf(Result.Err.class);
        return ((Result.Err<T>) result).error();
    }

    private User createUser(String email, String passwordHash, String name) {
        User user = new User();
        user.setId(UUID.randomUUID());
        user.setEmail(email);
        user.setPasswordHash(passwordHash);
        user.setName(name);
        user.setProvider(AuthProvider.LOCAL);
        user.setActive(true);
        user.setCreatedAt(Instant.now());
        return user;
    }
}
