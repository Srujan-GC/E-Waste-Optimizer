import { Reveal } from "@/components/ScrollReveal";
import { FileText, CheckCircle2, ShieldAlert, Award, UserCheck } from "lucide-react";

export default function TermsConditionsPage() {
  return (
    <div className="container" style={{ paddingBottom: 64, maxWidth: 960 }}>
      <div className="pagehead">
        <span className="eyebrow">Legal &amp; Usage Terms</span>
        <h1>Terms and Conditions</h1>
        <p className="muted" style={{ margin: 0 }}>
          Last updated: December 2026 · E-Waste Optimizer Platform
        </p>
      </div>

      <Reveal className="card" style={{ marginTop: 32, padding: 36, display: "grid", gap: 28 }}>
        <section style={{ display: "grid", gap: 10 }}>
          <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
            <FileText size={22} color="#34d399" />
            <h2 style={{ margin: 0, fontSize: 20 }}>1. Agreement to Terms</h2>
          </div>
          <p className="muted" style={{ margin: 0, lineHeight: 1.6 }}>
            By accessing or using E-Waste Optimizer, you agree to be bound by these Terms and Conditions. If you do not agree to all terms, please refrain from using our platform, scheduling pickups, or accessing ward recycling directories.
          </p>
        </section>

        <section style={{ display: "grid", gap: 10 }}>
          <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
            <UserCheck size={22} color="#38bdf8" />
            <h2 style={{ margin: 0, fontSize: 20 }}>2. User Registration &amp; Account Responsibilities</h2>
          </div>
          <p className="muted" style={{ margin: 0, lineHeight: 1.6 }}>
            Users may register via Google OAuth 2.0 or secure email credentials. You are responsible for maintaining the confidentiality of your login credentials and session cookies. All self-registered accounts are automatically assigned <strong>RESIDENT</strong> privileges. Administrative privileges are strictly restricted to authorized server-side personnel and cannot be selected by users.
          </p>
        </section>

        <section style={{ display: "grid", gap: 10 }}>
          <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
            <CheckCircle2 size={22} color="#a3e635" />
            <h2 style={{ margin: 0, fontSize: 20 }}>3. Rules for Booking E-Waste Pickups</h2>
          </div>
          <p className="muted" style={{ margin: 0, lineHeight: 1.6 }}>
            When scheduling doorstep pickups through our platform, you agree that:
          </p>
          <ul style={{ margin: 0, paddingLeft: 20, color: "#a7c0b3", display: "grid", gap: 8, lineHeight: 1.5 }}>
            <li>The items submitted belong to you or you have lawful authority to dispose of them.</li>
            <li>Pickup addresses and GPS coordinates provided are accurate to facilitate collection crew dispatch.</li>
            <li>Hazardous or prohibited industrial waste not classified as consumer electronic e-waste will not be submitted.</li>
          </ul>
        </section>

        <section style={{ display: "grid", gap: 10 }}>
          <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
            <Award size={22} color="#fbbf24" />
            <h2 style={{ margin: 0, fontSize: 20 }}>4. Rewards &amp; Leaderboard Participation</h2>
          </div>
          <p className="muted" style={{ margin: 0, lineHeight: 1.6 }}>
            Eco-points are earned by completing verified bin reports and successful e-waste pickups. Points are redeemable for civic reward milestones as displayed in the catalog. Eco-points carry no cash value and cannot be transferred between accounts.
          </p>
        </section>

        <section style={{ display: "grid", gap: 10 }}>
          <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
            <ShieldAlert size={22} color="#f43f5e" />
            <h2 style={{ margin: 0, fontSize: 20 }}>5. Appropriate Use &amp; Platform Limitations</h2>
          </div>
          <p className="muted" style={{ margin: 0, lineHeight: 1.6 }}>
            Users agree not to misuse the platform, attempt unauthorized access to administrative APIs, submit fraudulent bin fill reports, or scrape geospatial ward data. E-Waste Optimizer is provided on an &quot;as-is&quot; basis to assist civic recycling coordination across Bengaluru without warranty of uninterrupted availability.
          </p>
        </section>
      </Reveal>
    </div>
  );
}
