import { Link, Navigate, useLocation } from "react-router-dom";
import { ShieldAlert } from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { EcosystemLoader } from "@/components/MotionPrimitives";
import { canAccessRoute, sanitizeRedirectPath, type AppRole } from "@/lib/authRules";

export function ProtectedRoute({
  children,
  requireRole = "RESIDENT",
}: {
  children: React.ReactNode;
  requireRole?: AppRole;
}) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="container" style={{ padding: "96px 0" }}>
        <EcosystemLoader label="Verifying authentication session…" />
      </div>
    );
  }

  if (!user) {
    const requested = sanitizeRedirectPath(`${location.pathname}${location.search}`, "/dashboard");
    return <Navigate to={`/login?next=${encodeURIComponent(requested)}`} replace />;
  }

  if (!canAccessRoute(user.role, requireRole)) {
    return (
      <div className="container" style={{ padding: "64px 0 90px" }}>
        <div
          className="card"
          role="alert"
          style={{
            maxWidth: 620,
            margin: "0 auto",
            padding: 36,
            borderColor: "rgba(244, 63, 94, 0.35)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 14 }}>
            <span
              className="feature-icon"
              style={{
                background: "rgba(244, 63, 94, 0.16)",
                borderColor: "rgba(251, 113, 133, 0.35)",
                color: "#fda4af",
              }}
            >
              <ShieldAlert size={20} />
            </span>
            <div>
              <span className="eyebrow" style={{ color: "#fda4af" }}>
                Access Denied · 403
              </span>
              <h1 style={{ fontSize: 24, margin: "4px 0 0" }}>Administrator access required</h1>
            </div>
          </div>

          <p className="muted" style={{ lineHeight: 1.65 }}>
            Your account (<strong>{user.email}</strong>) is signed in with the{" "}
            <strong>Resident</strong> role. Administrator console tools are restricted to
            verified municipal administrators.
          </p>

          <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginTop: 22 }}>
            <Link className="btn" to="/dashboard">
              Return to Resident Dashboard
            </Link>
            <Link className="btn light" to="/profile">
              Manage Profile
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}

export function PublicOnlyRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="container" style={{ padding: "96px 0" }}>
        <EcosystemLoader label="Checking session…" />
      </div>
    );
  }

  if (user) {
    const params = new URLSearchParams(location.search);
    const fallback = user.role === "ADMIN" ? "/admin" : "/dashboard";
    const destination = sanitizeRedirectPath(params.get("next"), fallback);
    return <Navigate to={destination} replace />;
  }

  return <>{children}</>;
}
