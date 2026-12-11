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
  validateDatabaseEnv,
  validateGoogleOAuthEnv,
} from "./authRules";
import { checkRateLimit } from "./rateLimit";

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
  assert.equal(mapAuthError("Invalid email or password").code, "invalid_credentials");
  const unverified = mapAuthError("Email not confirmed");
  assert.equal(unverified.code, "email_not_confirmed");
  assert.equal(unverified.canResendVerification, true);
  assert.equal(mapAuthError("An account with this email already exists").code, "already_registered");
  assert.equal(mapAuthError("access_denied: User denied access").code, "oauth_cancelled");
  assert.equal(mapAuthError("Too many requests (429)").code, "rate_limited");
  assert.equal(mapAuthError("OAuth state expired").code, "expired_code");
  assert.equal(mapAuthError("DATABASE_URL is not configured yet").code, "database_unavailable");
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

test("extractUserProfileFields normalizes Prisma User fields safely and enforces DB role", () => {
  const resident = extractUserProfileFields({
    id: "user-123",
    email: "TestUser@Gmail.com",
    name: "Asha Rao",
    image: "https://lh3.googleusercontent.com/a/avatar.png",
    role: "RESIDENT",
    wardName: "Koramangala",
    ecoPoints: 150,
    emailVerified: new Date("2026-12-10T10:00:00Z"),
    provider: "google",
  });
  assert.equal(resident.fullName, "Asha Rao");
  assert.equal(resident.email, "testuser@gmail.com");
  assert.equal(resident.avatarUrl, "https://lh3.googleusercontent.com/a/avatar.png");
  assert.equal(resident.role, "RESIDENT");
  assert.equal(resident.points, 150);
  assert.equal(resident.emailVerified, true);
  assert.equal(resident.provider, "google");

  const admin = extractUserProfileFields({
    id: "admin-1",
    email: "gcsrujan000@gmail.com",
    name: "Admin User",
    role: "ADMIN",
  });
  assert.equal(admin.role, "ADMIN");
});

test("validateDatabaseEnv and validateGoogleOAuthEnv detect missing, placeholder, invalid, and ready credentials", () => {
  assert.equal(validateDatabaseEnv("").status, "missing");
  assert.equal(validateDatabaseEnv("postgresql://postgres:your_password@localhost:5432/db").status, "placeholder");
  assert.equal(validateDatabaseEnv("mysql://localhost:3306/db").status, "invalid_url");
  const readyDb = validateDatabaseEnv("postgresql://postgres:realpass@localhost:5432/ewaste_bengaluru");
  assert.equal(readyDb.configured, true);
  assert.equal(readyDb.status, "ready");

  assert.equal(validateGoogleOAuthEnv("", "").status, "missing");
  assert.equal(validateGoogleOAuthEnv("your_client_id", "your_secret").status, "placeholder");
  const readyOAuth = validateGoogleOAuthEnv("12345.apps.googleusercontent.com", "GOCSPX-secret");
  assert.equal(readyOAuth.configured, true);
  assert.equal(readyOAuth.status, "ready");
});

test("checkRateLimit enforces rolling window thresholds cleanly", () => {
  const now = 1_700_000_000_000;
  const key = `unit-test-${Math.random()}`;
  assert.equal(checkRateLimit(key, 2, 1000, now).allowed, true);
  assert.equal(checkRateLimit(key, 2, 1000, now + 100).allowed, true);
  assert.equal(checkRateLimit(key, 2, 1000, now + 200).allowed, false);
  assert.equal(checkRateLimit(key, 2, 1000, now + 1100).allowed, true);
});
