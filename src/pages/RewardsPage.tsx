import { useEffect, useState } from "react";
import { Trophy, Leaf, Medal } from "lucide-react";
import { fallbackLeaderboard, fetchLeaderboard } from "@/lib/api";

export default function RewardsPage() {
  const [people, setPeople] = useState(fallbackLeaderboard);

  useEffect(() => {
    let active = true;
    fetchLeaderboard().then((data) => {
      if (active && data.length > 0) setPeople(data);
    });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="container">
      <div className="pagehead">
        <span className="eyebrow">MAKE EVERY ACTION COUNT</span>
        <h1>Eco rewards</h1>
        <p className="muted">
          A prototype rewards experience. Points below are illustrative until verified recycling
          events are connected.
        </p>
      </div>
      <div className="grid3">
        <div className="card">
          <div className="feature-icon">
            <Trophy />
          </div>
          <h3>Earn eco points</h3>
          <p>Submit a valid report or complete a verified recycling drop-off.</p>
        </div>
        <div className="card">
          <div className="feature-icon">
            <Medal />
          </div>
          <h3>Unlock badges</h3>
          <p>Celebrate milestones such as first report and responsible recycler.</p>
        </div>
        <div className="card">
          <div className="feature-icon">
            <Leaf />
          </div>
          <h3>Help your ward</h3>
          <p>Build community participation and improve local recycling awareness.</p>
        </div>
      </div>
      <section className="section">
        <h2>Community leaderboard</h2>
        <div className="card">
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
              {people.map((p, i) => (
                <tr key={`${p.resident}-${i}`}>
                  <td>#{i + 1}</td>
                  <td>{p.resident}</td>
                  <td>{p.ward}</td>
                  <td>
                    <b>{p.points}</b>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
