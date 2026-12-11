export type AppRole = "RESIDENT" | "ADMIN";

export type PasswordStrengthResult = {
  score: number;
  checks: {
    minLength: boolean;
    hasUppercase: boolean;
    hasNumber: boolean;
    hasSymbol: boolean;
  };
  valid: boolean;
  label: "Weak" | "Fair" | "Strong";
};

export type NormalizedProfile = {
  id: string;
  fullName: string;
  email: string;
  avatarUrl: string | null;
  phoneNumber: string;
  role: AppRole;
  corporation: string | null;
  wardNumber: number | null;
  wardName: string;
  points: number;
  emailVerified: boolean;
  provider: string;
  createdAt: string;
  updatedAt: string;
};

export function isValidEmail(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 254) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed);
}

export function evaluatePasswordStrength(password: string): PasswordStrengthResult {
  const checks = {
    minLength: password.length >= 8,
    hasUppercase: /[A-Z]/.test(password),
    hasNumber: /\d/.test(password),
    hasSymbol: /[^A-Za-z0-9]/.test(password),
  };
  const score =
    Number(checks.minLength) +
    Number(checks.hasUppercase) +
    Number(checks.hasNumber) +
    Number(checks.hasSymbol);

  const label: PasswordStrengthResult["label"] =
    score <= 1 ? "Weak" : score <= 3 ? "Fair" : "Strong";

  return {
    score,
    checks,
    valid: checks.minLength && checks.hasUppercase && checks.hasNumber,
    label,
  };
}

/**
 * Prevents open redirect vulnerabilities on OAuth and login redirects.
 * Only permits safe same-origin relative paths and blocks auth self-loops.
 */
