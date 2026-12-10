import { createContext, useCallback, useContext, useEffect, useState } from "react";
import {
  clearSession,
  ensureSupabaseProfile,
  fetchCurrentUser,
  loginResident,
  registerResident,
  setMemoryAuthState,
  type AuthResponse,
  type AuthUser,
} from "@/lib/api";
import { mapAuthError, sanitizeRedirectPath } from "@/lib/authRules";
import { getSupabaseClient, isSupabaseConfigured } from "@/lib/supabase";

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
  supabaseConfigured: boolean;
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
  const supabaseConfigured = isSupabaseConfigured();

  const refreshUser = useCallback(async () => {
    const current = await fetchCurrentUser();
    setUser(current);
    return current;
  }, []);

  useEffect(() => {
    let active = true;
    const sb = getSupabaseClient();

    const init = async () => {
      try {
        const current = await fetchCurrentUser();
        if (active) {
          setUser(current);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    init();

    if (!sb) {
      return () => {
        active = false;
      };
    }

    const { data: authSub } = sb.auth.onAuthStateChange(async (event, session) => {
      if (!active) return;

      if (event === "SIGNED_OUT" || !session?.user) {
        setMemoryAuthState(null, null);
        setUser(null);
        setLoading(false);
        return;
      }

      if (
        event === "SIGNED_IN" ||
        event === "TOKEN_REFRESHED" ||
        event === "USER_UPDATED" ||
        event === "PASSWORD_RECOVERY"
      ) {
        try {
          const synced = await ensureSupabaseProfile(session.user);
          if (!active) return;
          setMemoryAuthState(synced, session.access_token);
          setUser(synced);
        } catch {
          // Keep current session state on transient profile fetch failure
        } finally {
          if (active) setLoading(false);
        }
      }
    });

    return () => {
      active = false;
      authSub.subscription.unsubscribe();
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

  const signInWithGoogle = useCallback(async (nextPath = "/dashboard") => {
    const sb = getSupabaseClient();
    if (!sb) {
      throw new Error(
        "Supabase credentials are not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to sign in with Google."
      );
    }
    const safeNext = sanitizeRedirectPath(nextPath, "/dashboard");
    const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(safeNext)}`;

    const { error } = await sb.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo,
        queryParams: {
          prompt: "select_account",
        },
      },
    });

    if (error) {
      throw new Error(mapAuthError(error.message).message);
    }
  }, []);

  const resendVerificationEmail = useCallback(async (email: string) => {
    const sb = getSupabaseClient();
    if (!sb) {
      throw new Error("Supabase is not configured.");
    }
    const { error } = await sb.auth.resend({
      type: "signup",
      email: email.trim().toLowerCase(),
      options: {
        emailRedirectTo: `${window.location.origin}/auth/callback?next=/dashboard`,
      },
    });
    if (error) {
      throw new Error(mapAuthError(error.message).message);
    }
  }, []);

  const sendPasswordReset = useCallback(async (email: string) => {
    const sb = getSupabaseClient();
    if (!sb) {
      throw new Error(
        "Supabase credentials are not configured. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to send reset emails."
      );
    }
    const { error } = await sb.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    if (error) {
      throw new Error(mapAuthError(error.message).message);
    }
  }, []);

  const updatePassword = useCallback(async (newPassword: string) => {
    const sb = getSupabaseClient();
    if (!sb) {
      throw new Error("Supabase is not configured.");
    }
    const { error } = await sb.auth.updateUser({ password: newPassword });
    if (error) {
      throw new Error(mapAuthError(error.message).message);
    }
  }, []);

  const updateProfile = useCallback(
    async (input: UpdateProfileInput): Promise<AuthUser> => {
      const sb = getSupabaseClient();
      if (!sb) {
        throw new Error("Supabase is not configured.");
      }
      const { data: userRes, error: authErr } = await sb.auth.getUser();
      if (authErr || !userRes.user) {
        throw new Error("Please sign in again to update your profile.");
      }

      const trimmedName = input.fullName.trim();
      const trimmedPhone = input.phoneNumber.trim();
      const trimmedWard = input.wardName.trim() || "Bengaluru";

      const { error: profileErr } = await sb
        .from("profiles")
        .update({
          full_name: trimmedName,
          phone_number: trimmedPhone,
          ward_name: trimmedWard,
          corporation: input.corporation ?? null,
          ward_number: input.wardNumber ?? null,
        })
        .eq("id", userRes.user.id);

      if (profileErr) {
        throw new Error(profileErr.message || "Could not update profile.");
      }

      await sb.auth.updateUser({
        data: {
          full_name: trimmedName,
          phone_number: trimmedPhone,
          ward_name: trimmedWard,
          corporation: input.corporation ?? null,
        },
      });

      const refreshed = await fetchCurrentUser();
      if (!refreshed) {
        throw new Error("Profile updated, but failed to refresh session.");
      }
      setUser(refreshed);
      return refreshed;
    },
    []
  );

  const deleteAccount = useCallback(async (confirmation: string) => {
    const sb = getSupabaseClient();
    let accessToken = "";
    if (sb) {
      const { data } = await sb.auth.getSession();
      accessToken = data.session?.access_token || "";
    }

    const res = await fetch("/api/account/delete", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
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
        supabaseConfigured,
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
