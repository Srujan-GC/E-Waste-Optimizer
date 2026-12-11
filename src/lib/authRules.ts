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
  return {
    configured: true,
    status: "ready",
    message: "PostgreSQL DATABASE_URL configured.",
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
