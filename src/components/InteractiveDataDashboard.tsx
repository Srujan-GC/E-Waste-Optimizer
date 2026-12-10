import { Fragment, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ArrowUpDown,
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  FilterX,
  MapPin,
  SlidersHorizontal,
  X,
} from "lucide-react";
import type { AuthUser } from "@/lib/api";
import {
  type BinReport,
  type Centre,
  type EwasteBin,
  type PickupBooking,
  type Ward,
  formatFillLabel,
} from "@/lib/data";
import { AnimatedNumber, Reveal } from "@/components/ScrollReveal";
import {
  InteractiveTiltCard,
  MOTION_EASE,
  MagneticButton,
} from "@/components/MotionPrimitives";
import { showToast } from "@/lib/toast";

type WasteStreamKey = "all" | "batteries" | "laptops" | "phones" | "appliances" | "mixed";
type StatusScope = "all" | "attention" | "resolved";
type QueueSort = "fill_desc" | "fill_asc" | "ward_asc";

type InteractiveDataDashboardProps = {
  wards: Ward[];
  bins: EwasteBin[];
  centres: Centre[];
  reports: BinReport[];
  pickups: PickupBooking[];
  user: AuthUser | null;
};

const STREAM_OPTIONS: Array<{ key: WasteStreamKey; label: string; color: string }> = [
  { key: "all", label: "All streams", color: "#10b981" },
  { key: "batteries", label: "Batteries", color: "#f59e0b" },
  { key: "laptops", label: "Laptops & PCs", color: "#38bdf8" },
  { key: "phones", label: "Phones & cables", color: "#34d399" },
  { key: "appliances", label: "Appliances", color: "#818cf8" },
  { key: "mixed", label: "Mixed e-waste", color: "#14b8a6" },
];

function classifyStream(text: string): Exclude<WasteStreamKey, "all"> {
  const lower = text.toLowerCase();
  if (lower.includes("batter") || lower.includes("cell") || lower.includes("power")) {
    return "batteries";
  }
  if (
    lower.includes("laptop") ||
    lower.includes("computer") ||
    lower.includes("pc") ||
    lower.includes("monitor")
  ) {
    return "laptops";
  }
  if (
    lower.includes("phone") ||
    lower.includes("mobile") ||
    lower.includes("cable") ||
    lower.includes("charger")
  ) {
    return "phones";
  }
  if (
    lower.includes("appliance") ||
    lower.includes("tv") ||
    lower.includes("fridge") ||
    lower.includes("microwave")
  ) {
    return "appliances";
  }
  return "mixed";
}

function matchesStream(text: string, stream: WasteStreamKey): boolean {
  if (stream === "all") return true;
  return classifyStream(text) === stream;
}

