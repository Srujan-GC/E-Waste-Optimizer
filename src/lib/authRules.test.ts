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
  assert.equal(readyDb.isNeon, false);

  const neonPooled = validateDatabaseEnv(
    "postgresql://neondb_owner:secret@ep-demo-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=require"
  );
  assert.equal(neonPooled.configured, true);
  assert.equal(neonPooled.status, "ready");
  assert.equal(neonPooled.isNeon, true);
  assert.equal(neonPooled.sslConfigured, true);
  assert.equal(neonPooled.isPooled, true);

  const neonNoSsl = validateDatabaseEnv(
    "postgresql://neondb_owner:secret@ep-demo.ap-southeast-1.aws.neon.tech/neondb"
  );
  assert.equal(neonNoSsl.configured, true);
  assert.equal(neonNoSsl.isNeon, true);
  assert.equal(neonNoSsl.sslConfigured, false);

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

test("buildRuntimeDatabaseUrl configures Neon pooler timeouts and pgbouncer without mutating non-Neon URLs", async () => {
  const { buildRuntimeDatabaseUrl, isTransientPrismaConnectionError } = await import("./authRules.ts");

  const neonRuntime = buildRuntimeDatabaseUrl(
    "postgresql://neondb_owner:secret@ep-soft-cell-pooler.eu-west-2.aws.neon.tech/neondb?sslmode=require"
  );
  const parsed = new URL(neonRuntime);
  assert.equal(parsed.searchParams.get("pgbouncer"), "true");
  assert.equal(parsed.searchParams.get("sslmode"), "require");
  assert.equal(parsed.searchParams.get("connect_timeout"), "15");
  assert.equal(parsed.searchParams.get("pool_timeout"), "20");
  assert.equal(parsed.searchParams.get("connection_limit"), "5");

  const localRuntime = buildRuntimeDatabaseUrl("postgresql://postgres:pass@localhost:5432/ewaste");
  assert.equal(localRuntime, "postgresql://postgres:pass@localhost:5432/ewaste");

  assert.equal(
    isTransientPrismaConnectionError(
      'Error in PostgreSQL connection: Error { kind: Io, cause: Some(Os { code: 104, kind: ConnectionReset, message: "Connection reset by peer" }) }'
    ),
    true
  );
  assert.equal(isTransientPrismaConnectionError({ code: "P1017", message: "Server closed" }), true);
  assert.equal(isTransientPrismaConnectionError({ code: "P2002", message: "Unique constraint failed" }), false);
});

test("isAllowedMutationOrigin validates APP_URL and blocks cross-origin or missing-origin cookie mutations", async () => {
  const { isAllowedMutationOrigin } = await import("./authRules.ts");
  const allowed = new Set([
    "https://ais-dev-demo.asia-southeast1.run.app",
    "http://localhost:3000",
  ]);

  assert.equal(
    isAllowedMutationOrigin({
      originHeader: "https://ais-dev-demo.asia-southeast1.run.app",
      hasSessionCookie: true,
      allowedOrigins: allowed,
    }),
    true
  );
  assert.equal(
    isAllowedMutationOrigin({
      originHeader: "https://evil.example.com",
      hasSessionCookie: true,
      allowedOrigins: allowed,
    }),
    false
  );
  assert.equal(
    isAllowedMutationOrigin({
      originHeader: undefined,
      hasSessionCookie: true,
      allowedOrigins: allowed,
    }),
    false
  );
  assert.equal(
    isAllowedMutationOrigin({
      originHeader: undefined,
      hasSessionCookie: false,
      allowedOrigins: allowed,
    }),
    true
  );
});

