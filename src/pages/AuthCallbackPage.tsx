import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { mapAuthError, sanitizeRedirectPath } from "@/lib/authRules";
import { getSupabaseClient } from "@/lib/supabase";
import { showToast } from "@/lib/toast";

export default function AuthCallbackPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { refreshUser } = useAuth();

  const [status, setStatus] = useState<"loading" | "success" | "error">("loading");
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    let active = true;

    async function completeCallback() {
      const oauthError = searchParams.get("error");
      const oauthErrorDescription = searchParams.get("error_description");
      const code = searchParams.get("code");
      const nextTarget = sanitizeRedirectPath(searchParams.get("next"), "/dashboard");

      if (oauthError) {
        const classified = mapAuthError(`${oauthError} ${oauthErrorDescription || ""}`);
        if (active) {
          setStatus("error");
          setErrorMessage(classified.message);
        }
        return;
      }

      const sb = getSupabaseClient();
      if (!sb) {
        if (active) {
          setStatus("error");
          setErrorMessage(
            "Supabase credentials are not configured in this environment. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY."
          );
        }
        return;
      }

      try {
        // Check if session already exchanged automatically by detectSessionInUrl
        const { data: existingSession } = await sb.auth.getSession();
        if (!existingSession.session) {
          if (!code) {
            throw new Error("Missing authorization code in callback request.");
          }
          const { error: exchangeError } = await sb.auth.exchangeCodeForSession(code);
          if (exchangeError) {
            throw new Error(exchangeError.message);
          }
        }

        const profileUser = await refreshUser();
        if (!profileUser) {
          throw new Error("Authentication succeeded, but session could not be established.");
        }

        if (!active) return;
        setStatus("success");
        showToast(`Signed in as ${profileUser.fullName}`);

        const finalDestination =
          profileUser.role === "ADMIN" && nextTarget === "/dashboard" ? "/admin" : nextTarget;

        navigate(finalDestination, { replace: true });
      } catch (err) {
        if (!active) return;
        const classified = mapAuthError(err);
        setStatus("error");
        setErrorMessage(classified.message);
      }
    }

    completeCallback();
    return () => {
      active = false;
    };
  }, [navigate, refreshUser, searchParams]);

  return (
    <section className="auth-shell">
      <div className="card" style={{ maxWidth: 480, width: "100%", padding: 36, textAlign: "center" }}>
        {status === "loading" && (
          <>
            <Loader2
              size={34}
              className="spin"
              style={{ margin: "0 auto 16px", color: "#34d399" }}
            />
            <h1 style={{ fontSize: 22, margin: "0 0 8px" }}>Completing sign-in…</h1>
            <p className="muted" style={{ margin: 0 }}>
              Verifying your authentication code and syncing your E-Waste Finder profile.
            </p>
          </>
        )}

        {status === "success" && (
          <>
            <CheckCircle2
              size={34}
              style={{ margin: "0 auto 16px", color: "#34d399" }}
            />
            <h1 style={{ fontSize: 22, margin: "0 0 8px" }}>Signed in successfully</h1>
            <p className="muted" style={{ margin: 0 }}>
              Redirecting to your dashboard…
            </p>
          </>
        )}

        {status === "error" && (
          <>
            <AlertCircle
              size={34}
              style={{ margin: "0 auto 16px", color: "#fda4af" }}
            />
            <h1 style={{ fontSize: 22, margin: "0 0 10px" }}>Authentication did not complete</h1>
            <div className="auth-error" role="alert" style={{ marginBottom: 20, textAlign: "left" }}>
              {errorMessage}
            </div>
            <div style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" }}>
              <Link className="btn" to="/login">
                Try signing in again
              </Link>
              <Link className="btn light" to="/">
                Back to home
              </Link>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