export default function InteractiveDataDashboard({
  wards,
  bins,
  centres,
  reports,
  pickups,
  user,
}: InteractiveDataDashboardProps) {
  const [corpFilter, setCorpFilter] = useState("All corporations");
  const [wardFilter, setWardFilter] = useState("All wards");
  const [streamFilter, setStreamFilter] = useState<WasteStreamKey>("all");
  const [statusScope, setStatusScope] = useState<StatusScope>("all");
  const [dispatchThreshold, setDispatchThreshold] = useState(80);
  const [queueSearch, setQueueSearch] = useState("");
  const [queueSort, setQueueSort] = useState<QueueSort>("fill_desc");
  const [filtersOpen, setFiltersOpen] = useState(true);
  const [expandedBinId, setExpandedBinId] = useState<number | string | null>(null);

  const corporations = useMemo(
    () => [
      "All corporations",
      ...Array.from(new Set(wards.map((w) => w.corporation).filter(Boolean))),
    ],
    [wards]
  );

  const wardsInCorp = useMemo(() => {
    if (corpFilter === "All corporations") return wards;
    return wards.filter((w) => w.corporation === corpFilter);
  }, [wards, corpFilter]);

  const allowedWardNames = useMemo(() => {
    if (wardFilter !== "All wards") return new Set([wardFilter.toLowerCase()]);
    if (corpFilter !== "All corporations") {
      return new Set(wardsInCorp.map((w) => w.name.toLowerCase()));
    }
    return null;
  }, [corpFilter, wardFilter, wardsInCorp]);

  const filteredBins = useMemo(() => {
    return bins.filter((b) => {
      if (allowedWardNames && !allowedWardNames.has(b.wardName.trim().toLowerCase())) {
        return false;
      }
      if (!matchesStream(b.wasteTypes, streamFilter)) return false;
      if (statusScope === "attention") {
        return (b.fill ?? 0) >= dispatchThreshold || b.status !== "active";
      }
      if (statusScope === "resolved") {
        return (b.fill ?? 0) < dispatchThreshold && b.status === "active";
      }
      return true;
    });
  }, [bins, allowedWardNames, streamFilter, statusScope, dispatchThreshold]);

  const filteredReports = useMemo(() => {
    return reports.filter((r) => {
      if (allowedWardNames && !allowedWardNames.has(r.wardName.trim().toLowerCase())) {
        return false;
      }
      if (!matchesStream(r.wasteType, streamFilter)) return false;
      if (statusScope === "attention") return r.reviewStatus === "pending";
      if (statusScope === "resolved") return r.reviewStatus !== "pending";
      return true;
    });
  }, [reports, allowedWardNames, streamFilter, statusScope]);

  const filteredPickups = useMemo(() => {
    return pickups.filter((p) => {
      if (allowedWardNames && !allowedWardNames.has(p.wardName.trim().toLowerCase())) {
        return false;
      }
      if (!matchesStream(p.wasteCategory, streamFilter)) return false;
      if (statusScope === "attention") return p.status === "pending" || p.status === "scheduled";
      if (statusScope === "resolved") return p.status === "completed";
      return true;
    });
  }, [pickups, allowedWardNames, streamFilter, statusScope]);

  const avgFill = useMemo(() => {
    const measured = filteredBins.filter((b) => b.fill != null);
    if (measured.length === 0) return 0;
    return Math.round(
      measured.reduce((sum, b) => sum + (b.fill ?? 0), 0) / measured.length
    );
  }, [filteredBins]);

  const dispatchReadyBins = useMemo(
    () =>
      filteredBins.filter(
        (b) => (b.fill != null && b.fill >= dispatchThreshold) || b.status === "needs_pickup"
      ),
    [filteredBins, dispatchThreshold]
  );

  const estimatedTrips = useMemo(() => {
    if (dispatchReadyBins.length === 0) return 0;
    return Math.ceil(dispatchReadyBins.length / 4);
  }, [dispatchReadyBins.length]);

  const pickupCompletionRate = useMemo(() => {
    if (filteredPickups.length === 0) return 0;
    const done = filteredPickups.filter((p) => p.status === "completed").length;
    return Math.round((done / filteredPickups.length) * 100);
  }, [filteredPickups]);

  const verifiedReportsCount = useMemo(
    () => filteredReports.filter((r) => r.reviewStatus !== "pending").length,
    [filteredReports]
  );

  const wardChartData = useMemo(() => {
    const names = new Map<
      string,
      { wardName: string; corporation: string; fills: number[]; centres: number }
    >();

    for (const w of wardsInCorp) {
      if (wardFilter !== "All wards" && w.name !== wardFilter) continue;
      names.set(w.name.toLowerCase(), {
        wardName: w.name,
        corporation: w.corporation,
        fills: [],
        centres: w.centres,
      });
    }

    for (const b of filteredBins) {
      const key = b.wardName.trim().toLowerCase();
      const fillVal = b.fill;
      const existing = names.get(key);
      if (existing) {
        if (fillVal != null) existing.fills.push(fillVal);
      } else if (
        corpFilter === "All corporations" &&
        (wardFilter === "All wards" || wardFilter === b.wardName)
      ) {
        names.set(key, {
          wardName: b.wardName,
          corporation: "Bengaluru",
          fills: fillVal != null ? [fillVal] : [],
          centres: 0,
        });
      }
    }

    const rows = Array.from(names.values())
      .map((entry) => ({
        wardName: entry.wardName,
        corporation: entry.corporation,
        avgFill:
          entry.fills.length > 0
            ? Math.round(entry.fills.reduce((a, v) => a + v, 0) / entry.fills.length)
            : 0,
        binCount: entry.fills.length,
        centres: entry.centres,
      }))
      .filter((entry) => entry.binCount > 0 || entry.centres > 0)
      .sort((a, b) => b.avgFill - a.avgFill || b.binCount - a.binCount || b.centres - a.centres);

    return rows.slice(0, 16);
  }, [wardsInCorp, filteredBins, corpFilter, wardFilter]);

  const streamBreakdown = useMemo(() => {
    const counts: Record<Exclude<WasteStreamKey, "all">, number> = {
      batteries: 0,
      laptops: 0,
      phones: 0,
      appliances: 0,
      mixed: 0,
    };

    for (const b of filteredBins) counts[classifyStream(b.wasteTypes)] += 1;
    for (const r of filteredReports) counts[classifyStream(r.wasteType)] += 1;
    for (const p of filteredPickups) counts[classifyStream(p.wasteCategory)] += 1;

    return STREAM_OPTIONS.filter((opt) => opt.key !== "all")
      .map((opt) => ({
        key: opt.key as Exclude<WasteStreamKey, "all">,
        name: opt.label,
        color: opt.color,
        value: counts[opt.key as Exclude<WasteStreamKey, "all">],
      }))
      .filter((item) => item.value > 0);
  }, [filteredBins, filteredReports, filteredPickups]);

  const totalStreamRecords = useMemo(
    () => streamBreakdown.reduce((acc, item) => acc + item.value, 0),
    [streamBreakdown]
  );

  const healthBuckets = useMemo(() => {
    const total = filteredBins.length;
    const nominal = filteredBins.filter((b) => b.fill != null && b.fill < 50).length;
    const filling = filteredBins.filter(
      (b) => b.fill != null && b.fill >= 50 && b.fill < dispatchThreshold
    ).length;
    const critical = filteredBins.filter(
      (b) => (b.fill != null && b.fill >= dispatchThreshold) || b.status === "needs_pickup"
    ).length;
    const pct = (count: number) => (total === 0 ? 0 : Math.round((count / total) * 100));
    return [
      {
        label: "Nominal capacity (<50%)",
        count: nominal,
        percent: pct(nominal),
        color: "#10b981",
      },
      {
        label: `Approaching (50–${dispatchThreshold - 1}%)`,
        count: filling,
        percent: pct(filling),
        color: "#f59e0b",
      },
      {
        label: `Dispatch ready (≥${dispatchThreshold}%)`,
        count: critical,
        percent: pct(critical),
        color: "#f43f5e",
      },
    ];
  }, [filteredBins, dispatchThreshold]);

  const queueRows = useMemo(() => {
    const q = queueSearch.trim().toLowerCase();
    const matched = filteredBins.filter(
      (b) =>
        !q ||
        b.name.toLowerCase().includes(q) ||
        b.wardName.toLowerCase().includes(q) ||
        b.wasteTypes.toLowerCase().includes(q)
    );
    return [...matched].sort((a, b) => {
      if (queueSort === "fill_asc") return (a.fill ?? -1) - (b.fill ?? -1);
      if (queueSort === "ward_asc") return a.wardName.localeCompare(b.wardName);
      return (b.fill ?? -1) - (a.fill ?? -1);
    });
  }, [filteredBins, queueSearch, queueSort]);

  const activeFilterChips = useMemo(() => {
    const chips: Array<{ id: string; label: string; clear: () => void }> = [];
    if (corpFilter !== "All corporations") {
      chips.push({
        id: "corp",
        label: `Corporation: ${corpFilter}`,
        clear: () => {
          setCorpFilter("All corporations");
          setWardFilter("All wards");
        },
      });
    }
    if (wardFilter !== "All wards") {
      chips.push({
        id: "ward",
        label: `Ward: ${wardFilter}`,
        clear: () => setWardFilter("All wards"),
      });
    }
    if (streamFilter !== "all") {
      const opt = STREAM_OPTIONS.find((s) => s.key === streamFilter);
      chips.push({
        id: "stream",
        label: `Stream: ${opt?.label ?? streamFilter}`,
        clear: () => setStreamFilter("all"),
      });
    }
    if (statusScope !== "all") {
      chips.push({
        id: "status",
        label:
          statusScope === "attention" ? "Scope: Needs attention" : "Scope: Resolved / active",
        clear: () => setStatusScope("all"),
      });
    }
    if (dispatchThreshold !== 80) {
      chips.push({
        id: "threshold",
        label: `Threshold: ≥${dispatchThreshold}%`,
        clear: () => setDispatchThreshold(80),
      });
    }
    if (queueSearch.trim()) {
      chips.push({
        id: "search",
        label: `Search: "${queueSearch.trim()}"`,
        clear: () => setQueueSearch(""),
      });
    }
    return chips;
  }, [corpFilter, wardFilter, streamFilter, statusScope, dispatchThreshold, queueSearch]);

  const hasActiveFilter = activeFilterChips.length > 0;

  function resetAllFilters() {
    setCorpFilter("All corporations");
    setWardFilter("All wards");
    setStreamFilter("all");
    setStatusScope("all");
    setDispatchThreshold(80);
    setQueueSearch("");
    setQueueSort("fill_desc");
    showToast("Dashboard filters reset.", "info");
  }

  function handleExportCsv() {
    const headers = [
      "Bin ID",
      "Bin Name",
      "Ward",
      "Address",
      "Fill %",
      "Status",
      "Waste Types",
      "Threshold Match",
    ];
    const rows = queueRows.map((b) => [
      String(b.id),
      `"${b.name.replace(/"/g, '""')}"`,
      `"${b.wardName.replace(/"/g, '""')}"`,
      `"${b.address.replace(/"/g, '""')}"`,
      b.fill != null ? String(b.fill) : "Awaiting measurement",
      b.status,
      `"${b.wasteTypes.replace(/"/g, '""')}"`,
      b.fill != null && b.fill >= dispatchThreshold
        ? "Dispatch Ready"
        : b.fill == null
          ? "Awaiting measurement"
          : "Below Threshold",
    ]);
    const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `ewaste-finder-analytics-${new Date().toISOString().slice(0, 10)}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
    showToast(`Exported ${queueRows.length} filtered bin records to CSV.`, "success");
  }

  const verifiedCentresCount = useMemo(
    () => centres.filter((c) => c.verified).length,
    [centres]
  );

  return (
    <section aria-label="Interactive E-Waste Data Dashboard">
      <Reveal variant="curtain">
        <div className="dash-control-deck">
          <div className="dash-controls-row">
            <button
              type="button"
              className="filter-collapse-trigger"
              aria-expanded={filtersOpen}
              onClick={() => setFiltersOpen((prev) => !prev)}
            >
              <SlidersHorizontal size={15} color="#34d399" />
              <span>Smart telemetry filters</span>
              <span className="mono-num small" style={{ color: "#6ee7b7" }}>
                {hasActiveFilter ? `(${activeFilterChips.length} active)` : "Default"}
              </span>
              {filtersOpen ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
            </button>

            <div className="dash-filter-group">
              <MagneticButton
                type="button"
                className="btn outline"
                style={{ padding: "9px 14px", fontSize: 13 }}
                onClick={handleExportCsv}
                disabled={queueRows.length === 0}
              >
                <Download size={14} />
                <span>Download CSV</span>
              </MagneticButton>
            </div>
          </div>

          <AnimatePresence initial={false}>
            {filtersOpen && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.28, ease: MOTION_EASE }}
                style={{ overflow: "hidden" }}
              >
                <div style={{ display: "grid", gap: 14, paddingTop: 4 }}>
                  <div className="dash-controls-row">
                    <div className="dash-filter-group">
                      <select
                        className="field"
                        aria-label="Filter by corporation"
                        value={corpFilter}
                        onChange={(e) => {
                          setCorpFilter(e.target.value);
                          setWardFilter("All wards");
                        }}
                      >
                        {corporations.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                      <select
                        className="field"
                        aria-label="Filter by ward"
                        value={wardFilter}
                        onChange={(e) => setWardFilter(e.target.value)}
                      >
                        <option value="All wards">All wards ({wardsInCorp.length})</option>
                        {wardsInCorp.map((w) => (
                          <option key={w.id} value={w.name}>
                            {w.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div
                      className="dash-segmented"
                      role="group"
                      aria-label="Operational status scope"
                    >
                      {(
                        [
                          ["all", "All records"],
                          ["attention", "Needs attention"],
                          ["resolved", "Resolved / active"],
                        ] as const
                      ).map(([key, label]) => (
                        <button
                          key={key}
                          type="button"
                          className={`dash-seg-btn ${statusScope === key ? "active" : ""}`}
                          onClick={() => setStatusScope(key)}
                        >
                          {statusScope === key && <Check size={12} />}
                          <span>{label}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="dash-controls-row">
                    <div className="dash-segmented" role="group" aria-label="Waste stream filter">
                      {STREAM_OPTIONS.map((opt) => {
                        const active = streamFilter === opt.key;
                        return (
                          <button
                            key={opt.key}
                            type="button"
                            className={`dash-seg-btn ${active ? "active" : ""}`}
                            onClick={() => setStreamFilter(opt.key)}
                          >
                            {active && <Check size={12} />}
                            <span>{opt.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="dash-threshold-bar">
                    <div>
                      <div style={{ fontSize: 13, fontWeight: 700, color: "#a7f3d0" }}>
                        Dispatch fill threshold:{" "}
                        <span className="mono-num">{dispatchThreshold}%</span>
                      </div>
                      <div className="small">
                        Slide to model collection urgency across mapped bins and ward charts.
                      </div>
                    </div>
                    <input
                      type="range"
                      aria-label="Dispatch fill threshold percentage"
                      min={50}
                      max={95}
                      step={5}
                      value={dispatchThreshold}
                      onChange={(e) => setDispatchThreshold(Number(e.target.value))}
                    />
                    <div
                      style={{
                        fontSize: 13,
                        fontWeight: 700,
                        color: "#6ee7b7",
                        whiteSpace: "nowrap",
                      }}
                    >
                      <span className="mono-num">{dispatchReadyBins.length}</span> qualifying{" "}
                      {dispatchReadyBins.length === 1 ? "bin" : "bins"} ·{" "}
                      <span className="mono-num">{estimatedTrips}</span>{" "}
                      {estimatedTrips === 1 ? "fleet trip" : "fleet trips"}
                    </div>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <AnimatePresence>
            {hasActiveFilter && (
              <motion.div
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.2, ease: MOTION_EASE }}
                className="active-filter-chips"
              >
                {activeFilterChips.map((chip) => (
                  <button
                    key={chip.id}
                    type="button"
                    className="filter-chip-btn"
                    onClick={chip.clear}
                  >
                    <span>{chip.label}</span>
                    <X size={12} />
                  </button>
                ))}
                <button
                  type="button"
                  className="preset-btn"
                  onClick={resetAllFilters}
                  style={{ display: "inline-flex", alignItems: "center", gap: 6 }}
                >
                  <FilterX size={13} />
                  <span>Clear all</span>
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </Reveal>

      <div className="dash-kpi-grid">
        <Reveal variant="scale" delayMs={0}>
          <InteractiveTiltCard className="dash-kpi stat-accent-emerald">
            <div className="stat-top-bar" />
            <div className="dash-kpi-label">
              <span>Mapped bins</span>
            </div>
            <strong className="dash-kpi-value">
              <AnimatedNumber value={filteredBins.length} />
            </strong>
            <div className="dash-kpi-sub">
              {filteredBins.filter((b) => b.status === "maintenance").length} in maintenance
            </div>
          </InteractiveTiltCard>
        </Reveal>

        <Reveal variant="scale" delayMs={55}>
          <InteractiveTiltCard className="dash-kpi stat-accent-teal">
            <div className="stat-top-bar" />
            <div className="dash-kpi-label">
              <span>Average bin fill</span>
            </div>
            <strong className="dash-kpi-value">
              <AnimatedNumber value={avgFill} suffix="%" />
            </strong>
            <div className="progress" style={{ margin: "6px 0", height: 5 }}>
              <span style={{ width: `${avgFill}%` }} />
            </div>
            <div className="dash-kpi-sub">
              {avgFill >= dispatchThreshold
                ? `Above ${dispatchThreshold}% dispatch target`
                : `${dispatchThreshold - avgFill}% below threshold`}
            </div>
          </InteractiveTiltCard>
        </Reveal>

        <Reveal variant="scale" delayMs={110}>
          <InteractiveTiltCard className="dash-kpi stat-accent-rose">
            <div className="stat-top-bar" />
            <div className="dash-kpi-label">
              <span>Dispatch ready</span>
            </div>
            <strong className="dash-kpi-value">
              <AnimatedNumber value={dispatchReadyBins.length} />
            </strong>
            <div className="dash-kpi-sub">Bins at ≥{dispatchThreshold}% fill</div>
          </InteractiveTiltCard>
        </Reveal>

        <Reveal variant="scale" delayMs={165}>
          <InteractiveTiltCard className="dash-kpi stat-accent-sky">
            <div className="stat-top-bar" />
            <div className="dash-kpi-label">
              <span>Pickup completion</span>
            </div>
            <strong className="dash-kpi-value">
              <AnimatedNumber value={pickupCompletionRate} suffix="%" />
            </strong>
            <div className="progress" style={{ margin: "6px 0", height: 5 }}>
              <span
                style={{
                  width: `${pickupCompletionRate}%`,
                  background: "linear-gradient(90deg, #38bdf8, #34d399)",
                }}
              />
            </div>
            <div className="dash-kpi-sub">
              {filteredPickups.filter((p) => p.status === "completed").length} of{" "}
              {filteredPickups.length} pickups
            </div>
          </InteractiveTiltCard>
        </Reveal>

        <Reveal variant="scale" delayMs={220}>
          <InteractiveTiltCard className="dash-kpi stat-accent-amber">
            <div className="stat-top-bar" />
            <div className="dash-kpi-label">
              <span>Verified reports</span>
            </div>
            <strong className="dash-kpi-value">
              <AnimatedNumber value={verifiedReportsCount} />
            </strong>
            <div className="dash-kpi-sub">
              Of {filteredReports.length} submitted ·{" "}
              {user ? `${user.points} pts` : "City total"}
            </div>
          </InteractiveTiltCard>
        </Reveal>
      </div>

      <div className="dash-charts-grid">
        <Reveal variant="left">
          <div className="dash-card" style={{ height: "100%" }}>
            <div className="dash-card-head">
              <div>
                <h2>Ward fill &amp; bin capacity</h2>
                <p className="small" style={{ margin: 0 }}>
                  Click any ward bar to cross-filter the entire dashboard. Reference line tracks the{" "}
                  <span className="mono-num">{dispatchThreshold}%</span> dispatch threshold.
                </p>
              </div>
              <span className="small" style={{ fontWeight: 700, color: "#6ee7b7" }}>
                {wardChartData.length} {wardChartData.length === 1 ? "ward" : "wards"} shown
              </span>
            </div>

            {wardChartData.length === 0 ? (
              <div className="dash-empty-box">
                <strong style={{ fontSize: 16 }}>Operational bin telemetry is at 0</strong>
                <p className="muted" style={{ margin: 0, maxWidth: "48ch", fontSize: 13 }}>
                  {wards.length} official GBA 2025 wards are loaded. Live bin fill percentages stay at
                  0% until residents report bins or admins log active smart bins.
                </p>
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 6 }}>
                  <Link className="btn light" to="/admin">
                    Add bins in Admin
                  </Link>
                  <Link className="btn outline" to="/explore">
                    View GBA wards &amp; recyclers
                  </Link>
                </div>
              </div>
            ) : (
              <div className="dash-chart-box">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart
                    data={wardChartData}
                    margin={{ top: 14, right: 16, left: -12, bottom: 8 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="rgba(154, 189, 169, 0.12)"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="wardName"
                      tick={{ fontSize: 12, fill: "#98aea2" }}
                      axisLine={{ stroke: "rgba(154, 189, 169, 0.22)" }}
                      tickLine={false}
                    />
                    <YAxis
                      yAxisId="left"
                      domain={[0, 100]}
                      tick={{ fontSize: 12, fill: "#98aea2" }}
                      axisLine={false}
                      tickLine={false}
                      unit="%"
                    />
                    <YAxis
                      yAxisId="right"
                      orientation="right"
                      allowDecimals={false}
                      tick={{ fontSize: 12, fill: "#7dd3fc" }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "rgba(8, 17, 13, 0.96)",
                        color: "#f4f7f5",
                        borderRadius: 12,
                        border: "1px solid rgba(52, 211, 153, 0.34)",
                        boxShadow: "0 18px 40px rgba(0, 0, 0, 0.55)",
                        fontSize: 13,
                      }}
                      itemStyle={{ color: "#e6f4ec" }}
                      labelStyle={{ color: "#6ee7b7", fontWeight: 700 }}
                    />
                    <ReferenceLine
                      yAxisId="left"
                      y={dispatchThreshold}
                      stroke="#fb7185"
                      strokeDasharray="5 4"
                      strokeWidth={2}
                      label={{
                        value: `Dispatch ${dispatchThreshold}%`,
                        position: "insideTopRight",
                        fill: "#fda4af",
                        fontSize: 11,
                        fontWeight: 700,
                      }}
                    />
                    <Bar
                      yAxisId="left"
                      dataKey="avgFill"
                      name="Avg fill %"
                      radius={[8, 8, 0, 0]}
                      barSize={32}
                      animationDuration={650}
                      cursor="pointer"
                      onClick={(data) => {
                        const clicked = (data as { wardName?: string } | undefined)?.wardName;
                        if (!clicked) return;
                        setWardFilter((prev) => (prev === clicked ? "All wards" : clicked));
                      }}
                    >
                      {wardChartData.map((entry) => {
                        const isSelected = wardFilter === entry.wardName;
                        const color =
                          entry.avgFill >= dispatchThreshold
                            ? "#f43f5e"
                            : entry.avgFill >= 50
                              ? "#f59e0b"
                              : "#10b981";
                        const opacity = wardFilter === "All wards" || isSelected ? 1 : 0.35;
                        return (
                          <Cell
                            key={entry.wardName}
                            fill={color}
                            fillOpacity={opacity}
                          />
                        );
                      })}
                    </Bar>
                    <Line
                      yAxisId="right"
                      type="monotone"
                      dataKey="binCount"
                      name="Mapped bins"
                      stroke="#38bdf8"
                      strokeWidth={2.5}
                      animationDuration={750}
                      dot={{ r: 4, fill: "#38bdf8", strokeWidth: 2, stroke: "#06100b" }}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </Reveal>

        <Reveal variant="right" delayMs={80}>
          <div className="dash-card" style={{ height: "100%" }}>
            <div className="dash-card-head">
              <div>
                <h3>Waste stream mix</h3>
                <p className="small" style={{ margin: 0 }}>
                  Click any slice or category row to filter across bins, reports, and pickups.
                </p>
              </div>
              <span className="mono-num small" style={{ fontWeight: 700 }}>
                {totalStreamRecords} records
              </span>
            </div>

            {streamBreakdown.length === 0 ? (
              <div className="dash-empty-box">
                <strong style={{ fontSize: 16 }}>No stream logs recorded</strong>
                <p className="muted" style={{ margin: 0, fontSize: 13 }}>
                  Submit a bin report or schedule a pickup to break down battery, laptop, phone, and
                  appliance volumes.
                </p>
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 6 }}>
                  <Link className="btn light" to="/report">
                    Submit report
                  </Link>
                  <Link className="btn outline" to="/pickup">
                    Book pickup
                  </Link>
                </div>
              </div>
            ) : (
              <>
                <div style={{ width: "100%", height: 210 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={streamBreakdown}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={52}
                        outerRadius={82}
                        paddingAngle={3}
                        animationDuration={620}
                        onClick={(entry) => {
                          const clickedKey = (entry as { key?: WasteStreamKey } | undefined)?.key;
                          if (!clickedKey) return;
                          setStreamFilter((prev) => (prev === clickedKey ? "all" : clickedKey));
                        }}
                        style={{ cursor: "pointer" }}
                      >
                        {streamBreakdown.map((item) => (
                          <Cell
                            key={item.key}
                            fill={item.color}
                            fillOpacity={
                              streamFilter === "all" || streamFilter === item.key ? 1 : 0.32
                            }
                          />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "rgba(8, 17, 13, 0.96)",
                          color: "#f4f7f5",
                          borderRadius: 12,
                          border: "1px solid rgba(52, 211, 153, 0.34)",
                          fontSize: 13,
                        }}
                        itemStyle={{ color: "#e6f4ec" }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>

                <div className="dash-stream-list">
                  {streamBreakdown.map((item) => {
                    const pct =
                      totalStreamRecords > 0
                        ? Math.round((item.value / totalStreamRecords) * 100)
                        : 0;
                    const active = streamFilter === item.key;
                    return (
                      <button
                        key={item.key}
                        type="button"
                        className={`dash-stream-row ${active ? "active" : ""}`}
                        onClick={() =>
                          setStreamFilter((prev) => (prev === item.key ? "all" : item.key))
                        }
                      >
                        <span
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 8,
                            fontSize: 13,
                            fontWeight: 600,
                          }}
                        >
                          <span
                            style={{
                              width: 10,
                              height: 10,
                              borderRadius: "50%",
                              background: item.color,
                              display: "inline-block",
                            }}
                          />
                          {item.name}
                        </span>
                        <span
                          className="mono-num"
                          style={{ fontSize: 12.5, fontWeight: 700, color: "#6ee7b7" }}
                        >
                          {item.value} ({pct}%)
                        </span>
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </Reveal>
      </div>

      <div className="dash-funnel-grid">
        <Reveal variant="scale">
          <div className="dash-card" style={{ height: "100%" }}>
            <div className="dash-card-head">
              <div>
                <h3>Bin capacity distribution</h3>
                <p className="small" style={{ margin: 0 }}>
                  Live fill bands reacting to the{" "}
                  <span className="mono-num">{dispatchThreshold}%</span> dispatch threshold.
                </p>
              </div>
            </div>

            <div className="dash-bucket-bar">
              {healthBuckets.map((bucket) => (
                <div className="dash-bucket-item" key={bucket.label}>
                  <div className="dash-bucket-meta">
                    <span style={{ fontWeight: 600 }}>{bucket.label}</span>
                    <span className="mono-num" style={{ fontWeight: 700 }}>
                      {bucket.count} {bucket.count === 1 ? "bin" : "bins"} ({bucket.percent}%)
                    </span>
                  </div>
                  <div className="progress" style={{ margin: 0, height: 11 }}>
                    <span
                      style={{
                        width: `${bucket.percent}%`,
                        background: bucket.color,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </Reveal>

        <Reveal variant="curtain" delayMs={70}>
          <div className="dash-card" style={{ height: "100%" }}>
            <div className="dash-card-head">
              <div>
                <h3>Collection pipeline</h3>
                <p className="small" style={{ margin: 0 }}>
                  End-to-end conversion from field reports to verified centres and pickups.
                </p>
              </div>
            </div>

            <div className="dash-timeline-rail">
              <div className="dash-timeline-step">
                <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
                  <strong>01. Field reports submitted</strong>
                  <span className="mono-num" style={{ fontWeight: 700, color: "#6ee7b7" }}>
                    {filteredReports.length} total
                  </span>
                </div>
                <div className="small" style={{ marginTop: 4 }}>
                  {verifiedReportsCount} verified or resolved ·{" "}
                  {filteredReports.length - verifiedReportsCount} awaiting review
                </div>
              </div>

              <div className="dash-timeline-step">
                <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
                  <strong>02. Doorstep pickups scheduled</strong>
                  <span className="mono-num" style={{ fontWeight: 700, color: "#7dd3fc" }}>
                    {filteredPickups.length} bookings
                  </span>
                </div>
                <div className="small" style={{ marginTop: 4 }}>
                  {filteredPickups.filter((p) => p.status === "scheduled").length} scheduled ·{" "}
                  {filteredPickups.filter((p) => p.status === "completed").length} completed
                </div>
              </div>

              <div className="dash-timeline-step">
                <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
                  <strong>03. Authorised drop-off centres</strong>
                  <span className="mono-num" style={{ fontWeight: 700, color: "#a3e635" }}>
                    {verifiedCentresCount} / {centres.length} verified
                  </span>
                </div>
                <div className="small" style={{ marginTop: 4 }}>
                  Active city drop-off capacity across registered Bengaluru corridors
                </div>
              </div>
            </div>
          </div>
        </Reveal>
      </div>

      <Reveal variant="up" delayMs={60}>
        <div className="dash-card" style={{ marginTop: 20 }}>
          <div className="dash-card-head">
            <div>
              <h2>Priority dispatch queue</h2>
              <p className="small" style={{ margin: 0 }}>
                Click any row to expand live pin details or compare bins against the{" "}
                <span className="mono-num">{dispatchThreshold}%</span> threshold.
              </p>
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <input
                className="field"
                placeholder="Search bin or waste type…"
                value={queueSearch}
                onChange={(e) => setQueueSearch(e.target.value)}
              />
              <select
                className="field"
                aria-label="Sort bin dispatch queue"
                value={queueSort}
                onChange={(e) => setQueueSort(e.target.value as QueueSort)}
              >
                <option value="fill_desc">Highest fill first</option>
                <option value="fill_asc">Lowest fill first</option>
                <option value="ward_asc">Ward A–Z</option>
              </select>
            </div>
          </div>

          {queueRows.length === 0 ? (
            <div className="dash-empty-box" style={{ minHeight: 170 }}>
              <strong>No bins match the active filters</strong>
              <p className="muted" style={{ margin: 0, fontSize: 13 }}>
                Adjust the ward/stream filters above or pin a new bin from the Admin console.
              </p>
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 4 }}>
                {hasActiveFilter && (
                  <button type="button" className="btn light" onClick={resetAllFilters}>
                    Reset filters
                  </button>
                )}
                <Link className="btn outline" to="/admin">
                  Manage bins in Admin
                </Link>
              </div>
            </div>
          ) : (
            <div style={{ overflowX: "auto" }}>
              <table className="table">
                <thead>
                  <tr>
                    <th>
                      <button
                        type="button"
                        className="table-sort-btn"
                        onClick={() => setQueueSort("ward_asc")}
                      >
                        <span>Bin &amp; Ward</span>
                        <ArrowUpDown size={12} />
                      </button>
                    </th>
                    <th>Waste stream</th>
                    <th>
                      <button
                        type="button"
                        className="table-sort-btn"
                        onClick={() =>
                          setQueueSort((prev) =>
                            prev === "fill_desc" ? "fill_asc" : "fill_desc"
                          )
                        }
                      >
                        <span>Fill level</span>
                        <ArrowUpDown size={12} />
                      </button>
                    </th>
                    <th>Threshold state</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {queueRows.map((b) => {
                    const ready = (b.fill != null && b.fill >= dispatchThreshold) || b.status === "needs_pickup";
                    const approaching = !ready && b.fill != null && b.fill >= 50;
                    const unmeasured = b.fill == null && b.status !== "needs_pickup";
                    const barColor = unmeasured
                      ? "#64748b"
                      : ready
                        ? "#f43f5e"
                        : approaching
                          ? "#f59e0b"
                          : "#10b981";
                    const isExpanded = expandedBinId === b.id;
                    return (
                      <Fragment key={b.id}>
                        <tr
                          className={`table-row-expandable ${isExpanded ? "expanded" : ""}`}
                          onClick={() =>
                            setExpandedBinId((prev) => (prev === b.id ? null : b.id))
                          }
                        >
                          <td>
                            <b>{b.name}</b>
                            <div className="small">
                              {b.wardName} · {b.address}
                            </div>
                          </td>
                          <td>{b.wasteTypes}</td>
                          <td style={{ minWidth: 160 }}>
                            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                              <span
                                className="mono-num"
                                style={{ fontWeight: 700, minWidth: 40, fontSize: unmeasured ? 11 : 13 }}
                              >
                                {formatFillLabel(b.fill)}
                              </span>
                              <div className="progress" style={{ flex: 1, margin: 0 }}>
                                <span style={{ width: `${b.fill ?? 0}%`, background: barColor }} />
                              </div>
                            </div>
                          </td>
                          <td>
                            <span
                              className={`tag ${
                                ready ? "red" : approaching ? "yellow" : ""
                              }`}
                            >
                              {ready
                                ? "Dispatch ready"
                                : approaching
                                  ? "Approaching"
                                  : unmeasured
                                    ? "Awaiting check"
                                    : "Nominal"}
                            </span>
                          </td>
                          <td onClick={(e) => e.stopPropagation()}>
                            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                              <Link
                                className="preset-btn"
                                to={`/explore?q=${encodeURIComponent(b.wardName)}`}
                              >
                                Map
                              </Link>
                              <Link className="preset-btn" to={`/report?binId=${b.id}`}>
                                Update
                              </Link>
                            </div>
                          </td>
                        </tr>
                        {isExpanded && (
                          <tr className="table-detail-row">
                            <td colSpan={5}>
                              <motion.div
                                initial={{ opacity: 0, y: -4 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ duration: 0.2, ease: MOTION_EASE }}
                                className="table-detail-content"
                              >
                                <div className="small">
                                  <MapPin
                                    size={13}
                                    style={{ display: "inline", marginRight: 6, color: "#6ee7b7" }}
                                  />
                                  Coordinates:{" "}
                                  <span className="mono-num">
                                    {b.lat != null && b.lng != null
                                      ? `${b.lat.toFixed(4)}, ${b.lng.toFixed(4)}`
                                      : "Awaiting coordinate verification"}
                                  </span>{" "}
                                  · Updated by <strong>{b.updatedBy}</strong> · Status:{" "}
                                  <strong>{b.status.replace("_", " ")}</strong>
                                </div>
                                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                                  <Link
                                    className="btn light"
                                    style={{ padding: "6px 12px", fontSize: 12 }}
                                    to={`/pickup?ward=${encodeURIComponent(b.wardName)}`}
                                  >
                                    Schedule ward pickup →
                                  </Link>
                                </div>
                              </motion.div>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </Reveal>
    </section>
  );
}
