import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Award, CheckCircle2, Info, RotateCcw } from "lucide-react";
import EcoWardLogo from "@/components/EcoWardLogo";
import { AnimatedNumber } from "@/components/ScrollReveal";
import { MOTION_EASE } from "@/components/MotionPrimitives";
import type { SmartBinItemInfo, SmartBinStatus } from "@/components/SmartBinScene3D";
import { showToast } from "@/lib/toast";

const SmartBinScene3D = lazy(() => import("@/components/SmartBinScene3D"));

type Milestone = {
  target: number;
  title: string;
  description: string;
};

const MILESTONES: Milestone[] = [
  { target: 1, title: "First Drop", description: "Recycled your first electronic item" },
  { target: 5, title: "Eco Starter", description: "Recycled 5 items in this session" },
  { target: 10, title: "Green Champion", description: "Recycled 10 items for Bengaluru" },
];

export default function SmartBinExperience() {
  const [recycledCount, setRecycledCount] = useState(0);
  const [binStatus, setBinStatus] = useState<SmartBinStatus>("READY FOR NEXT ITEM");
  const [selectedItem, setSelectedItem] = useState<SmartBinItemInfo | null>(null);
  const [resetSignal, setResetSignal] = useState(0);
  const [recycleBanner, setRecycleBanner] = useState<{
    id: number;
    itemName: string;
  } | null>(null);
  const [unlockedMilestone, setUnlockedMilestone] = useState<Milestone | null>(null);

  const bannerTimerRef = useRef<number | null>(null);
  const milestoneTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (bannerTimerRef.current) window.clearTimeout(bannerTimerRef.current);
      if (milestoneTimerRef.current) window.clearTimeout(milestoneTimerRef.current);
    };
  }, []);

  const handleRecycleComplete = useCallback((item: SmartBinItemInfo) => {
    setRecycledCount((prev) => {
      const next = prev + 1;
      const reached = MILESTONES.find((m) => m.target === next);
      if (reached) {
        setUnlockedMilestone(reached);
        if (milestoneTimerRef.current) window.clearTimeout(milestoneTimerRef.current);
        milestoneTimerRef.current = window.setTimeout(() => {
          setUnlockedMilestone(null);
        }, 4800);
        showToast(`Achievement Unlocked: ${reached.title}!`);
      }
      return next;
    });

    setRecycleBanner({ id: Date.now(), itemName: item.name });
    if (bannerTimerRef.current) window.clearTimeout(bannerTimerRef.current);
    bannerTimerRef.current = window.setTimeout(() => {
      setRecycleBanner(null);
    }, 3600);

    showToast("Successfully recycled! One more step towards a cleaner Bengaluru.");
  }, []);

  const handleReset = () => {
    if (bannerTimerRef.current) window.clearTimeout(bannerTimerRef.current);
    if (milestoneTimerRef.current) window.clearTimeout(milestoneTimerRef.current);
    setRecycledCount(0);
    setBinStatus("READY FOR NEXT ITEM");
    setSelectedItem(null);
    setRecycleBanner(null);
    setUnlockedMilestone(null);
    setResetSignal((n) => n + 1);
    showToast("Smart bin demonstration reset.", "info");
  };

  const nextMilestone =
    MILESTONES.find((m) => recycledCount < m.target) ?? MILESTONES[MILESTONES.length - 1];
  const progressPct = Math.min(100, Math.round((recycledCount / nextMilestone.target) * 100));

  return (
    <aside className="card smart-bin-panel" aria-label="Interactive 3D Smart E-Waste Recycling Bin">
      <div className="smart-bin-head">
        <div>
          <div className="smart-bin-kicker">
            <span>SMART RECYCLING SYSTEM</span>
            <span aria-hidden="true">·</span>
            <span>INTERACTIVE DEMO</span>
          </div>
          <h2 style={{ margin: "6px 0 4px", fontSize: 21 }}>Smart E-Waste Bin</h2>
          <p className="muted" style={{ margin: 0, fontSize: 13.5 }}>
            Grab an electronic item and drop it into the smart bin.
          </p>
        </div>

        <button
          type="button"
          className="preset-btn"
          onClick={handleReset}
          title="Restore all floating items and reset session counter"
        >
          <RotateCcw size={13} style={{ marginRight: 6 }} />
          <span>Reset Experience</span>
        </button>
      </div>

      {/* Live Digital Readout Strip */}
      <div className="smart-bin-readout">
        <div className="smart-bin-stat">
          <span className="small">RECYCLED ITEMS</span>
          <strong className="mono-num">
            {String(recycledCount).padStart(2, "0")}
          </strong>
        </div>
        <div className="smart-bin-stat">
          <span className="small">SMART BIN STATUS</span>
          <span className="smart-bin-status-text mono-num">{binStatus}</span>
        </div>
        <div className="smart-bin-stat">
          <span className="small">
            {recycledCount >= 10
              ? "ALL MILESTONES UNLOCKED"
              : `NEXT: ${nextMilestone.title.toUpperCase()} (${recycledCount}/${nextMilestone.target})`}
          </span>
          <div className="progress" style={{ margin: "6px 0 0", height: 7 }}>
            <span style={{ width: `${progressPct}%` }} />
          </div>
        </div>
      </div>

      {/* Interactive 3D Viewport */}
      <div className="smart-bin-viewport">
        <Suspense
          fallback={
            <div className="smart-bin-fallback" aria-hidden="true">
              <EcoWardLogo size={108} variant="hero" />
            </div>
          }
        >
          <SmartBinScene3D
            recycledCount={recycledCount}
            resetSignal={resetSignal}
            onSelectItem={setSelectedItem}
            onStatusChange={setBinStatus}
            onRecycleComplete={handleRecycleComplete}
          />
        </Suspense>
      </div>

      {/* Animated Success & Milestone Feedback */}
      <AnimatePresence mode="popLayout">
        {recycleBanner && (
          <motion.div
            key={recycleBanner.id}
            initial={{ opacity: 0, y: 8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={{ duration: 0.25, ease: MOTION_EASE }}
            className="smart-bin-feedback"
            role="status"
          >
            <CheckCircle2 size={18} className="smart-bin-feedback-icon" />
            <div>
              <strong>Successfully recycled! ({recycleBanner.itemName})</strong>
              <div className="small">One more step towards a cleaner Bengaluru.</div>
            </div>
          </motion.div>
        )}

        {unlockedMilestone && (
          <motion.div
            key={`milestone-${unlockedMilestone.target}`}
            initial={{ opacity: 0, y: 8, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.97 }}
            transition={{ duration: 0.28, ease: MOTION_EASE }}
            className="smart-bin-achievement"
            role="status"
          >
            <Award size={18} className="smart-bin-achievement-icon" />
            <div>
              <strong>Achievement Unlocked · {unlockedMilestone.title}</strong>
              <div className="small">{unlockedMilestone.description}</div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Interactive Object Details + Session Milestones */}
      <div className="smart-bin-footer-grid">
        <AnimatePresence mode="wait">
          {selectedItem ? (
            <motion.div
              key={selectedItem.id}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: MOTION_EASE }}
              className="smart-bin-details"
            >
              <div className="smart-bin-detail-head">
                <strong>{selectedItem.name}</strong>
                <span aria-hidden="true">·</span>
                <span>{selectedItem.category}</span>
              </div>
              <div className="smart-bin-detail-row">
                <span>Material: {selectedItem.material}</span>
              </div>
              <p className="smart-bin-detail-eco">{selectedItem.ecoMessage}</p>
            </motion.div>
          ) : (
            <motion.div
              key="empty-hint"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              className="smart-bin-details"
            >
              <div className="smart-bin-detail-head">
                <Info size={14} />
                <span>Interactive Component Inspector</span>
              </div>
              <p className="smart-bin-detail-eco" style={{ marginTop: 4 }}>
                Click or drag any floating electronic item to inspect its materials and drop it over
                the emerald intake lid above.
              </p>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="smart-bin-milestones" aria-label="Session recycling milestones">
          {MILESTONES.map((m) => {
            const done = recycledCount >= m.target;
            return (
              <div key={m.target} className={`smart-bin-milestone-item ${done ? "done" : ""}`}>
                <span className="mono-num">
                  <AnimatedNumber value={Math.min(recycledCount, m.target)} />/{m.target}
                </span>
                <span>{m.title}</span>
              </div>
            );
          })}
        </div>
      </div>
    </aside>
  );
}