test("validateGoogleIdTokenClaims verifies issuer, audience, expiry, nonce, and verified email", async () => {
  const { validateGoogleIdTokenClaims } = await import("./authRules.ts");
  const now = 1_750_000_000;

  const valid = validateGoogleIdTokenClaims(
    {
      iss: "https://accounts.google.com",
      aud: "client-123.apps.googleusercontent.com",
      sub: "google-sub-99",
      email: "Resident@Example.com",
      email_verified: true,
      nonce: "nonce-abc",
      name: "Asha Rao",
      exp: now + 3600,
      iat: now - 5,
    },
    {
      expectedClientId: "client-123.apps.googleusercontent.com",
      expectedNonce: "nonce-abc",
      nowSeconds: now,
    }
  );
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.email, "resident@example.com");
    assert.equal(valid.sub, "google-sub-99");
  }

  assert.equal(
    validateGoogleIdTokenClaims(
      {
        iss: "https://evil.example.com",
        aud: "client-123.apps.googleusercontent.com",
        sub: "google-sub-99",
        email: "resident@example.com",
        email_verified: true,
        nonce: "nonce-abc",
        exp: now + 3600,
      },
      { expectedClientId: "client-123.apps.googleusercontent.com", expectedNonce: "nonce-abc", nowSeconds: now }
    ).ok,
    false
  );

  assert.equal(
    validateGoogleIdTokenClaims(
      {
        iss: "https://accounts.google.com",
        aud: "wrong-client",
        sub: "google-sub-99",
        email: "resident@example.com",
        email_verified: true,
        nonce: "nonce-abc",
        exp: now + 3600,
      },
      { expectedClientId: "client-123.apps.googleusercontent.com", expectedNonce: "nonce-abc", nowSeconds: now }
    ).ok,
    false
  );

  assert.equal(
    validateGoogleIdTokenClaims(
      {
        iss: "https://accounts.google.com",
        aud: "client-123.apps.googleusercontent.com",
        sub: "google-sub-99",
        email: "resident@example.com",
        email_verified: true,
        nonce: "wrong-nonce",
        exp: now + 3600,
      },
      { expectedClientId: "client-123.apps.googleusercontent.com", expectedNonce: "nonce-abc", nowSeconds: now }
    ).ok,
    false
  );

  assert.equal(
    validateGoogleIdTokenClaims(
      {
        iss: "https://accounts.google.com",
        aud: "client-123.apps.googleusercontent.com",
        sub: "google-sub-99",
        email: "resident@example.com",
        email_verified: false,
        nonce: "nonce-abc",
        exp: now + 3600,
      },
      { expectedClientId: "client-123.apps.googleusercontent.com", expectedNonce: "nonce-abc", nowSeconds: now }
    ).ok,
    false
  );
});

test("normalizeOAuthEnvValue strips accidental quotes and whitespace cleanly", async () => {
  const { normalizeOAuthEnvValue } = await import("./authRules.ts");
  assert.equal(normalizeOAuthEnvValue('  "GOCSPX-abc123"  '), "GOCSPX-abc123");
  assert.equal(normalizeOAuthEnvValue(" 'client-id.apps.googleusercontent.com' "), "client-id.apps.googleusercontent.com");
  assert.equal(normalizeOAuthEnvValue("GOCSPX-plain"), "GOCSPX-plain");
  assert.equal(normalizeOAuthEnvValue(undefined), "");
});

test("classifyGoogleTokenError distinguishes invalid_client, redirect_uri_mismatch, and invalid_grant", async () => {
  const { classifyGoogleTokenError } = await import("./authRules.ts");
  const redirectUri = "https://ais-dev-demo.asia-southeast1.run.app/api/auth/callback/google";

  const badClient = classifyGoogleTokenError({
    httpStatus: 401,
    error: "invalid_client",
    errorDescription: "The provided client secret is invalid.",
    redirectUri,
  });
  assert.equal(badClient.googleError, "invalid_client");
  assert.match(badClient.userMessage, /invalid_client/i);
  assert.match(badClient.userMessage, /GOOGLE_CLIENT_SECRET/i);

  const badRedirect = classifyGoogleTokenError({
    httpStatus: 400,
    error: "redirect_uri_mismatch",
    errorDescription: "Bad Request",
    redirectUri,
  });
  assert.equal(badRedirect.googleError, "redirect_uri_mismatch");
  assert.match(badRedirect.userMessage, /redirect_uri_mismatch/i);
  assert.match(badRedirect.userMessage, new RegExp(redirectUri.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));

  const badGrant = classifyGoogleTokenError({
    httpStatus: 400,
    error: "invalid_grant",
    errorDescription: "Malformed auth code.",
    redirectUri,
  });
  assert.equal(badGrant.googleError, "invalid_grant");
  assert.match(badGrant.userMessage, /invalid_grant/i);
});
