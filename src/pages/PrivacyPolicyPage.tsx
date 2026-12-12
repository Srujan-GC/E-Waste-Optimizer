import { Reveal } from "@/components/ScrollReveal";
import { ShieldCheck, Lock, Database, Trash2, Globe, Cpu } from "lucide-react";

export default function PrivacyPolicyPage() {
  return (
    <div className="container" style={{ paddingBottom: 64, maxWidth: 960 }}>
      <div className="pagehead">
        <span className="eyebrow">Legal &amp; Data Protection</span>
        <h1>Privacy Policy</h1>
        <p className="muted" style={{ margin: 0 }}>
          Last updated: December 2026 · Greater Bengaluru Authority (GBA 2025) E-Waste Initiative
        </p>
      </div>

      <Reveal className="card" style={{ marginTop: 32, padding: 36, display: "grid", gap: 28 }}>
        <section style={{ display: "grid", gap: 10 }}>
          <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
            <ShieldCheck size={22} color="#34d399" />
            <h2 style={{ margin: 0, fontSize: 20 }}>1. Introduction &amp; Scope</h2>
          </div>
          <p className="muted" style={{ margin: 0, lineHeight: 1.6 }}>
            Welcome to E-Waste Optimizer, an open civic optimization platform designed to streamline electronic waste recycling, collection point discovery, and doorstep pickup scheduling across Bengaluru wards. We respect your privacy and are committed to protecting your personal data in accordance with applicable data privacy standards and Greater Bengaluru Authority (GBA 2025) guidelines. This policy explains what information we collect, how it is used, and your rights.
          </p>
        </section>

        <section style={{ display: "grid", gap: 10 }}>
          <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
            <Cpu size={22} color="#38bdf8" />
            <h2 style={{ margin: 0, fontSize: 20 }}>2. Information We Collect</h2>
          </div>
          <p className="muted" style={{ margin: 0, lineHeight: 1.6 }}>
            When you interact with E-Waste Optimizer, we collect only the necessary operational data required to provide our recycling directory and pickup scheduling services:
          </p>
          <ul style={{ margin: 0, paddingLeft: 20, color: "#a7c0b3", display: "grid", gap: 8, lineHeight: 1.5 }}>
            <li>
              <strong>Google Sign-In &amp; Authentication:</strong> When you sign in using Google OAuth 2.0 or create an account with email and password, we collect your verified email address, full name, profile picture (avatar URL), and cryptographic session tokens.
            </li>
            <li>
              <strong>Pickup Addresses &amp; Location Coordinates:</strong> When scheduling a doorstep e-waste collection, we collect your provided street address, contact phone number, and latitude/longitude GPS coordinates (pinned or device-detected) to route collection vehicles accurately within your GBA ward.
            </li>
            <li>
              <strong>Civic Reports &amp; Eco Points:</strong> Bin fill reports, uploaded photo data URLs (if submitted), and earned eco-point transaction history tied to your account.
            </li>
          </ul>
        </section>

        <section style={{ display: "grid", gap: 10 }}>
          <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
            <Database size={22} color="#a3e635" />
            <h2 style={{ margin: 0, fontSize: 20 }}>3. How Data is Used, Stored &amp; Protected</h2>
          </div>
          <p className="muted" style={{ margin: 0, lineHeight: 1.6 }}>
            Your personal information and booking records are securely stored in a standalone PostgreSQL database connected via TLS with encrypted session cookies (`HttpOnly`, `Secure`, `SameSite=None` in production). Google account data and profile details are never sold, rented, or used for unrelated advertising. We use your data exclusively to:
          </p>
          <ul style={{ margin: 0, paddingLeft: 20, color: "#a7c0b3", display: "grid", gap: 8, lineHeight: 1.5 }}>
            <li>Authenticate your secure session and maintain your resident or admin role permissions.</li>
            <li>Coordinate doorstep e-waste collection schedules with authorized recycling operators and GBA ward collection crews.</li>
            <li>Calculate earned eco-points and display community leaderboard rankings.</li>
          </ul>
        </section>

        <section style={{ display: "grid", gap: 10 }}>
          <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
            <Globe size={22} color="#f43f5e" />
            <h2 style={{ margin: 0, fontSize: 20 }}>4. Third-Party Services</h2>
          </div>
          <p className="muted" style={{ margin: 0, lineHeight: 1.6 }}>
            Our platform integrates select third-party services necessary for core functionality:
          </p>
          <ul style={{ margin: 0, paddingLeft: 20, color: "#a7c0b3", display: "grid", gap: 8, lineHeight: 1.5 }}>
            <li>
              <strong>Google OAuth 2.0:</strong> Used for secure authentication without storing passwords on our servers.
            </li>
            <li>
              <strong>Google Maps Platform:</strong> Used to render interactive ward boundary maps, geocode addresses, and power pin-drop collection requests. Use of Google Maps is subject to the Google Maps Platform Terms of Service.
            </li>
          </ul>
        </section>

        <section style={{ display: "grid", gap: 10 }}>
          <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
            <Trash2 size={22} color="#fbbf24" />
            <h2 style={{ margin: 0, fontSize: 20 }}>5. Account Deletion &amp; Data Removal</h2>
          </div>
          <p className="muted" style={{ margin: 0, lineHeight: 1.6 }}>
            You maintain full control over your account. You can request complete account deletion and data removal at any time by visiting your <a href="/profile" style={{ color: "#34d399", textDecoration: "underline" }}>Profile settings page</a> and entering the confirmation phrase <code>DELETE MY ACCOUNT</code>. This permanently removes your user profile, linked OAuth accounts, session records, and personal pickup history from our database.
          </p>
        </section>

        <section style={{ display: "grid", gap: 10 }}>
          <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
            <Lock size={22} color="#38bdf8" />
            <h2 style={{ margin: 0, fontSize: 20 }}>6. Contact &amp; Questions</h2>
          </div>
          <p className="muted" style={{ margin: 0, lineHeight: 1.6 }}>
            If you have questions regarding this Privacy Policy or data handling practices, please contact us at <a href="mailto:support@ewasteoptimizer.bengaluru.in" style={{ color: "#34d399", textDecoration: "underline" }}>support@ewasteoptimizer.bengaluru.in</a> or visit our <a href="/contact" style={{ color: "#34d399", textDecoration: "underline" }}>Contact Us page</a>.
          </p>
        </section>
      </Reveal>
    </div>
  );
}
