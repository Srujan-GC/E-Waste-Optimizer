import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { DATA_CHANGE_EVENT, fetchWards, getStoredUser, submitPickupRequest } from "@/lib/api";
import type { Ward } from "@/lib/data";
import { showToast } from "@/lib/toast";

const PICKUP_CATEGORIES = [
  "Small electronics",
  "Computer / laptop",
  "TV / monitor",
  "Battery / cables",
  "Mixed household e-waste",
];

export default function PickupPage() {
  const [searchParams] = useSearchParams();
  const storedUser = getStoredUser();
  const initialWard = searchParams.get("ward") || storedUser?.wardName || "";

  const [wards, setWards] = useState<Ward[]>([]);
  const [residentName, setResidentName] = useState(storedUser?.fullName || "");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [wardName, setWardName] = useState(initialWard);
  const [wasteCategory, setWasteCategory] = useState("Small electronics");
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

  return (
    <div className="container">
      <div className="pagehead">
        <span className="eyebrow">DOORSTEP COLLECTION</span>
        <h1>Schedule an e-waste pickup</h1>
        <p className="muted">
          Request collection for eligible household electronics. Track your booking status anytime
          from your dashboard.
        </p>
      </div>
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
        <button className="btn" disabled={busy}>
          {busy ? "Sending…" : "Request pickup"}
        </button>
        {msg && (
          <div className="auth-success" role="status" style={{ marginTop: 14 }}>
            {msg}{" "}
            <Link to="/dashboard" style={{ fontWeight: 700, textDecoration: "underline" }}>
              Track on dashboard →
            </Link>
          </div>
        )}
      </form>
    </div>
  );
}
