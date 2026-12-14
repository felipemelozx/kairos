package com.felipemelozx.kairos.config;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.boot.DefaultApplicationArguments;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.test.util.ReflectionTestUtils;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class RequiredSecretsValidatorTest {

    private static final String VALID_JWT_SECRET =
            "kairos-prod-jwt-signing-key-9f8e7d6c5b4a3210-minimum-length";
    private static final String VALID_CSRF_SECRET =
            "kairos-prod-csrf-hmac-key-0123456789abcdef-minimum-length";

    private RequiredSecretsValidator createValidator(
            String jwtSecret,
            String csrfSecret,
            String... activeProfiles
    ) {
        MockEnvironment environment = new MockEnvironment();
        if (activeProfiles.length > 0) {
            environment.setActiveProfiles(activeProfiles);
        }
        RequiredSecretsValidator validator = new RequiredSecretsValidator(environment);
        ReflectionTestUtils.setField(validator, "jwtSecret", jwtSecret);
        ReflectionTestUtils.setField(validator, "csrfSecret", csrfSecret);
        return validator;
    }

    @Test
    void shouldSkipValidationWhenNoActiveProfileIsSet() {
        RequiredSecretsValidator validator = createValidator(null, "");

        assertThatCode(() -> validator.run(new DefaultApplicationArguments()))
                .doesNotThrowAnyException();
    }

    @Test
    void shouldSkipValidationWhenDevProfileIsActiveEvenWithPlaceholderSecrets() {
        RequiredSecretsValidator validator = createValidator(
                "default-secret-change-in-production-min-256-bits-long-for-testing",
                "default-csrf-secret-change-in-production-min-256-bits",
                "dev"
        );

        assertThatCode(() -> validator.run(new DefaultApplicationArguments()))
                .doesNotThrowAnyException();
    }

    @Test
    void shouldPassInProdWhenSecretsAreValid() {
        RequiredSecretsValidator validator = createValidator(VALID_JWT_SECRET, VALID_CSRF_SECRET, "prod");

        assertThatCode(() -> validator.run(new DefaultApplicationArguments()))
                .doesNotThrowAnyException();
    }

    @Test
    void shouldPassInProdWhenTrimmedSecretsMeetMinimumLength() {
        RequiredSecretsValidator validator = createValidator(
                "  " + VALID_JWT_SECRET + "  ",
                "\t" + VALID_CSRF_SECRET + "\n",
                "prod"
        );

        assertThatCode(() -> validator.run(new DefaultApplicationArguments()))
                .doesNotThrowAnyException();
    }

    @Test
    void shouldFailInProdWhenSecretsAreNullOrBlank() {
        RequiredSecretsValidator validator = createValidator(null, "   ", "prod");

        assertThatThrownBy(() -> validator.run(new DefaultApplicationArguments()))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("Missing or unsafe production secrets:")
                .hasMessageContaining("JWT_SECRET/jwt.secret is missing")
                .hasMessageContaining("CSRF_SECRET/app.security.csrf.secret is missing");
    }

    @Test
    void shouldFailInProdWhenSecretsAreShorterThanMinimumLengthAfterTrimming() {
        RequiredSecretsValidator validator = createValidator(
                "short-jwt-secret",
                "    " + "a".repeat(31) + "    ",
                "prod"
        );

        assertThatThrownBy(() -> validator.run(new DefaultApplicationArguments()))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("JWT_SECRET/jwt.secret must be >= 32 chars")
                .hasMessageContaining("CSRF_SECRET/app.security.csrf.secret must be >= 32 chars");
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "default-secret-change-in-production-min-256-bits-long-for-testing",
            "ChangeMe-123456789012345678901234567890",
            "my-PLACEHOLDER-secret-12345678901234567890",
            "prod-change-me-key-12345678901234567890",
            "custom-client-secret-12345678901234567890"
    })
    void shouldFailInProdWhenJwtSecretUsesPlaceholder(String placeholderJwt) {
        RequiredSecretsValidator validator = createValidator(placeholderJwt, VALID_CSRF_SECRET, "prod");

        assertThatThrownBy(() -> validator.run(new DefaultApplicationArguments()))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("JWT_SECRET/jwt.secret uses a placeholder value")
                .hasMessageNotContaining("CSRF_SECRET/app.security.csrf.secret");
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "default-csrf-secret-change-in-production-min-256-bits",
            "my-client-id-value-12345678901234567890"
    })
    void shouldFailInProdWhenCsrfSecretUsesPlaceholder(String placeholderCsrf) {
        RequiredSecretsValidator validator = createValidator(VALID_JWT_SECRET, placeholderCsrf, "prod");

        assertThatThrownBy(() -> validator.run(new DefaultApplicationArguments()))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("CSRF_SECRET/app.security.csrf.secret uses a placeholder value")
                .hasMessageNotContaining("JWT_SECRET/jwt.secret");
    }

    @Test
    void shouldReportOnlyFailingSecretWhenJwtIsValidAndCsrfIsTooShort() {
        RequiredSecretsValidator validator = createValidator(VALID_JWT_SECRET, "too-short-csrf", "prod");

        assertThatThrownBy(() -> validator.run(new DefaultApplicationArguments()))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("CSRF_SECRET/app.security.csrf.secret must be >= 32 chars")
                .hasMessageNotContaining("JWT_SECRET/jwt.secret");
    }
}
