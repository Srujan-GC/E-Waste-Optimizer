import { useState } from "react";
import { submitPickupRequest } from "@/lib/api";

export default function PickupPage() {
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formEl = e.currentTarget;
    setBusy(true);

    const f = new FormData(formEl);
    const resultMsg = await submitPickupRequest({
      residentName: String(f.get("name") || ""),
      phone: String(f.get("phone") || ""),
      address: String(f.get("address") || ""),
      wardName: String(f.get("ward") || ""),
      wasteCategory: String(f.get("category") || ""),
      preferredDate: String(f.get("date") || ""),
      notes: String(f.get("notes") || ""),
    });

    setMsg(resultMsg);
    setBusy(false);
    formEl.reset();
  }

  return (
    <div className="container">
      <div className="pagehead">
        <span className="eyebrow">DOORSTEP COLLECTION</span>
        <h1>Schedule an e-waste pickup</h1>
        <p className="muted">
          Request collection for eligible household electronics. Pickup availability depends on
          local service coverage.
        </p>
      </div>
      <form className="form-card" onSubmit={submit}>
        <div className="form-row">
          <div className="form-group">
            <label>Your name</label>
            <input name="name" required />
          </div>
          <div className="form-group">
            <label>Phone number</label>
            <input name="phone" type="tel" pattern="[0-9+ -]{8,16}" required />
          </div>
        </div>
        <div className="form-group">
          <label>Full pickup address</label>
          <textarea name="address" rows={2} required />
        </div>
        <div className="form-row">
          <div className="form-group">
            <label>Ward</label>
            <input name="ward" required placeholder="e.g. Jayanagar" />
          </div>
          <div className="form-group">
            <label>Waste category</label>
            <select name="category">
              <option>Small electronics</option>
              <option>Computer / laptop</option>
              <option>TV / monitor</option>
              <option>Battery / cables</option>
              <option>Mixed household e-waste</option>
            </select>
          </div>
        </div>
        <div className="form-group">
          <label>Preferred date</label>
          <input
            type="date"
            name="date"
            min={new Date().toISOString().slice(0, 10)}
            required
          />
        </div>
        <div className="form-group">
          <label>Notes</label>
          <textarea name="notes" rows={2} />
        </div>
        <button className="btn" disabled={busy}>
          {busy ? "Sending…" : "Request pickup"}
        </button>
        {msg && (
          <p role="status" className="small">
            {msg}
          </p>
        )}
      </form>
    </div>
  );
}
