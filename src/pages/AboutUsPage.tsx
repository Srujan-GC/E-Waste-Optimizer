import { Reveal } from "@/components/ScrollReveal";
import { MapPin, Cpu, Building2, Trees } from "lucide-react";

export default function AboutUsPage() {
  return (
    <div className="container" style={{ paddingBottom: 64, maxWidth: 960 }}>
      <div className="pagehead">
        <span className="eyebrow">Civic Innovation · Bengaluru</span>
        <h1>About E-Waste Optimizer</h1>
        <p className="muted" style={{ margin: 0 }}>
          Optimizing electronic waste collection, authorized recycling routing, and community participation across all Greater Bengaluru Authority (GBA 2025) wards.
        </p>
      </div>

      <Reveal className="card" style={{ marginTop: 32, padding: 36, display: "grid", gap: 28 }}>
        <section style={{ display: "grid", gap: 10 }}>
          <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
            <Trees size={22} color="#34d399" />
            <h2 style={{ margin: 0, fontSize: 20 }}>Our Mission</h2>
          </div>
          <p className="muted" style={{ margin: 0, lineHeight: 1.6 }}>
            E-Waste Optimizer was established to address the growing challenge of electronic waste disposal in Bengaluru. By bridging the gap between conscious residents, Greater Bengaluru Authority (GBA 2025) ward administrations, BBMP Dry Waste Collection Centres (DWCCs), and CPCB-authorized recyclers, we make responsible e-waste recycling effortless, transparent, and rewarding.
          </p>
        </section>

        <section style={{ display: "grid", gap: 10 }}>
          <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
            <Cpu size={22} color="#38bdf8" />
            <h2 style={{ margin: 0, fontSize: 20 }}>Ward-Level Intelligence &amp; Verified Infrastructure</h2>
          </div>
          <p className="muted" style={{ margin: 0, lineHeight: 1.6 }}>
            Our platform features verified GIS datasets covering all 369 notified GBA 2025 wards across Bengaluru&apos;s 5 city corporations (BBMP, BMRDA, and surrounding municipal bodies). Residents can instantly discover nearby smart e-waste bins, check fill levels in real time, locate KSPCB-verified collection points, and view authorized Karnataka recyclers with verified processing capacities.
          </p>
        </section>

        <section style={{ display: "grid", gap: 10 }}>
          <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
            <MapPin size={22} color="#a3e635" />
            <h2 style={{ margin: 0, fontSize: 20 }}>Doorstep Pickups &amp; Community Rewards</h2>
          </div>
          <p className="muted" style={{ margin: 0, lineHeight: 1.6 }}>
            Through precision Google Maps pin-dropping and automated ward detection, residents can schedule doorstep e-waste pickups in seconds. Every verified bin report and completed collection contributes to your eco-points balance, unlocking civic reward milestones and boosting your ward on our community leaderboard.
          </p>
        </section>

        <section style={{ display: "grid", gap: 10 }}>
          <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
            <Building2 size={22} color="#fbbf24" />
            <h2 style={{ margin: 0, fontSize: 20 }}>Built for Bengaluru</h2>
          </div>
          <p className="muted" style={{ margin: 0, lineHeight: 1.6 }}>
            Designed specifically for Bengaluru&apos;s urban ecosystem, E-Waste Optimizer empowers citizens and municipal administrators alike to build a cleaner, greener, and more sustainable technology lifecycle.
          </p>
        </section>
      </Reveal>
    </div>
  );
}
