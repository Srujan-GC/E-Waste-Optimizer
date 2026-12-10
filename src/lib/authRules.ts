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
 * Prevents open redirect vulnerabilities on /auth/callback and login redirects.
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
        "Your email address is not verified yet. Please check your inbox or resend the verification email below.",
      canResendVerification: true,
    };
  }

  if (
    lower.includes("invalid login credentials") ||
    lower.includes("invalid_credentials") ||
    lower.includes("invalid email or password")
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
      message: "An account with this email already exists. Try signing in or resetting your password.",
    };
  }

  if (
    lower.includes("too many requests") ||
    lower.includes("rate limit") ||
    lower.includes("over_email_send_rate_limit") ||
    lower.includes("429")
  ) {
    return {
      code: "rate_limited",
      message: "Too many authentication attempts. Please wait a minute before trying again.",
    };
  }

  if (
    lower.includes("expired") ||
    lower.includes("otp_expired") ||
    lower.includes("code verifier") ||
    lower.includes("invalid flow state") ||
    lower.includes("invalid grant")
  ) {
    return {
      code: "expired_code",
      message: "This authentication link or code has expired. Please start a fresh sign-in.",
    };
  }

  if (lower.includes("password should be") || lower.includes("weak password")) {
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

export function extractUserProfileFields(
  authUser: {
    id: string;
    email?: string | null;
    email_confirmed_at?: string | null;
    created_at?: string | null;
    app_metadata?: Record<string, unknown> | null;
    user_metadata?: Record<string, unknown> | null;
  },
  profileRow?: Record<string, unknown> | null
): NormalizedProfile {
  const meta = authUser.user_metadata ?? {};
  const appMeta = authUser.app_metadata ?? {};
  const email = String(profileRow?.email || authUser.email || "").trim().toLowerCase();
  const fallbackName = email ? email.split("@")[0] : "Bengaluru Resident";

  const fullName = String(
    profileRow?.full_name || meta.full_name || meta.name || fallbackName
  ).trim();

  const avatarCandidate =
    profileRow?.avatar_url ?? meta.avatar_url ?? meta.picture ?? null;
  const avatarUrl =
    typeof avatarCandidate === "string" && /^https?:\/\//i.test(avatarCandidate.trim())
      ? avatarCandidate.trim()
      : null;

  // Role MUST come from database profile row; fallback defaults strictly to RESIDENT
  const role = normalizeAppRole(profileRow?.role);

  return {
    id: authUser.id,
    fullName: fullName || fallbackName,
    email,
    avatarUrl,
    phoneNumber: String(profileRow?.phone_number || meta.phone_number || "").trim(),
    role,
    corporation:
      profileRow?.corporation != null
        ? String(profileRow.corporation)
        : meta.corporation
          ? String(meta.corporation)
          : null,
    wardNumber:
      profileRow?.ward_number != null ? Number(profileRow.ward_number) : null,
    wardName: String(
      profileRow?.ward_name || meta.ward_name || "Bengaluru"
    ).trim(),
    points: profileRow?.points != null ? Number(profileRow.points) : 0,
    emailVerified: Boolean(authUser.email_confirmed_at),
    provider: String(appMeta.provider || "email"),
    createdAt: String(profileRow?.created_at || authUser.created_at || new Date().toISOString()),
    updatedAt: String(profileRow?.updated_at || authUser.created_at || new Date().toISOString()),
  };
}
