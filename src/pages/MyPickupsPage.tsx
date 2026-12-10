import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CalendarDays, MapPin, PackageCheck } from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { DATA_CHANGE_EVENT, fetchPickups } from "@/lib/api";
import type { PickupBooking } from "@/lib/data";

export default function MyPickupsPage() {
  const { user } = useAuth();
  const [pickups, setPickups] = useState<PickupBooking[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const load = () => {
      fetchPickups().then((rows) => {
        if (!active) return;
        setPickups(rows);
        setLoading(false);
      });
    };
    load();
    window.addEventListener(DATA_CHANGE_EVENT, load);
    return () => {
      active = false;
      window.removeEventListener(DATA_CHANGE_EVENT, load);
    };
  }, []);

  const mine = user
    ? pickups.filter(
        (p) =>
          (p.userId && p.userId === String(user.id)) ||
          (p.userEmail && p.userEmail.toLowerCase() === user.email.toLowerCase())
      )
    : [];

  return (
    <div className="container" style={{ paddingBottom: 72 }}>
      <div className="pagehead theme-sky dashboard-header-row">
        <div>
          <span className="eyebrow sky">Resident Pickups</span>
          <h1>My scheduled e-waste pickups</h1>
          <p className="muted" style={{ margin: 0 }}>
            Track pickup verification, ward routing, and eco point awards (+100 pts on completion).
          </p>
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <Link className="btn" to="/pickup">
            <CalendarDays size={16} />
            <span>Schedule new pickup</span>
          </Link>
          <Link className="btn light" to="/dashboard">
            Back to dashboard
          </Link>
        </div>
      </div>

      <div className="card" style={{ marginTop: 24, overflowX: "auto" }}>
        {loading ? (
          <p className="muted" style={{ margin: 0 }}>
            Loading your pickup history…
          </p>
        ) : mine.length === 0 ? (
          <div style={{ padding: 12 }}>
            <PackageCheck size={28} color="#6ee7b7" />
            <h2 style={{ margin: "10px 0 6px", fontSize: 20 }}>No pickups scheduled yet</h2>
            <p className="muted" style={{ margin: "0 0 16px" }}>
              Select your location on the Bengaluru Google Map to book a doorstep e-waste collection.
            </p>
            <Link className="btn" to="/pickup">
              <MapPin size={16} />
              <span>Book your first pickup</span>
            </Link>
          </div>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Waste Category</th>
                <th>Location &amp; Ward</th>
                <th>Date &amp; Slot</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {mine.map((p) => (
                <tr key={String(p.id)}>
                  <td>
                    <b>{p.wasteCategory}</b>
                    {p.notes && <div className="small">{p.notes}</div>}
                  </td>
                  <td>
                    <div>{p.address}</div>
                    <div className="small">
                      {p.wardName}
                      {p.corporation ? ` · ${p.corporation}` : ""}
                    </div>
                  </td>
                  <td className="mono-num">
                    <div>{p.preferredDate}</div>
                    {p.preferredTimeSlot && <div className="small">{p.preferredTimeSlot}</div>}
                  </td>
                  <td>
                    <span
                      className={`tag ${
                        p.status === "pending"
                          ? "yellow"
                          : p.status === "cancelled"
                            ? "red"
                            : ""
                      }`}
                    >
                      {p.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
