import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CalendarDays, Camera, MapPin, Trophy } from "lucide-react";
import { fetchCurrentUser, type AuthUser } from "@/lib/api";

export default function DashboardPage() {
  const [user, setUser] = useState<AuthUser | null>(null);

  useEffect(() => {
    let active = true;
    fetchCurrentUser().then((u) => {
      if (active) setUser(u);
    });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="container">
      <div className="pagehead">
        <span className="eyebrow">RESIDENT OVERVIEW</span>
        <h1>Your eco dashboard</h1>
        <p className="muted">
          {user
            ? `Signed in as ${user.fullName} (${user.email}).`
            : "Demo dashboard preview. Connect Spring Boot Auth and user-linked records to make this personal."}
        </p>
      </div>
      <div className="stats">
        <div className="stat">
          <span className="small">Eco points</span>
          <strong>{user?.points ?? 150}</strong>
          <span className="small">
            {user ? "Synced from backend" : "Illustrative demo value"}
          </span>
        </div>
        <div className="stat">
          <span className="small">Reports submitted</span>
          <strong>{user?.reportsCount ?? 3}</strong>
          <span className="small">Sample activity</span>
        </div>
        <div className="stat">
          <span className="small">Pickups booked</span>
          <strong>{user?.pickupsCount ?? 1}</strong>
          <span className="small">Sample activity</span>
        </div>
        <div className="stat">
          <span className="small">Badges earned</span>
          <strong>2</strong>
          <span className="small">Sample activity</span>
        </div>
      </div>
      <section className="section">
        <h2>Quick actions</h2>
        <div className="grid3">
          {(
            [
              [MapPin, "Find a recycler", "/explore"],
              [Camera, "Report a bin", "/report"],
              [CalendarDays, "Book a pickup", "/pickup"],
              [Trophy, "View rewards", "/rewards"],
            ] as const
          ).map(([Icon, title, url]) => (
            <Link to={url} className="card" key={title}>
              <div className="feature-icon">
                <Icon />
              </div>
              <h3>{title}</h3>
              <span className="small">Open feature →</span>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
