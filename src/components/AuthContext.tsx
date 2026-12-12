import { createContext, useCallback, useContext, useEffect, useState } from "react";
import {
  clearSession,
  fetchCurrentUser,
  fetchServerHealth,
  loginResident,
  registerResident,
  type AuthResponse,
  type AuthUser,
} from "@/lib/api";
import { mapAuthError, sanitizeRedirectPath } from "@/lib/authRules";

type UpdateProfileInput = {
  fullName: string;
  phoneNumber: string;
  wardName: string;
  corporation?: string | null;
  wardNumber?: number | null;
};

type AuthContextValue = {
  user: AuthUser | null;
  loading: boolean;
  authConfigured: boolean;
  googleOAuthConfigured: boolean;
  authConfigMessage: string;
  refreshUser: () => Promise<AuthUser | null>;
  signInWithEmail: (email: string, password: string) => Promise<AuthResponse>;
  signUpWithEmail: (params: {
    fullName: string;
    email: string;
    password: string;
    wardName?: string;
    corporation?: string | null;
  }) => Promise<AuthResponse>;
  signInWithGoogle: (nextPath?: string) => Promise<void>;
  resendVerificationEmail: (email: string) => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  updatePassword: (newPassword: string) => Promise<void>;
  updateProfile: (input: UpdateProfileInput) => Promise<AuthUser>;
  deleteAccount: (confirmation: string) => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [authConfigured, setAuthConfigured] = useState(true);
  const [googleOAuthConfigured, setGoogleOAuthConfigured] = useState(true);
  const [authConfigMessage, setAuthConfigMessage] = useState("");

  const refreshUser = useCallback(async () => {
    const current = await fetchCurrentUser();
    setUser(current);
    return current;
  }, []);

  useEffect(() => {
    let active = true;
    const init = async () => {
      try {
        const health = await fetchServerHealth();
        if (!active) return;
        setAuthConfigured(health.authConfigured);
        setGoogleOAuthConfigured(health.googleOAuthConfigured);
        setAuthConfigMessage(health.authMessage);

        if (health.dbConfigured) {
          const current = await fetchCurrentUser();
          if (active) setUser(current);
        } else {
          setUser(null);
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    init();
    return () => {
      active = false;
    };
  }, []);

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    const auth = await loginResident(email, password);
    setUser(auth.user);
    return auth;
  }, []);

  const signUpWithEmail = useCallback(
    async ({
      fullName,
      email,
      password,
      wardName,
      corporation,
    }: {
      fullName: string;
      email: string;
      password: string;
      wardName?: string;
      corporation?: string | null;
    }) => {
      const auth = await registerResident(fullName, email, password, wardName, corporation);
      if (!auth.requiresEmailVerification) {
        setUser(auth.user);
      }
      return auth;
    },
    []
  );

  const signInWithGoogle = useCallback(
    async (nextPath = "/dashboard") => {
      const safeNext = sanitizeRedirectPath(nextPath, "/dashboard");
      const res = await fetch(`/api/auth/url?next=${encodeURIComponent(safeNext)}`, {
        credentials: "include",
      });
      const payload = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
      if (!res.ok || !payload.url) {
        throw new Error(payload.error || "Google OAuth 2.0 is not configured on the server.");
      }

      const isMobileOrTouch =
        /Mobi|Android|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent) ||
        (typeof navigator.maxTouchPoints === "number" && navigator.maxTouchPoints > 0) ||
        (typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse)").matches) ||
        window.innerWidth < 820;

      if (isMobileOrTouch) {
        window.location.href = payload.url;
        // Keep pending promise so callers remain in loading state while browser navigates
        return new Promise<void>(() => {});
      }

      const popup = window.open(
        payload.url,
        "ewaste_google_oauth",
        "width=520,height=640,menubar=no,toolbar=no,location=yes"
      );

      if (!popup || popup.closed) {
        window.location.href = payload.url;
        return new Promise<void>(() => {});
      }

      await new Promise<void>((resolve, reject) => {
        let settled = false;
        const errRef = `oauth_ref_${Math.random().toString(36).slice(2, 8)}`;
        const cleanup = () => {
          window.removeEventListener("message", onMessage);
          window.clearInterval(pollTimer);
        };

        const onMessage = async (event: MessageEvent) => {
          if (event.origin !== window.location.origin) return;
          const data = event.data as { type?: string; message?: string } | null;
          if (!data || !data.type) return;

          if (data.type === "OAUTH_AUTH_SUCCESS") {
            settled = true;
            cleanup();
            try {
              await refreshUser();
              resolve();
            } catch (err) {
              reject(err);
            }
          } else if (data.type === "OAUTH_AUTH_ERROR") {
            settled = true;
            cleanup();
            reject(new Error(`${data.message || "Google sign-in did not complete."} [Ref: ${errRef}]`));
          }
        };

        const pollTimer = window.setInterval(async () => {
          if (popup.closed && !settled) {
            settled = true;
            cleanup();
            // Allow a short delay in case the session cookie or message is finalizing
            await new Promise((r) => setTimeout(r, 250));
            const current = await refreshUser();
            if (current) {
              resolve();
            } else {
              reject(new Error(`Google sign-in session was closed or interrupted before completion. [Ref: ${errRef}]`));
            }
          }
        }, 350);

        window.addEventListener("message", onMessage);
      });
    },
    [refreshUser]
  );

  const resendVerificationEmail = useCallback(async () => {
    throw new Error("Self-registered accounts are verified immediately. Sign in with your email and password or Google SSO.");
  }, []);

  const sendPasswordReset = useCallback(async (email: string) => {
    const res = await fetch("/api/auth/forgot-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ email: email.trim().toLowerCase() }),
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      throw new Error(data.error || "Password recovery email relay is not configured.");
    }
  }, []);

  const updatePassword = useCallback(async (newPassword: string) => {
    const res = await fetch("/api/auth/password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ newPassword }),
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      throw new Error(mapAuthError(data.error || "Could not update password.").message);
    }
  }, []);

  const updateProfile = useCallback(async (input: UpdateProfileInput): Promise<AuthUser> => {
    const res = await fetch("/api/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify(input),
    });
    const data = (await res.json().catch(() => ({}))) as { user?: AuthUser; error?: string };
    if (!res.ok || !data.user) {
      throw new Error(data.error || "Could not update profile.");
    }
    setUser(data.user);
    return data.user;
  }, []);

  const deleteAccount = useCallback(async (confirmation: string) => {
    const res = await fetch("/api/account/delete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ confirmation }),
    });
    const payload = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      throw new Error(payload.error || "Could not delete account.");
    }
    await clearSession();
    setUser(null);
  }, []);

  const signOut = useCallback(async () => {
    await clearSession();
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        authConfigured,
        googleOAuthConfigured,
        authConfigMessage,
        refreshUser,
        signInWithEmail,
        signUpWithEmail,
        signInWithGoogle,
        resendVerificationEmail,
        sendPasswordReset,
        updatePassword,
        updateProfile,
        deleteAccount,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider.");
  }
  return ctx;
}
