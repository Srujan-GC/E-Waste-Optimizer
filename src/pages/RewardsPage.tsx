import { useEffect, useState } from "react";
import { Leaf, Medal, Trophy } from "lucide-react";
import { Reveal } from "@/components/ScrollReveal";
import {
  AUTH_CHANGE_EVENT,
  DATA_CHANGE_EVENT,
  fetchLeaderboard,
  getStoredUser,
  type LeaderboardEntry,
} from "@/lib/api";

export default function RewardsPage() {
  const [people, setPeople] = useState<LeaderboardEntry[]>([]);
  const [currentUser, setCurrentUser] = useState(() => getStoredUser());

  useEffect(() => {
    let active = true;
    const load = () => {
      setCurrentUser(getStoredUser());
      fetchLeaderboard().then((data) => {
        if (active) setPeople(data);
      });
    };
    load();
    window.addEventListener(AUTH_CHANGE_EVENT, load);
    window.addEventListener(DATA_CHANGE_EVENT, load);
    return () => {
      active = false;
      window.removeEventListener(AUTH_CHANGE_EVENT, load);
      window.removeEventListener(DATA_CHANGE_EVENT, load);
    };
  }, []);

  return (
    <div className="container">
      <div className="pagehead">
        <span className="eyebrow">MAKE EVERY ACTION COUNT</span>
        <h1>Eco rewards</h1>
        <p className="muted">
          Earn eco points when an administrator verifies your bin reports (+50 pts) or completes
          your pickup bookings (+100 pts).
        </p>
      </div>
      <Reveal>
        <div className="grid3">
          <div className="card card-interactive">
            <div className="feature-icon">
              <Trophy />
            </div>
            <h3>Earn eco points</h3>
            <p>Submit a verified bin report (+50 pts) or complete a doorstep pickup (+100 pts).</p>
          </div>
          <div className="card card-interactive">
            <div className="feature-icon">
              <Medal />
            </div>
            <h3>Unlock milestones</h3>
            <p>Advance your rank each time your verified contributions cross 100-point steps.</p>
          </div>
          <div className="card card-interactive">
            <div className="feature-icon">
              <Leaf />
            </div>
            <h3>Help your ward</h3>
            <p>Build community participation and keep ward collection points well maintained.</p>
          </div>
        </div>
      </Reveal>
      <Reveal delayMs={70}>
        <section className="section">
          <h2>Community leaderboard</h2>
          <div className="card" style={{ overflowX: "auto" }}>
            {people.length === 0 ? (
              <p className="muted" style={{ margin: 0 }}>
                No resident points recorded yet. Create an account, report bin levels, or book a
                pickup to appear on the leaderboard.
              </p>
            ) : (
              <table className="table">
                <thead>
                  <tr>
                    <th>Rank</th>
                    <th>Resident</th>
                    <th>Ward</th>
                    <th>Eco points</th>
                  </tr>
                </thead>
                <tbody>
                  {people.map((p, i) => {
                    const isSelf =
                      currentUser &&
                      p.resident.toLowerCase() === currentUser.fullName.toLowerCase();
                    return (
                      <tr
                        key={`${p.resident}-${i}`}
                        className={isSelf ? "leaderboard-row-self" : undefined}
                      >
                        <td className="mono-num">
                          <b>#{i + 1}</b>
                        </td>
                        <td>
                          <b>{p.resident}</b>
                          {isSelf && (
                            <span className="tag" style={{ marginLeft: 8 }}>
                              You
                            </span>
                          )}
                        </td>
                        <td>{p.ward}</td>
                        <td className="mono-num">
                          <b>{p.points}</b>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </section>
      </Reveal>
    </div>
  );
}
