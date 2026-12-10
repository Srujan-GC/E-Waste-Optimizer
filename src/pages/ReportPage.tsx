import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Reveal } from "@/components/ScrollReveal";
import { MagneticButton } from "@/components/MotionPrimitives";
import SmartBinExperience from "@/components/SmartBinExperience";
import { useAuth } from "@/components/AuthContext";
import { DATA_CHANGE_EVENT, fetchBins, fetchWards, submitBinReport } from "@/lib/api";
import { type EwasteBin, type Ward, formatFillLabel } from "@/lib/data";
import { showToast } from "@/lib/toast";

const WASTE_TYPES = [
  "Mixed e-waste",
  "Phones and tablets",
  "Computers and accessories",
  "Batteries",
  "Small appliances",
];

export default function ReportPage() {
  const [searchParams] = useSearchParams();
  const initialBinParam = searchParams.get("binId");
  const { user: authUser } = useAuth();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [bins, setBins] = useState<EwasteBin[]>([]);
  const [wards, setWards] = useState<Ward[]>([]);
  const [selectedBinId, setSelectedBinId] = useState<string>(initialBinParam || "");
  const [wardNameInput, setWardName] = useState<string | null>(null);
  const wardName = wardNameInput ?? authUser?.wardName ?? "";
  const [location, setLocation] = useState("");
  const [fillLevel, setFillLevel] = useState(50);
  const [wasteType, setWasteType] = useState("Mixed e-waste");
  const [notes, setNotes] = useState("");
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);
  const [photoName, setPhotoName] = useState("");
  const [msg, setMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    const load = () => {
      Promise.all([fetchBins(), fetchWards()]).then(([list, wardList]) => {
        if (!active) return;
        setBins(list);
        setWards(wardList);
        if (initialBinParam) {
          const matched = list.find((b) => String(b.id) === initialBinParam);
          if (matched) {
            setSelectedBinId(String(matched.id));
            setWardName(matched.wardName);
            setLocation(matched.name);
            setFillLevel(matched.fill ?? 50);
          }
        }
      });
    };
    load();
    window.addEventListener(DATA_CHANGE_EVENT, load);
    return () => {
      active = false;
      window.removeEventListener(DATA_CHANGE_EVENT, load);
    };
  }, [initialBinParam]);

  useEffect(() => {
    return () => {
      if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl);
    };
  }, [photoPreviewUrl]);

  function handleSelectBin(value: string) {
    setSelectedBinId(value);
    const matched = bins.find((b) => String(b.id) === value);
    if (matched) {
      setWardName(matched.wardName);
      setLocation(matched.name);
      setFillLevel(matched.fill ?? 50);
      showToast(`Selected "${matched.name}" (${formatFillLabel(matched.fill)})`, "info");
    } else {
      setLocation("");
    }
  }

  function handlePhotoChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (photoPreviewUrl) {
      URL.revokeObjectURL(photoPreviewUrl);
    }
    if (file) {
      setPhotoPreviewUrl(URL.createObjectURL(file));
      setPhotoName(file.name);
    } else {
      setPhotoPreviewUrl(null);
      setPhotoName("");
    }
  }

  function clearPhoto() {
    if (photoPreviewUrl) {
      URL.revokeObjectURL(photoPreviewUrl);
    }
    setPhotoPreviewUrl(null);
    setPhotoName("");
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formEl = e.currentTarget;
    setErrorMsg("");
    setMsg("");

    if (!wardName.trim() || !location.trim()) {
      setErrorMsg("Please enter the ward name and bin location.");
      showToast("Please enter the ward name and bin location.", "error");
      return;
    }

    setBusy(true);
    try {
      const f = new FormData(formEl);
      const payload = new FormData();
      if (selectedBinId) {
        payload.append("binId", selectedBinId);
      }
      payload.append("wardName", wardName.trim());
      payload.append("binLocation", location.trim());
      payload.append("reportedFill", String(fillLevel));
      payload.append("wasteType", wasteType);
      payload.append("notes", notes.trim());

      const file = f.get("photo") as File | null;
      if (file && file.size > 0) {
        payload.append("photo", file);
      }

      const resultMsg = await submitBinReport(payload);
      setMsg(resultMsg);
      showToast("Bin fill report submitted successfully!");
      setNotes("");
      clearPhoto();
      formEl.reset();
      setBins(await fetchBins());
    } catch (err) {
      const errText = err instanceof Error ? err.message : "Could not submit report.";
      setErrorMsg(errText);
      showToast(errText, "error");
    } finally {
      setBusy(false);
    }
  }

  const fillGuidance =
    fillLevel >= 80
      ? "Critical — pickup dispatch recommended"
      : fillLevel >= 50
        ? "Filling up — monitor soon"
        : "Low — space available";

  return (
    <div className="container" style={{ paddingBottom: 64 }}>
      <div className="pagehead">
        <span className="eyebrow">Community Reporting</span>
        <h1>Report an e-waste bin</h1>
        <p className="muted" style={{ margin: 0 }}>
          Select a mapped bin or enter a landmark, slide to tell us how full it is, and help keep
          collection routes accurate.
        </p>
      </div>

      <div className="report-layout">
        <Reveal className="report-form-col">
          <form className="form-card" onSubmit={submit}>
            <div className="notice" style={{ marginBottom: 18 }}>
              Please do not upload faces, vehicle plates or other personal information. Never approach
              unsafe or overflowing waste.
            </div>

        <div className="form-group">
          <label htmlFor="report-bin-select">Select bin from map (optional)</label>
          <select
            id="report-bin-select"
            value={selectedBinId}
            onChange={(e) => handleSelectBin(e.target.value)}
          >
            <option value="">
              {bins.length > 0
                ? "Other / enter custom bin location"
                : "No bins mapped yet — enter location below"}
            </option>
            {bins.map((b) => (
              <option key={b.id} value={String(b.id)}>
                {b.name} ({b.wardName} · currently {b.fill}%)
              </option>
            ))}
          </select>
        </div>

        <div className="form-row">
          <div className="form-group">
            <label htmlFor="report-ward">Ward name</label>
            <input
              id="report-ward"
              list="report-ward-list"
              value={wardName}
              onChange={(e) => setWardName(e.target.value)}
              placeholder="Enter or select ward"
              required
            />
            <datalist id="report-ward-list">
              {wards.map((w) => (
                <option key={w.id} value={w.name} />
              ))}
            </datalist>
          </div>
          <div className="form-group">
            <label htmlFor="report-location">Bin location / landmark</label>
            <input
              id="report-location"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              required
              placeholder="Street, landmark or collection point"
            />
          </div>
        </div>

        <div className="form-group">
          <label>Waste category</label>
          <div className="category-chips" role="radiogroup" aria-label="Waste category">
            {WASTE_TYPES.map((type) => (
              <button
                key={type}
                type="button"
                className={`category-chip ${wasteType === type ? "active" : ""}`}
                onClick={() => setWasteType(type)}
              >
                {type}
              </button>
            ))}
          </div>
        </div>

        <div className="form-group">
          <div className="fill-live-banner">
            <div>
              <label htmlFor="report-fill-range" style={{ margin: 0, display: "block" }}>
                How full is the bin?
              </label>
              <span className="small">{fillGuidance}</span>
            </div>
            <span
              className={`tag ${
                fillLevel >= 80 ? "red" : fillLevel >= 50 ? "yellow" : ""
              }`}
            >
              <span className="mono-num" style={{ fontSize: 13 }}>
                {fillLevel}%
              </span>
            </span>
          </div>
          <input
            id="report-fill-range"
            type="range"
            min={0}
            max={100}
            step={5}
            value={fillLevel}
            onChange={(e) => setFillLevel(Number(e.target.value))}
          />
          <div className="progress" style={{ margin: "8px 0" }}>
            <span
              style={{
                width: `${fillLevel}%`,
                background:
                  fillLevel >= 80 ? "#f43f5e" : fillLevel >= 50 ? "#f59e0b" : "#10b981",
              }}
            />
          </div>
          <div className="fill-presets">
            {[
              [0, "Empty (0%)"],
              [25, "Low (25%)"],
              [50, "Half (50%)"],
              [75, "High (75%)"],
              [100, "Full (100%)"],
            ].map(([val, label]) => (
              <button
                key={String(val)}
                type="button"
                className={`preset-btn ${fillLevel === Number(val) ? "active" : ""}`}
                onClick={() => setFillLevel(Number(val))}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="form-group">
          <label htmlFor="report-photo">Upload photo (optional)</label>
          <input
            ref={fileInputRef}
            id="report-photo"
            name="photo"
            type="file"
            accept="image/*"
            onChange={handlePhotoChange}
          />
          {photoPreviewUrl && (
            <div className="photo-preview-box">
              <div className="photo-preview-frame">
                <img src={photoPreviewUrl} alt="Selected bin preview" />
                <span className="photo-scan-bar" aria-hidden="true" />
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 13, fontWeight: 700 }}>{photoName}</div>
                <div className="small" style={{ color: "#6ee7b7" }}>
                  Inspection image verified &amp; ready for upload
                </div>
              </div>
              <button type="button" className="preset-btn" onClick={clearPhoto}>
                Remove
              </button>
            </div>
          )}
        </div>

        <div className="form-group">
          <label htmlFor="report-notes">Additional notes</label>
          <textarea
            id="report-notes"
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Describe the bin condition…"
          />
        </div>

        {errorMsg && (
          <div className="auth-error" role="alert" style={{ marginBottom: 14 }}>
            {errorMsg}
          </div>
        )}

        <MagneticButton type="submit" className="btn" disabled={busy}>
          {busy ? "Submitting…" : "Submit report"}
        </MagneticButton>

        {msg && (
          <div className="auth-success" role="status" style={{ marginTop: 14 }}>
            {msg}{" "}
            <Link to="/explore" style={{ fontWeight: 700, textDecoration: "underline" }}>
              View updated map →
            </Link>
          </div>
        )}
          </form>
        </Reveal>

        <Reveal delayMs={70} className="report-bin-col">
          <SmartBinExperience />
        </Reveal>
      </div>
    </div>
  );
}
