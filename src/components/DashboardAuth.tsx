
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import type { User } from "@supabase/supabase-js";

export default function DashboardAuth({
  children
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();

  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    const {
      data: { subscription }
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;

      if (event === "SIGNED_OUT" || !session) {
        setUser(null);
        router.replace("/login");
        return;
      }

      setUser(session.user);
      setLoading(false);
    });

    supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;

      if (error || !data.session) {
        router.replace("/login");
        setLoading(false);
        return;
      }

      setUser(data.session.user);
      setLoading(false);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [router]);

  async function handleLogout() {
    const { error } = await supabase.auth.signOut();

    if (error) {
      alert(error.message);
      return;
    }

    router.replace("/login");
    router.refresh();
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

  const fullName =
    user.user_metadata?.full_name || "EcoWard Resident";

  return (
    <div className="dashboard-auth">
      <div className="dashboard-userbar">
        <div>
          <span className="dashboard-user-name">
            Welcome, {fullName}
          </span>
          <span className="dashboard-user-email">
            {user.email}
          </span>
        </div>

        <button
          className="dashboard-logout"
          onClick={handleLogout}
        >
          Logout ↗
        </button>
      </div>

      {children}
    </div>
  );
}
