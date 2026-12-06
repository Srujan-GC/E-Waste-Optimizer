import { lazy, Suspense, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Check, PackageCheck, RotateCw, ShieldCheck } from "lucide-react";
import EcoWardLogo from "@/components/EcoWardLogo";
import { Reveal } from "@/components/ScrollReveal";
import { MagneticButton, MOTION_EASE } from "@/components/MotionPrimitives";
import type { PickupCategoryKey } from "@/components/PickupCategoryScene3D";
import { DATA_CHANGE_EVENT, fetchWards, getStoredUser, submitPickupRequest } from "@/lib/api";
import type { Ward } from "@/lib/data";
import { showToast } from "@/lib/toast";

const PickupCategoryScene3D = lazy(() => import("@/components/PickupCategoryScene3D"));

const PICKUP_CATEGORIES: PickupCategoryKey[] = [
  "Small electronics",
  "Computer / laptop",
  "TV / monitor",
  "Battery / cables",
  "Mixed household e-waste",
];

type CategoryGuide = {
  title: string;
  recoveredMaterials: string;
  summary: string;
  checklist: string[];
};

const CATEGORY_GUIDES: Record<PickupCategoryKey, CategoryGuide> = {
  "Small electronics": {
    title: "Phones, Audio & Compact Gadgets",
    recoveredMaterials: "OLED glass · Cobalt cells · Neodymium drivers · Gold pins",
    summary:
      "Ideal for retired smartphones, headphones, routers, handheld players, and charging adapters.",
    checklist: [
      "Sign out of cloud accounts and run a factory reset before pickup",
      "Remove SIM cards and external microSD storage cards",
      "Keep cracked screens inside a small pouch or box for safe transit",
    ],
  },
  "Computer / laptop": {
    title: "Desktops, Laptops & Peripherals",
    recoveredMaterials: "FR-4 logic boards · Copper heatpipes · Silicon dies · Aluminum",
    summary:
      "Motherboards, CPUs, keyboards, mice, and laptops are dismantled for high-purity metal recovery.",
    checklist: [
      "Back up personal files and wipe or remove primary drives",
      "Bundle power bricks and peripherals alongside the main device",
      "Note approximate unit count below for multi-item pickups",
    ],
  },
  "TV / monitor": {
    title: "Display Panels & Monitors",
    recoveredMaterials: "Anodized frames · Copper coils · Optical diffusers · Power caps",
    summary:
      "Screens and power boards are handled upright to isolate phosphor and capacitor assemblies safely.",
    checklist: [
      "Unplug stand cables and keep detached bases together if removed",
      "Flag cracked glass panels in Notes so crews bring padded sleeves",
      "Ensure hallway or lift access is clear for larger display sizes",
    ],
  },
  "Battery / cables": {
    title: "Cells, Power Packs & Wiring",
    recoveredMaterials: "Lithium-ion cells · Braided copper cores · Brushed alloy housings",
    summary:
      "Batteries and loose copper cords receive priority isolation to prevent short-circuit hazards.",
    checklist: [
      "Place non-conductive tape over exposed battery terminals",
      "Separate any swollen or warm packs into a rigid container",
      "Coil USB, HDMI, and AC cords loosely without sharp kinks",
    ],
  },
  "Mixed household e-waste": {
    title: "Assorted Household Electronics",
    recoveredMaterials: "Mixed PCBs · Copper wiring · Polymer shells · Li-ion cells",
    summary:
      "Combining multiple electronics into one doorstep slot cuts collection trips across your ward.",
    checklist: [
      "Pack small cables, remotes, and phones together in one bag or carton",
      "Keep loose batteries separated from metal tools or sharp hardware",
      "List heavy or bulky items in Notes so the van allocates space",
    ],
  },
};

