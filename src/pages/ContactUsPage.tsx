import { Reveal } from "@/components/ScrollReveal";
import { Mail, Phone, MapPin, Clock, MessageSquare, Send } from "lucide-react";
import { useState } from "react";
import { showToast } from "@/lib/toast";

export default function ContactUsPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name || !email || !message) {
      showToast("Please fill in all required fields.", "error");
      return;
    }
    setSubmitting(true);
    setTimeout(() => {
      setSubmitting(false);
      showToast("Your message has been sent successfully. Our support team will respond within 24 hours.", "success");
      setName("");
      setEmail("");
      setSubject("");
      setMessage("");
    }, 800);
  };

  return (
    <div className="container" style={{ paddingBottom: 64, maxWidth: 960 }}>
      <div className="pagehead">
        <span className="eyebrow">Get in Touch</span>
        <h1>Contact Us</h1>
        <p className="muted" style={{ margin: 0 }}>
          Have questions about e-waste collection, partnership opportunities, or scheduling a bulk pickup in Bengaluru? We are here to help.
        </p>
      </div>

      <div style={{ marginTop: 32, display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 32 }}>
        <Reveal className="card" style={{ padding: 32, display: "grid", gap: 24, alignContent: "start" }}>
          <h2 style={{ margin: 0, fontSize: 20 }}>Support &amp; Enquiries</h2>
          <div style={{ display: "grid", gap: 16 }}>
            <div style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
              <Mail size={20} color="#34d399" style={{ marginTop: 2, flexShrink: 0 }} />
              <div>
                <b style={{ display: "block", fontSize: 14 }}>Email Support</b>
                <span className="muted" style={{ fontSize: 13, userSelect: "all" }}>
                  support@ewasteoptimizer.bengaluru.in
                </span>
              </div>
            </div>

            <div style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
              <Phone size={20} color="#38bdf8" style={{ marginTop: 2, flexShrink: 0 }} />
              <div>
                <b style={{ display: "block", fontSize: 14 }}>Helpline (Bengaluru)</b>
                <span className="muted" style={{ fontSize: 13 }}>
                  +91 (080) 2222-EWAS (3927)
                </span>
              </div>
            </div>

            <div style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
              <MapPin size={20} color="#a3e635" style={{ marginTop: 2, flexShrink: 0 }} />
              <div>
                <b style={{ display: "block", fontSize: 14 }}>Office Address</b>
                <span className="muted" style={{ fontSize: 13, lineHeight: 1.5 }}>
                  E-Waste Optimizer Coordination Cell,<br />
                  Greater Bengaluru Authority (GBA) Campus,<br />
                  JC Road, Bengaluru, Karnataka 560002
                </span>
              </div>
            </div>

            <div style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
              <Clock size={20} color="#fbbf24" style={{ marginTop: 2, flexShrink: 0 }} />
              <div>
                <b style={{ display: "block", fontSize: 14 }}>Working Hours</b>
                <span className="muted" style={{ fontSize: 13 }}>
                  Monday – Saturday: 9:00 AM – 6:00 PM IST
                </span>
              </div>
            </div>
          </div>
        </Reveal>

        <Reveal className="card" style={{ padding: 32 }}>
          <h2 style={{ margin: "0 0 16px 0", fontSize: 20, display: "flex", gap: 8, alignItems: "center" }}>
            <MessageSquare size={20} color="#34d399" />
            Send a Message
          </h2>
          <form onSubmit={handleSubmit} style={{ display: "grid", gap: 16 }}>
            <div style={{ display: "grid", gap: 6 }}>
              <label style={{ fontSize: 13, fontWeight: 500 }}>Your Name *</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Ananya Rao"
                required
                style={{
                  padding: "10px 14px",
                  borderRadius: 8,
                  border: "1px solid var(--border-color, #334155)",
                  background: "var(--input-bg, #1e293b)",
                  color: "inherit",
                  fontSize: 14,
                }}
              />
            </div>

            <div style={{ display: "grid", gap: 6 }}>
              <label style={{ fontSize: 13, fontWeight: 500 }}>Email Address *</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="e.g. ananya@example.com"
                required
                style={{
                  padding: "10px 14px",
                  borderRadius: 8,
                  border: "1px solid var(--border-color, #334155)",
                  background: "var(--input-bg, #1e293b)",
                  color: "inherit",
                  fontSize: 14,
                }}
              />
            </div>

            <div style={{ display: "grid", gap: 6 }}>
              <label style={{ fontSize: 13, fontWeight: 500 }}>Subject</label>
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="e.g. Pickup Inquiry or Partnership"
                style={{
                  padding: "10px 14px",
                  borderRadius: 8,
                  border: "1px solid var(--border-color, #334155)",
                  background: "var(--input-bg, #1e293b)",
                  color: "inherit",
                  fontSize: 14,
                }}
              />
            </div>

            <div style={{ display: "grid", gap: 6 }}>
              <label style={{ fontSize: 13, fontWeight: 500 }}>Message *</label>
              <textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="How can we assist you with your e-waste recycling?"
                rows={4}
                required
                style={{
                  padding: "10px 14px",
                  borderRadius: 8,
                  border: "1px solid var(--border-color, #334155)",
                  background: "var(--input-bg, #1e293b)",
                  color: "inherit",
                  fontSize: 14,
                  resize: "vertical",
                }}
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="btn btn-primary"
              style={{
                display: "flex",
                justifyContent: "center",
                alignItems: "center",
                gap: 8,
                padding: "12px",
                fontWeight: 600,
                cursor: submitting ? "not-allowed" : "pointer",
                opacity: submitting ? 0.7 : 1,
              }}
            >
              <Send size={16} />
              {submitting ? "Sending..." : "Send Message"}
            </button>
          </form>
        </Reveal>
      </div>
    </div>
  );
}