export function sanitizeRedirectPath(
  candidate: string | null | undefined,
  fallback = "/dashboard"
): string {
  if (!candidate || typeof candidate !== "string") return fallback;
  const trimmed = candidate.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.startsWith("/\\")) {
    return fallback;
  }
  if (/^\/[a-zA-Z]+:/i.test(trimmed) || /[\r\n]/.test(trimmed)) {
    return fallback;
  }
  try {
    const parsed = new URL(trimmed, "https://ewaste-finder.local");
    if (parsed.origin !== "https://ewaste-finder.local") return fallback;
    const pathname = parsed.pathname;
    if (
      pathname === "/auth/callback" ||
      pathname === "/login" ||
      pathname === "/register"
    ) {
      return fallback;
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}

export function normalizeAppRole(value: unknown): AppRole {
  if (typeof value === "string" && value.trim().toUpperCase() === "ADMIN") {
    return "ADMIN";
  }
  return "RESIDENT";
}

export function canAccessRoute(role: AppRole | null | undefined, requiredRole?: AppRole): boolean {
  if (!role) return false;
  if (!requiredRole || requiredRole === "RESIDENT") return true;
  return role === "ADMIN";
}

export type AuthErrorClassification = {
  code:
    | "invalid_credentials"
    | "email_not_confirmed"
    | "already_registered"
    | "weak_password"
    | "rate_limited"
    | "oauth_cancelled"
    | "expired_code"
    | "database_unavailable"
    | "network"
    | "unknown";
  message: string;
  canResendVerification?: boolean;
};

export function mapAuthError(rawError: unknown): AuthErrorClassification {
  const raw =
    typeof rawError === "string"
      ? rawError
      : rawError instanceof Error
        ? rawError.message
        : "";
  const lower = raw.toLowerCase();

  if (
    lower.includes("access_denied") ||
    lower.includes("user denied") ||
    lower.includes("cancelled") ||
    lower.includes("canceled")
  ) {
    return {
      code: "oauth_cancelled",
      message: "Google sign-in was cancelled. You can try again or sign in with email.",
    };
  }

  if (lower.includes("email not confirmed") || lower.includes("not confirmed")) {
    return {
      code: "email_not_confirmed",
      message:
        "Your email address is not verified yet. Please check your inbox or try Google sign-in.",
      canResendVerification: true,
    };
  }

  if (
    lower.includes("invalid login credentials") ||
    lower.includes("invalid_credentials") ||
    lower.includes("invalid email or password") ||
    lower.includes("incorrect email or password")
  ) {
    return {
      code: "invalid_credentials",
      message: "Incorrect email address or password. Please check your credentials and try again.",
    };
  }

  if (
    lower.includes("already registered") ||
    lower.includes("already exists") ||
    lower.includes("user already")
  ) {
    return {
      code: "already_registered",
      message: "An account with this email already exists. Try signing in instead.",
    };
  }

  if (
    lower.includes("too many requests") ||
    lower.includes("rate limit") ||
    lower.includes("429")
  ) {
    return {
      code: "rate_limited",
      message: "Too many authentication attempts. Please wait a minute before trying again.",
    };
  }

  if (
    lower.includes("expired") ||
    lower.includes("invalid flow state") ||
    lower.includes("invalid grant") ||
    lower.includes("oauth state")
  ) {
    return {
      code: "expired_code",
      message: "This sign-in session expired or did not match. Please try signing in again.",
    };
  }

  if (
    lower.includes("database_url") ||
    lower.includes("postgresql") ||
    lower.includes("503") ||
    lower.includes("not configured")
  ) {
    return {
      code: "database_unavailable",
      message: raw.trim() || "PostgreSQL database or Google OAuth credentials are not configured yet.",
    };
  }

  if (lower.includes("password should be") || lower.includes("weak password") || lower.includes("at least 8 characters")) {
    return {
      code: "weak_password",
      message: "Please choose a stronger password with at least 8 characters, an uppercase letter, and a number.",
    };
  }

  if (lower.includes("failed to fetch") || lower.includes("networkerror")) {
    return {
      code: "network",
      message: "Could not reach the authentication server. Check your connection and try again.",
    };
  }

  return {
    code: "unknown",
    message: raw.trim() || "Authentication request failed. Please try again.",
  };
}

export function extractUserProfileFields(row: {
  id: string;
  email: string;
  name?: string | null;
  fullName?: string | null;
  image?: string | null;
  avatarUrl?: string | null;
  phoneNumber?: string | null;
  role?: unknown;
  corporation?: string | null;
  wardNumber?: number | null;
  wardName?: string | null;
  ecoPoints?: number | null;
  points?: number | null;
  emailVerified?: string | Date | boolean | null;
  provider?: string | null;
  createdAt?: string | Date | null;
  updatedAt?: string | Date | null;
}): NormalizedProfile {
  const email = String(row.email || "").trim().toLowerCase();
  const fallbackName = email ? email.split("@")[0] : "Bengaluru Resident";
  const fullName = String(row.fullName || row.name || fallbackName).trim() || fallbackName;
  const avatarCandidate = row.avatarUrl ?? row.image ?? null;
  const avatarUrl =
    typeof avatarCandidate === "string" && /^https?:\/\//i.test(avatarCandidate.trim())
      ? avatarCandidate.trim()
      : null;

  return {
    id: String(row.id),
    fullName,
    email,
    avatarUrl,
    phoneNumber: String(row.phoneNumber || "").trim(),
    role: normalizeAppRole(row.role),
    corporation: row.corporation ? String(row.corporation) : null,
    wardNumber: row.wardNumber != null ? Number(row.wardNumber) : null,
    wardName: String(row.wardName || "Bengaluru").trim(),
    points: Number(row.ecoPoints ?? row.points ?? 0),
    emailVerified: Boolean(row.emailVerified),
    provider: String(row.provider || "google"),
    createdAt: row.createdAt ? new Date(row.createdAt).toISOString() : new Date().toISOString(),
    updatedAt: row.updatedAt ? new Date(row.updatedAt).toISOString() : new Date().toISOString(),
  };
}

export type DatabaseEnvValidationResult = {
  configured: boolean;
  status: "missing" | "placeholder" | "invalid_url" | "ready";
  message: string;
  isNeon?: boolean;
  sslConfigured?: boolean;
  isPooled?: boolean;
};

export function validateDatabaseEnv(rawDatabaseUrl: string | undefined): DatabaseEnvValidationResult {
  const url = (rawDatabaseUrl || "").trim();
  if (!url) {
    return {
      configured: false,
      status: "missing",
      message: "PostgreSQL DATABASE_URL is not configured yet in .env.local.",
    };
  }
  const lower = url.toLowerCase();
  if (
    lower.includes("your_password") ||
    lower.includes("<password>") ||
    lower.includes("placeholder")
  ) {
    return {
      configured: false,
      status: "placeholder",
      message: "Replace placeholder credentials in DATABASE_URL before starting the database.",
    };
  }
  if (!/^postgres(ql)?:\/\//i.test(url)) {
    return {
      configured: false,
      status: "invalid_url",
      message: "DATABASE_URL must be a valid postgresql:// or postgres:// connection string.",
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return {
      configured: false,
      status: "invalid_url",
      message: "DATABASE_URL could not be parsed as a valid PostgreSQL connection string.",
    };
  }

  const host = parsed.hostname.toLowerCase();
  const isNeon = host.includes("neon.tech");
  const isPooled = host.includes("-pooler.");
  const sslMode = (parsed.searchParams.get("sslmode") || "").toLowerCase();
  const sslParam = (parsed.searchParams.get("ssl") || "").toLowerCase();
  const sslConfigured =
    sslMode === "require" ||
    sslMode === "verify-full" ||
    sslMode === "verify-ca" ||
    sslParam === "true";

  if (isNeon && !sslConfigured) {
    return {
      configured: true,
      status: "ready",
      isNeon,
      sslConfigured,
      isPooled,
      message:
        "Neon DATABASE_URL detected; append ?sslmode=require if TLS connection errors occur.",
    };
  }

  return {
    configured: true,
    status: "ready",
    isNeon,
    sslConfigured,
    isPooled,
    message: isNeon
      ? "Neon PostgreSQL DATABASE_URL configured."
      : "PostgreSQL DATABASE_URL configured.",
  };
}

export type GoogleOAuthEnvValidationResult = {
  configured: boolean;
  status: "missing" | "placeholder" | "ready";
  message: string;
};

export function validateGoogleOAuthEnv(
  rawClientId: string | undefined,
  rawClientSecret: string | undefined
): GoogleOAuthEnvValidationResult {
  const clientId = (rawClientId || "").trim();
  const clientSecret = (rawClientSecret || "").trim();
  if (!clientId || !clientSecret) {
    return {
      configured: false,
      status: "missing",
      message:
        "Google OAuth credentials (GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET) are not configured yet in .env.local.",
    };
  }
  if (
    clientId.toLowerCase().includes("your_") ||
    clientSecret.toLowerCase().includes("your_") ||
    clientId.toLowerCase().includes("placeholder") ||
    clientSecret.toLowerCase().includes("placeholder")
  ) {
    return {
      configured: false,
      status: "placeholder",
      message:
        "Replace placeholder GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET values in .env.local.",
    };
  }
  return {
    configured: true,
    status: "ready",
    message: "Google OAuth 2.0 credentials configured.",
  };
}

export function buildRuntimeDatabaseUrl(rawDatabaseUrl: string | undefined): string {
  const url = (rawDatabaseUrl || "").trim();
  if (!url || !/^postgres(ql)?:\/\//i.test(url)) {
    return url;
  }

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return url;
  }

  const host = parsed.hostname.toLowerCase();
  if (!host.includes("neon.tech")) {
    return url;
  }

  if (!parsed.searchParams.has("sslmode")) {
    parsed.searchParams.set("sslmode", "require");
  }
  if (host.includes("-pooler.") && !parsed.searchParams.has("pgbouncer")) {
    parsed.searchParams.set("pgbouncer", "true");
  }
  if (!parsed.searchParams.has("connect_timeout")) {
    parsed.searchParams.set("connect_timeout", "15");
  }
  if (!parsed.searchParams.has("pool_timeout")) {
    parsed.searchParams.set("pool_timeout", "20");
  }
  if (!parsed.searchParams.has("connection_limit")) {
    parsed.searchParams.set("connection_limit", "5");
  }

  return parsed.toString();
}

export function isTransientPrismaConnectionError(errorOrMessage: unknown): boolean {
  if (!errorOrMessage) return false;

  const code =
    typeof errorOrMessage === "object" &&
    errorOrMessage !== null &&
    "code" in errorOrMessage
      ? String((errorOrMessage as { code?: unknown }).code || "")
      : "";

  if (code === "P1001" || code === "P1002" || code === "P1008" || code === "P1017") {
    return true;
  }

  const message =
    typeof errorOrMessage === "string"
      ? errorOrMessage
      : errorOrMessage instanceof Error
        ? errorOrMessage.message
        : String(errorOrMessage);

  const lower = message.toLowerCase();
  return (
    lower.includes("connection reset by peer") ||
    lower.includes("connectionreset") ||
    lower.includes("econnreset") ||
    lower.includes("code: 104") ||
    lower.includes("server has closed the connection") ||
    lower.includes("connection closed") ||
    lower.includes("broken pipe") ||
    lower.includes("can't reach database server") ||
    lower.includes("timed out fetching a new connection")
  );
}

export function isAllowedMutationOrigin(params: {
  originHeader: string | undefined;
  hasSessionCookie: boolean;
  allowedOrigins: ReadonlySet<string>;
}): boolean {
  const rawOrigin = (params.originHeader || "").trim();
  if (!rawOrigin) {
    // Reject missing Origin on cookie-authenticated mutations (SameSite=None CSRF defense).
    return !params.hasSessionCookie;
  }
  try {
    const parsedOrigin = new URL(rawOrigin).origin;
    return params.allowedOrigins.has(parsedOrigin);
  } catch {
    return false;
  }
}

export type GoogleIdTokenClaimsInput = {
  iss?: unknown;
  aud?: unknown;
  azp?: unknown;
  sub?: unknown;
  email?: unknown;
  email_verified?: unknown;
  nonce?: unknown;
  name?: unknown;
  picture?: unknown;
  exp?: unknown;
  iat?: unknown;
};

export type GoogleIdTokenClaimValidation =
  | {
      ok: true;
      sub: string;
      email: string;
      name: string | null;
      picture: string | null;
    }
  | {
      ok: false;
      reason: string;
    };

export function validateGoogleIdTokenClaims(
  claims: GoogleIdTokenClaimsInput,
  options: {
    expectedClientId: string;
    expectedNonce?: string;
    nowSeconds?: number;
  }
): GoogleIdTokenClaimValidation {
  const nowSeconds = options.nowSeconds ?? Math.floor(Date.now() / 1000);
  const iss = typeof claims.iss === "string" ? claims.iss.trim() : "";
  if (iss !== "https://accounts.google.com" && iss !== "accounts.google.com") {
    return { ok: false, reason: "Invalid Google ID token issuer." };
  }

  const expectedClientId = options.expectedClientId.trim();
  const audMatches = Array.isArray(claims.aud)
    ? claims.aud.includes(expectedClientId) && claims.azp === expectedClientId
    : claims.aud === expectedClientId;
  if (!expectedClientId || !audMatches) {
    return { ok: false, reason: "Google ID token audience mismatch." };
  }

  const exp = typeof claims.exp === "number" ? claims.exp : Number(claims.exp);
  if (!Number.isFinite(exp) || exp <= nowSeconds) {
    return { ok: false, reason: "Google ID token has expired." };
  }

  if (claims.iat !== undefined) {
    const iat = typeof claims.iat === "number" ? claims.iat : Number(claims.iat);
    if (Number.isFinite(iat) && iat > nowSeconds + 300) {
      return { ok: false, reason: "Google ID token issued-at timestamp is invalid." };
    }
  }

  if (options.expectedNonce) {
    const tokenNonce = typeof claims.nonce === "string" ? claims.nonce : "";
    if (!tokenNonce || tokenNonce !== options.expectedNonce) {
      return { ok: false, reason: "Google ID token nonce mismatch." };
    }
  }

  const sub = typeof claims.sub === "string" ? claims.sub.trim() : "";
  const email = typeof claims.email === "string" ? claims.email.trim().toLowerCase() : "";
  const emailVerified = claims.email_verified === true || claims.email_verified === "true";

  if (!sub || !isValidEmail(email) || !emailVerified) {
    return { ok: false, reason: "Google ID token missing verified email or subject." };
  }

  return {
    ok: true,
    sub,
    email,
    name: typeof claims.name === "string" && claims.name.trim() ? claims.name.trim() : null,
    picture:
      typeof claims.picture === "string" && claims.picture.trim() ? claims.picture.trim() : null,
  };
}

export function normalizeOAuthEnvValue(raw: string | undefined): string {
  const trimmed = (raw || "").trim();
  if (
    trimmed.length >= 2 &&
    ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'")))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

export function classifyGoogleTokenError(params: {
  httpStatus: number;
  error?: unknown;
  errorDescription?: unknown;
  redirectUri: string;
}): {
  googleError: string;
  googleDescription: string;
  userMessage: string;
} {
  const googleError = String(params.error || `http_${params.httpStatus}`).trim();
  const googleDescription = String(params.errorDescription || "").trim();

  if (googleError === "redirect_uri_mismatch") {
    return {
      googleError,
      googleDescription,
      userMessage: `Google OAuth redirect_uri_mismatch for ${params.redirectUri}. Verify that exact Authorized Redirect URI in Google Cloud Console.`,
    };
  }
  if (googleError === "invalid_client") {
    return {
      googleError,
      googleDescription,
      userMessage:
        "Google OAuth invalid_client: GOOGLE_CLIENT_ID or GOOGLE_CLIENT_SECRET does not match an active Web Client in Google Cloud Console. Verify GOOGLE_CLIENT_SECRET in AI Studio Secrets.",
    };
  }
  if (googleError === "invalid_grant") {
    return {
      googleError,
      googleDescription,
      userMessage:
        "Google authorization code expired, was already used, or failed PKCE verification (invalid_grant). Please try signing in again.",
    };
  }
  return {
    googleError,
    googleDescription,
    userMessage: googleDescription
      ? `Google token exchange failed (${googleError}): ${googleDescription}`
      : `Google token exchange failed (${googleError}).`,
  };
}
