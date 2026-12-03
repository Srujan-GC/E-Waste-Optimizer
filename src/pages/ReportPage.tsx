import { useState } from "react";
import { submitBinReport } from "@/lib/api";

export default function ReportPage() {
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formEl = e.currentTarget;
    setBusy(true);
    setMsg("");

    const f = new FormData(formEl);
    const payload = new FormData();
    payload.append("wardName", String(f.get("ward") || ""));
    payload.append("binLocation", String(f.get("location") || ""));
    payload.append("reportedFill", String(f.get("fill") || "50"));
    payload.append("wasteType", String(f.get("type") || ""));
    payload.append("notes", String(f.get("notes") || ""));

    const file = f.get("photo") as File | null;
    if (file && file.size > 0) {
      payload.append("photo", file);
    }

    const resultMsg = await submitBinReport(payload);
    setMsg(resultMsg);
    setBusy(false);
    formEl.reset();
  }

  return (
    <div className="container">
      <div className="pagehead">
        <span className="eyebrow">COMMUNITY REPORTING</span>
        <h1>Report an e-waste bin</h1>
        <p className="muted">
          Share a bin condition update. Photo-based AI assessment is a future integration; this form
          currently records your manual estimate.
        </p>
      </div>
      <form className="form-card" onSubmit={submit}>
        <div className="notice" style={{ marginBottom: 18 }}>
          Please do not upload faces, vehicle plates or other personal information. Never approach
          unsafe or overflowing waste.
        </div>
        <div className="form-row">
          <div className="form-group">
            <label>Ward name</label>
            <select name="ward" required>
              {[
                "Shivajinagar",
                "Vasanth Nagar",
                "Jayanagar",
                "Basavanagudi",
                "Koramangala",
                "BTM Layout",
                "Indiranagar",
                "Marathahalli",
                "Whitefield",
                "Malleshwaram",
                "Rajajinagar",
                "Yelahanka",
              ].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </div>
          <div className="form-group">
            <label>Waste category</label>
            <select name="type">
              <option>Mixed e-waste</option>
              <option>Phones and tablets</option>
              <option>Computers and accessories</option>
              <option>Batteries</option>
              <option>Small appliances</option>
            </select>
          </div>
        </div>
        <div className="form-group">
          <label>Bin location / landmark</label>
          <input name="location" required placeholder="Street, landmark or collection point" />
        </div>
        <div className="form-group">
          <label>Estimated fill level</label>
          <select name="fill">
            <option value="25">Low – 25%</option>
            <option value="50">Medium – 50%</option>
            <option value="75">High – 75%</option>
            <option value="100">Full – 100%</option>
          </select>
        </div>
        <div className="form-group">
          <label>Upload photo (optional)</label>
          <input name="photo" type="file" accept="image/*" />
        </div>
        <div className="form-group">
          <label>Additional notes</label>
          <textarea name="notes" rows={3} placeholder="Describe the bin condition…" />
        </div>
        <button className="btn" disabled={busy}>
          {busy ? "Submitting…" : "Submit report"}
        </button>
        {msg && (
          <p className="small" role="status">
            {msg}
          </p>
        )}
      </form>
    </div>
  );
}
