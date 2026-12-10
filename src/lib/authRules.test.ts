import test from "node:test";
import assert from "node:assert/strict";
import {
  canAccessRoute,
  evaluatePasswordStrength,
  extractUserProfileFields,
  isValidEmail,
  mapAuthError,
  normalizeAppRole,
  sanitizeRedirectPath,
} from "./authRules";

test("isValidEmail validates standard emails and rejects malformed inputs", () => {
  assert.equal(isValidEmail("resident@bengaluru.in"), true);
  assert.equal(isValidEmail("user+ewaste@gmail.com"), true);
  assert.equal(isValidEmail(""), false);
  assert.equal(isValidEmail("invalid-email"), false);
  assert.equal(isValidEmail("user@domain"), false);
  assert.equal(isValidEmail("user name@gmail.com"), false);
});

test("evaluatePasswordStrength requires 8+ chars, uppercase, and number", () => {
  assert.equal(evaluatePasswordStrength("short1A").valid, false);
  assert.equal(evaluatePasswordStrength("lowercase123").valid, false);
  assert.equal(evaluatePasswordStrength("UPPERCASEONLY").valid, false);
  const strong = evaluatePasswordStrength("GreenWard2025!");
  assert.equal(strong.valid, true);
  assert.equal(strong.score, 4);
  assert.equal(strong.label, "Strong");
});

test("sanitizeRedirectPath blocks open redirects and auth loops", () => {
  assert.equal(sanitizeRedirectPath("/dashboard"), "/dashboard");
  assert.equal(sanitizeRedirectPath("/my-pickups?status=pending"), "/my-pickups?status=pending");
  assert.equal(sanitizeRedirectPath("https://evil.example/phish"), "/dashboard");
  assert.equal(sanitizeRedirectPath("//evil.example/steal"), "/dashboard");
  assert.equal(sanitizeRedirectPath("/\\evil.example"), "/dashboard");
  assert.equal(sanitizeRedirectPath("/javascript:alert(1)"), "/dashboard");
  assert.equal(sanitizeRedirectPath("/auth/callback?code=123"), "/dashboard");
  assert.equal(sanitizeRedirectPath("/login"), "/dashboard");
  assert.equal(sanitizeRedirectPath("/register"), "/dashboard");
});

test("mapAuthError handles invalid credentials, unverified email, rate limits, and OAuth cancellation", () => {
  assert.equal(mapAuthError("Invalid login credentials").code, "invalid_credentials");
  const unverified = mapAuthError("Email not confirmed");
  assert.equal(unverified.code, "email_not_confirmed");
  assert.equal(unverified.canResendVerification, true);
  assert.equal(mapAuthError("User already registered").code, "already_registered");
  assert.equal(mapAuthError("access_denied: User denied access").code, "oauth_cancelled");
  assert.equal(mapAuthError("Email rate limit exceeded (429)").code, "rate_limited");
  assert.equal(mapAuthError("OTP_expired or invalid flow state").code, "expired_code");
});

test("normalizeAppRole and canAccessRoute prevent client privilege escalation", () => {
  assert.equal(normalizeAppRole(undefined), "RESIDENT");
  assert.equal(normalizeAppRole("superuser"), "RESIDENT");
  assert.equal(normalizeAppRole("ADMIN"), "ADMIN");
  assert.equal(canAccessRoute("RESIDENT", "RESIDENT"), true);
  assert.equal(canAccessRoute("RESIDENT", "ADMIN"), false);
  assert.equal(canAccessRoute("ADMIN", "RESIDENT"), true);
  assert.equal(canAccessRoute("ADMIN", "ADMIN"), true);
  assert.equal(canAccessRoute(null, "RESIDENT"), false);
});

test("extractUserProfileFields pulls Google SSO metadata safely and enforces DB role", () => {
  const profile = extractUserProfileFields(
    {
      id: "user-123",
      email: "TestUser@Gmail.com",
      email_confirmed_at: "2026-12-10T10:00:00Z",
      app_metadata: { provider: "google" },
      user_metadata: {
        name: "Asha Rao",
        picture: "https://lh3.googleusercontent.com/a/avatar.png",
        role: "ADMIN", // Ignored because profileRow does not grant ADMIN
      },
    },
    null
  );
  assert.equal(profile.fullName, "Asha Rao");
  assert.equal(profile.email, "testuser@gmail.com");
  assert.equal(profile.avatarUrl, "https://lh3.googleusercontent.com/a/avatar.png");
  assert.equal(profile.role, "RESIDENT");
  assert.equal(profile.emailVerified, true);
  assert.equal(profile.provider, "google");
});