export default function PickupPage() {
  const [searchParams] = useSearchParams();
  const storedUser = getStoredUser();
  const initialWard = searchParams.get("ward") || storedUser?.wardName || "";

  const [wards, setWards] = useState<Ward[]>([]);
  const [residentName, setResidentName] = useState(storedUser?.fullName || "");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [wardName, setWardName] = useState(initialWard);
  const [wasteCategory, setWasteCategory] = useState<PickupCategoryKey>("Small electronics");
  const [preferredDate, setPreferredDate] = useState("");
  const [notes, setNotes] = useState("");
  const [msg, setMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    const load = () => {
      fetchWards().then((list) => {
        if (active) setWards(list);
      });
    };
    load();
    window.addEventListener(DATA_CHANGE_EVENT, load);
    return () => {
      active = false;
      window.removeEventListener(DATA_CHANGE_EVENT, load);
    };
  }, []);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMsg("");
    setMsg("");

    if (!wardName.trim()) {
      setErrorMsg("Please enter your ward name.");
      showToast("Please enter your ward name.", "error");
      return;
    }

    setBusy(true);
    try {
      const resultMsg = await submitPickupRequest({
        residentName: residentName.trim(),
        phone: phone.trim(),
        address: address.trim(),
        wardName: wardName.trim(),
        wasteCategory,
        preferredDate,
        notes: notes.trim(),
      });

      setMsg(resultMsg);
      showToast(`Pickup requested for ${wardName.trim()}!`);
      setPhone("");
      setAddress("");
      setPreferredDate("");
      setNotes("");
    } catch (err) {
      const errText = err instanceof Error ? err.message : "Could not submit pickup booking.";
      setErrorMsg(errText);
      showToast(errText, "error");
    } finally {
      setBusy(false);
    }
  }

  const activeGuide = CATEGORY_GUIDES[wasteCategory];

  return (
    <div className="container" style={{ paddingBottom: 64 }}>
      <div className="pagehead">
        <span className="eyebrow">Doorstep Collection</span>
        <h1>Schedule an e-waste pickup</h1>
        <p className="muted" style={{ margin: 0 }}>
          Request collection for eligible household electronics. Track your booking status anytime
          from your dashboard.
        </p>
      </div>

      <div className="pickup-layout">
        <Reveal className="pickup-form-col">
          <form className="form-card" onSubmit={submit}>
            <div className="form-row">
              <div className="form-group">
                <label htmlFor="pickup-name">Your name</label>
                <input
                  id="pickup-name"
                  value={residentName}
                  onChange={(e) => setResidentName(e.target.value)}
                  placeholder="Full name"
                  required
                />
              </div>
              <div className="form-group">
                <label htmlFor="pickup-phone">Phone number</label>
                <input
                  id="pickup-phone"
                  type="tel"
                  pattern="[0-9+ -]{8,16}"
                  placeholder="+91 98450 00000"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  required
                />
              </div>
            </div>
            <div className="form-group">
              <label htmlFor="pickup-address">Full pickup address</label>
              <textarea
                id="pickup-address"
                rows={2}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="House/flat number, street, landmark"
                required
              />
            </div>
            <div className="form-row">
              <div className="form-group">
                <label htmlFor="pickup-ward">Ward</label>
                <input
                  id="pickup-ward"
                  list="pickup-ward-list"
                  value={wardName}
                  onChange={(e) => setWardName(e.target.value)}
                  placeholder="Enter or select your ward"
                  required
                />
                <datalist id="pickup-ward-list">
                  {wards.map((w) => (
                    <option key={w.id} value={w.name} />
                  ))}
                </datalist>
              </div>
              <div className="form-group">
                <label htmlFor="pickup-date">Preferred date</label>
                <input
                  id="pickup-date"
                  type="date"
                  min={new Date().toISOString().slice(0, 10)}
                  value={preferredDate}
                  onChange={(e) => setPreferredDate(e.target.value)}
                  required
                />
              </div>
            </div>
            <div className="form-group">
              <label>Waste category</label>
              <div className="category-chips" role="radiogroup" aria-label="Pickup waste category">
                {PICKUP_CATEGORIES.map((category) => (
                  <button
                    key={category}
                    type="button"
                    className={`category-chip ${wasteCategory === category ? "active" : ""}`}
                    onClick={() => setWasteCategory(category)}
                  >
                    {category}
                  </button>
                ))}
              </div>
            </div>
            <div className="form-group">
              <label htmlFor="pickup-notes">Notes</label>
              <textarea
                id="pickup-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Item count or building access details…"
              />
            </div>
            {errorMsg && (
              <div className="auth-error" role="alert" style={{ marginBottom: 14 }}>
                {errorMsg}
              </div>
            )}
            <MagneticButton type="submit" className="btn" disabled={busy}>
              {busy ? "Sending…" : "Request pickup"}
            </MagneticButton>
            {msg && (
              <div className="auth-success" role="status" style={{ marginTop: 14 }}>
                {msg}{" "}
                <Link to="/dashboard" style={{ fontWeight: 700, textDecoration: "underline" }}>
                  Track on dashboard →
                </Link>
              </div>
            )}
          </form>
        </Reveal>

        <Reveal delayMs={70} className="pickup-preview-col">
          <aside className="card pickup-preview-panel" aria-label="Selected category 3D preview">
            <div className="pickup-preview-header">
              <div className="pickup-preview-meta">
                <span>Interactive 3D Preview</span>
                <span aria-hidden="true">·</span>
                <span>{wasteCategory}</span>
                <span aria-hidden="true">·</span>
                <span className="mono-num">+100 eco pts</span>
              </div>
              <AnimatePresence mode="wait">
                <motion.div
                  key={wasteCategory}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.22, ease: MOTION_EASE }}
                >
                  <h2 style={{ margin: "6px 0 6px", fontSize: 21 }}>{activeGuide.title}</h2>
                  <p className="muted" style={{ margin: 0, fontSize: 13.5, lineHeight: 1.55 }}>
                    {activeGuide.summary}
                  </p>
                </motion.div>
              </AnimatePresence>
            </div>

            <div className="pickup-3d-frame">
              <Suspense
                fallback={
                  <div className="pickup-3d-fallback" aria-hidden="true">
                    <EcoWardLogo size={96} variant="hero" />
                  </div>
                }
              >
                <PickupCategoryScene3D category={wasteCategory} />
              </Suspense>
            </div>

            <AnimatePresence mode="wait">
              <motion.div
                key={`guide-${wasteCategory}`}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.24, ease: MOTION_EASE }}
                className="pickup-guide-body"
              >
                <div className="pickup-guide-block">
                  <div className="pickup-guide-kicker">
                    <PackageCheck size={14} />
                    <span>Recoverable hardware &amp; materials</span>
                  </div>
                  <div className="pickup-materials-line">{activeGuide.recoveredMaterials}</div>
                </div>

                <div className="pickup-guide-block">
                  <div className="pickup-guide-kicker">
                    <ShieldCheck size={14} />
                    <span>Before the collection crew arrives</span>
                  </div>
                  <ul className="pickup-checklist">
                    {activeGuide.checklist.map((step) => (
                      <li key={step}>
                        <Check size={14} className="pickup-check-icon" aria-hidden="true" />
                        <span>{step}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="pickup-guide-footer">
                  <RotateCw size={13} aria-hidden="true" />
                  <span>
                    Select any waste category chip on the left to morph the 3D hardware preview.
                  </span>
                </div>
              </motion.div>
            </AnimatePresence>
          </aside>
        </Reveal>
      </div>
    </div>
  );
}
