import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { clearSession, fetchCurrentUser, getToken, type AuthUser } from "@/lib/api";

export default function DashboardAuth({ children }: { children: React.ReactNode }) {
  const navigate = useNavigate();

  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    if (!getToken()) {
      navigate("/login", { replace: true });
      return;
    }

    fetchCurrentUser().then((loaded) => {
      if (!active) return;
      if (!loaded) {
        navigate("/login", { replace: true });
        setLoading(false);
        return;
      }
      setUser(loaded);
      setLoading(false);
    });

    return () => {
      active = false;
    };
  }, [navigate]);

  function handleLogout() {
    clearSession();
    navigate("/login", { replace: true });
  }

  if (loading) {
    return (
      <div className="dashboard-loading">
        <div className="loading-spinner" />
        <p>Loading your EcoWard dashboard...</p>
      </div>
    );
  }

  if (!user) return null;

  const fullName = user.fullName || "EcoWard Resident";

  return (
    <div className="dashboard-auth">
      <div className="dashboard-userbar">
        <div>
          <span className="dashboard-user-name">Welcome, {fullName}</span>
          <span className="dashboard-user-email">{user.email}</span>
        </div>

        <button className="dashboard-logout" onClick={handleLogout}>
          Logout ↗
        </button>
      </div>

      {children}
    </div>
  );
}
