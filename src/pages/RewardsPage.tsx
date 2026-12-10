import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Award, Cpu, Medal, Trophy } from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { AnimatedNumber, Reveal } from "@/components/ScrollReveal";
import { InteractiveTiltCard, MOTION_EASE } from "@/components/MotionPrimitives";
import {
  DATA_CHANGE_EVENT,
  fetchLeaderboard,
  fetchUserRewards,
  type LeaderboardEntry,
  type RewardTransaction,
} from "@/lib/api";

export default function RewardsPage() {
  const { user: currentUser } = useAuth();
  const [people, setPeople] = useState<LeaderboardEntry[]>([]);
  const [transactions, setTransactions] = useState<RewardTransaction[]>([]);

  useEffect(() => {
    let active = true;
    const load = () => {
      Promise.all([fetchLeaderboard(), fetchUserRewards()]).then(([board, tx]) => {
        if (!active) return;
        setPeople(board);
        setTransactions(tx);
      });
    };
    load();
    window.addEventListener(DATA_CHANGE_EVENT, load);
    return () => {
      active = false;
      window.removeEventListener(DATA_CHANGE_EVENT, load);
    };
  }, [currentUser?.id]);

  const points = currentUser?.points ?? 0;
  const level = Math.floor(points / 100) + 1;
  const progress = points % 100;
  const ringCircumference = 2 * Math.PI * 36;

  return (
    <div className="container">
      <div className="pagehead theme-amber dashboard-header-row">
        <div>
          <span className="eyebrow amber">Make Every Action Count</span>
          <h1>Eco rewards</h1>
          <p className="muted" style={{ margin: 0 }}>
            Earn eco points when an administrator verifies your bin reports (+50 pts) or completes
            your pickup bookings (+100 pts).
          </p>
        </div>

        {currentUser && (
          <motion.div
            initial={{ opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.4, ease: MOTION_EASE }}
            className="rewards-milestone-badge"
          >
            <svg width="84" height="84" viewBox="0 0 84 84" aria-hidden="true">
              <circle
                cx="42"
                cy="42"
                r="36"
                fill="none"
                stroke="rgba(255,255,255,0.1)"
                strokeWidth="6"
              />
              <motion.circle
                cx="42"
                cy="42"
                r="36"
                fill="none"
                stroke="#a3e635"
                strokeWidth="6"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                initial={{ strokeDashoffset: ringCircumference }}
                animate={{
                  strokeDashoffset: ringCircumference * (1 - Math.max(0.06, progress / 100)),
                }}
                transition={{ duration: 0.85, ease: MOTION_EASE }}
                transform="rotate(-90 42 42)"
              />
              <text
                x="42"
                y="46"
                textAnchor="middle"
                fill="#ffffff"
                fontSize="14"
                fontWeight="800"
                fontFamily="JetBrains Mono, monospace"
              >
                L{level}
              </text>
            </svg>
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: 6, color: "#fde68a", fontWeight: 700, fontSize: 13 }}>
                <Award size={15} />
                <span>Level {level} Contributor</span>
              </div>
              <div className="mono-num" style={{ fontSize: 22, fontWeight: 800 }}>
                <AnimatedNumber value={points} suffix=" pts" />
              </div>
              <div className="small">{100 - progress} pts to Level {level + 1}</div>
            </div>
          </motion.div>
        )}
      </div>

      <Reveal>
        <section className="section" style={{ paddingTop: 28, paddingBottom: 0 }}>
          <div className="grid3">
            <InteractiveTiltCard className="card card-interactive">
              <div className="feature-icon">
                <Trophy />
              </div>
              <h3>Earn eco points</h3>
              <p>Submit a verified bin report (+50 pts) or complete a doorstep pickup (+100 pts).</p>
            </InteractiveTiltCard>
            <InteractiveTiltCard className="card card-interactive">
              <div className="feature-icon">
                <Medal />
              </div>
              <h3>Unlock milestones</h3>
              <p>Advance your rank each time your verified contributions cross 100-point steps.</p>
            </InteractiveTiltCard>
            <InteractiveTiltCard className="card card-interactive">
              <div className="feature-icon">
                <Cpu />
              </div>
              <h3>Help your ward</h3>
              <p>Build community participation and keep ward collection points well maintained.</p>
            </InteractiveTiltCard>
          </div>
        </section>
      </Reveal>

      {transactions.length > 0 && (
        <Reveal delayMs={40}>
          <section className="section" style={{ paddingTop: 32, paddingBottom: 0 }}>
            <h2>My verified reward history</h2>
            <div className="card" style={{ overflowX: "auto" }}>
              <table className="table">
                <thead>
                  <tr>
                    <th>Activity</th>
                    <th>Points</th>
                    <th>Date</th>
                  </tr>
                </thead>
                <tbody>
                  {transactions.map((t) => (
                    <tr key={t.id}>
                      <td>
                        <b>{t.reason}</b>
                      </td>
                      <td className="mono-num" style={{ color: "#a3e635", fontWeight: 800 }}>
                        +{t.points} pts
                      </td>
                      <td className="small">
                        {new Date(t.createdAt).toLocaleDateString("en-IN", {
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                        })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </Reveal>
      )}

      <Reveal delayMs={70}>
        <section className="section" style={{ paddingTop: 40 }}>
          <h2>Community leaderboard</h2>
          <div className="card" style={{ overflowX: "auto" }}>
            {people.length === 0 ? (
              <p className="muted" style={{ margin: 0 }}>
                No resident points recorded yet. Verified bin reports (+50 pts) and completed
                pickups (+100 pts) appear on the live community leaderboard.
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
