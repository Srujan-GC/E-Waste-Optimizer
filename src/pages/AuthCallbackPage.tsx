import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { mapAuthError, sanitizeRedirectPath } from "@/lib/authRules";
import { showToast } from "@/lib/toast";

export default function AuthCallbackPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { refreshUser, authConfigMessage } = useAuth();

  const [status, setStatus] = useState<"loading" | "success" | "error">("loading");
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    let active = true;

    async function completeCallback() {
      const oauthError = searchParams.get("error");
      const oauthErrorDescription = searchParams.get("error_description");
      const nextTarget = sanitizeRedirectPath(searchParams.get("next"), "/dashboard");

      if (oauthError) {
        const classified = mapAuthError(`${oauthError} ${oauthErrorDescription || ""}`);
        if (active) {
          setStatus("error");
          setErrorMessage(classified.message);
        }
        return;
      }

      try {
        const profileUser = await refreshUser();
        if (!profileUser) {
          throw new Error(
            authConfigMessage ||
              "No active PostgreSQL session found. Please sign in again via Google SSO or email."
          );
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
  }, [authConfigMessage, navigate, refreshUser, searchParams]);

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
              Verifying your session cookie and syncing your E-Waste Optimizer profile.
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
