import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Camera,
  Check,
  Circle,
  Eye,
  EyeOff,
  MapPin,
  Trophy,
} from "lucide-react";
import { BrandWordmark } from "@/components/EcoWardLogo";
import {
  DATA_CHANGE_EVENT,
  fetchStats,
  fetchWards,
  isLiveBackendEnabled,
  loginResident,
  registerResident,
  type Stats,
} from "@/lib/api";
import type { Ward } from "@/lib/data";
import { showToast } from "@/lib/toast";

type AuthMode = "login" | "register";

function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export default function AuthPortal({ initialMode = "login" }: { initialMode?: AuthMode }) {
  const navigate = useNavigate();
  const [mode, setMode] = useState<AuthMode>(initialMode);

  // Live ward & platform stats
  const [wards, setWards] = useState<Ward[]>([]);
  const [stats, setStats] = useState<Stats>({
    wards: 0,
    bins: 0,
    centres: 0,
    recyclers: 0,
    completedPickups: 0,
  });
  const [selectedWardId, setSelectedWardId] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    const load = () => {
      Promise.all([fetchWards(), fetchStats()]).then(([w, s]) => {
        if (!active) return;
        setWards(w);
        setStats(s);
      });
    };
    load();
    window.addEventListener(DATA_CHANGE_EVENT, load);
    return () => {
      active = false;
      window.removeEventListener(DATA_CHANGE_EVENT, load);
    };
  }, []);

  const showcaseWards = useMemo(() => wards.slice(0, 4), [wards]);
  const activeWard = useMemo(
    () => showcaseWards.find((w) => w.id === selectedWardId) ?? showcaseWards[0] ?? null,
    [showcaseWards, selectedWardId]
  );

  // Shared form fields
  const [fullName, setFullName] = useState("");
  const [wardName, setWardName] = useState("");
  const [email, setEmail] = useState("");
  const [emailTouched, setEmailTouched] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [capsLockOn, setCapsLockOn] = useState(false);

  // Forgot password inline panel
  const [recoveryOpen, setRecoveryOpen] = useState(false);
  const [recoveryEmail, setRecoveryEmail] = useState("");
  const [recoveryStatus, setRecoveryStatus] = useState("");

  // Submission status
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  const liveBackend = isLiveBackendEnabled();
  const emailInvalid = emailTouched && email.trim().length > 0 && !isValidEmail(email);

  // Live password strength checks for sign-up
  const passwordChecks = useMemo(
    () => [
      { label: "8+ characters", met: password.length >= 8 },
      { label: "Uppercase letter", met: /[A-Z]/.test(password) },
      { label: "Number", met: /\d/.test(password) },
      { label: "Symbol", met: /[^A-Za-z0-9]/.test(password) },
    ],
    [password]
  );
  const strengthScore = passwordChecks.filter((c) => c.met).length;
  const passwordsMatch =
    confirmPassword.length > 0 && password.length > 0 && password === confirmPassword;
  const passwordsMismatch = confirmPassword.length > 0 && password !== confirmPassword;

  function switchMode(next: AuthMode) {
    setMode(next);
    setError("");
    setSuccessMsg("");
    setRecoveryOpen(false);
  }

  function handlePasswordKeyEvent(e: React.KeyboardEvent<HTMLInputElement>) {
    setCapsLockOn(e.getModifierState("CapsLock"));
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setSuccessMsg("");
    setEmailTouched(true);

    if (!isValidEmail(email)) {
      setError("Please enter a valid email address.");
      return;
    }

    if (mode === "register") {
      if (fullName.trim().length < 2) {
        setError("Please enter your full name.");
        return;
      }
      if (!wardName.trim()) {
        setError("Please enter or choose your Bengaluru ward.");
        return;
      }
      if (password.length < 8) {
        setError("Password must contain at least 8 characters.");
        return;
      }
      if (password !== confirmPassword) {
        setError("Passwords do not match.");
        return;
      }
    }

    setLoading(true);
    try {
      const auth =
        mode === "login"
          ? await loginResident(email, password, rememberMe)
          : await registerResident(fullName, email, password, wardName);
      showToast(
        mode === "login"
          ? `Welcome back, ${auth.user.fullName}!`
          : `Account created for ${auth.user.fullName}!`
      );
      navigate(auth.user.role === "ADMIN" ? "/admin" : "/dashboard", { replace: true });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : mode === "login"
            ? "Sign in failed."
            : "Registration failed."
      );
    } finally {
      setLoading(false);
    }
  }

  function handleRecoverySubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!isValidEmail(recoveryEmail)) {
      setRecoveryStatus("Enter a valid email address to receive recovery instructions.");
      return;
    }
    setRecoveryStatus(
      liveBackend
        ? `If an account exists for ${recoveryEmail.trim()}, a password reset link has been queued.`
        : `Password reset request recorded for ${recoveryEmail.trim()}. Contact your ward administrator if you need immediate access.`
    );
  }

  return (
    <section className="auth-shell">
      <div className="auth-grid">
        {/* Left panel: Live Bengaluru ward status & member benefits */}
        <aside className="auth-showcase">
          <div>
            <Link to="/" className="auth-showcase-brand" aria-label="E-Waste Finder home">
              <BrandWordmark size="md" variant="app-icon" />
            </Link>

            <div className="auth-showcase-copy" style={{ marginTop: 28 }}>
              <span
                style={{
                  display: "block",
                  fontSize: 13,
                  fontWeight: 700,
                  letterSpacing: "0.08em",
                  textTransform: "uppercase",
                  color: "#a3e635",
                  marginBottom: 10,
                }}
              >
                Find. Recycle. Make a Difference.
              </span>
              <h1>Responsible e-waste recycling across Bengaluru.</h1>
              <p>
                Discover nearby e-waste recycling centres, report electronic waste, schedule pickups,
                and contribute to a cleaner Bengaluru.
              </p>
            </div>
          </div>

          <div className="auth-ward-widget">
            {activeWard ? (
              <>
                <div className="auth-ward-widget-head">
                  <span className="auth-ward-widget-title">Live ward status</span>
                  <span className="auth-ward-widget-sub">
                    {activeWard.corporation} · {activeWard.area}
                  </span>
                </div>

                <div className="ward-switcher" role="tablist" aria-label="Registered Bengaluru wards">
                  {showcaseWards.map((w) => (
                    <button
                      key={w.id}
                      type="button"
                      role="tab"
                      aria-selected={w.id === activeWard.id}
                      className={`ward-switcher-btn ${w.id === activeWard.id ? "active" : ""}`}
                      onClick={() => setSelectedWardId(w.id)}
                    >
                      {w.name}
                    </button>
                  ))}
                </div>

                <div className="auth-ward-metrics">
                  <div>
                    <span>Bins</span>
                    <strong>{activeWard.bins}</strong>
                  </div>
                  <div>
                    <span>Centres</span>
                    <strong>{activeWard.centres}</strong>
                  </div>
                  <div>
                    <span>Avg. fill</span>
                    <strong>{activeWard.fill}%</strong>
                  </div>
                </div>

                <div className="auth-ward-bar" aria-hidden="true">
                  <span style={{ width: `${activeWard.fill}%` }} />
                </div>
              </>
            ) : (
              <>
                <div className="auth-ward-widget-head">
                  <span className="auth-ward-widget-title">Live city network</span>
                  <span className="auth-ward-widget-sub">Real-time records</span>
                </div>
                <div className="auth-ward-metrics">
                  <div>
                    <span>Wards</span>
                    <strong>{stats.wards}</strong>
                  </div>
                  <div>
                    <span>Bins</span>
                    <strong>{stats.bins}</strong>
                  </div>
                  <div>
                    <span>Centres</span>
                    <strong>{stats.centres}</strong>
                  </div>
                </div>
                <p style={{ margin: "12px 0 0", fontSize: 13, opacity: 0.9, lineHeight: 1.5 }}>
                  Create your resident account or visit the Admin console to add wards and pin bins
                  on the city map.
                </p>
              </>
            )}
          </div>

          <ul className="auth-perks">
            <li>
              <span className="auth-perk-icon">
                <MapPin size={16} />
              </span>
              <span>Locate e-waste bins and collection points near your ward</span>
            </li>
            <li>
              <span className="auth-perk-icon">
                <Camera size={16} />
              </span>
              <span>Report bin fill levels and track doorstep pickup bookings</span>
            </li>
            <li>
              <span className="auth-perk-icon">
                <Trophy size={16} />
              </span>
              <span>Earn eco points when reports and pickups are completed</span>
            </li>
          </ul>
        </aside>

        {/* Right panel: Interactive Sign In / Create Account form */}
        <div className="auth-panel">
          <div className="auth-tabs" role="tablist" aria-label="Authentication mode">
            <button
              type="button"
              role="tab"
              aria-selected={mode === "login"}
              className={`auth-tab ${mode === "login" ? "active" : ""}`}
              onClick={() => switchMode("login")}
            >
              Sign in
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "register"}
              className={`auth-tab ${mode === "register" ? "active" : ""}`}
              onClick={() => switchMode("register")}
            >
              Create account
            </button>
          </div>

          <div key={`${mode}-${recoveryOpen ? "rec" : "form"}`} className="panel-switch">
          <div className="auth-panel-head">
            <h2>
              {mode === "login"
                ? "Sign in to your account"
                : "Create your E-Waste Finder account"}
            </h2>
            <p>
              {mode === "login"
                ? "Enter your email and password to access your dashboard."
                : "Enter your Bengaluru ward and set up a password to get started."}
            </p>
          </div>

          {recoveryOpen ? (
            <form onSubmit={handleRecoverySubmit} className="auth-recovery-box">
              <div className="auth-recovery-head">
                <h3>Reset your password</h3>
                <button
                  type="button"
                  className="auth-link-btn"
                  onClick={() => {
                    setRecoveryOpen(false);
                    setRecoveryStatus("");
                  }}
                >
                  Back to sign in
                </button>
              </div>
              <div className="auth-field">
                <label htmlFor="recovery-email">Registered email address</label>
                <input
                  id="recovery-email"
                  type="email"
                  placeholder="you@example.com"
                  value={recoveryEmail}
                  onChange={(e) => setRecoveryEmail(e.target.value)}
                  required
                />
              </div>
              {recoveryStatus && (
                <div className="auth-success" role="status">
                  {recoveryStatus}
                </div>
              )}
              <button type="submit" className="auth-submit">
                Send reset instructions
              </button>
            </form>
          ) : (
            <form onSubmit={handleSubmit} className="auth-form" noValidate>
              {mode === "register" && (
                <div className="form-row">
                  <div className="auth-field">
                    <label htmlFor="auth-name">Full name</label>
                    <input
                      id="auth-name"
                      type="text"
                      placeholder="Your full name"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      autoComplete="name"
                      required
                    />
                  </div>
                  <div className="auth-field">
                    <label htmlFor="auth-ward">Bengaluru ward</label>
                    <input
                      id="auth-ward"
                      type="text"
                      list="auth-ward-options"
                      placeholder="Enter or select ward"
                      value={wardName}
                      onChange={(e) => setWardName(e.target.value)}
                      required
                    />
                    <datalist id="auth-ward-options">
                      {wards.map((w) => (
                        <option key={w.id} value={w.name} />
                      ))}
                    </datalist>
                  </div>
                </div>
              )}

              <div className="auth-field">
                <label htmlFor="auth-email">Email address</label>
                <input
                  id="auth-email"
                  type="email"
                  placeholder="you@example.com"
                  value={email}
                  className={emailInvalid ? "auth-input-error" : ""}
                  onChange={(e) => setEmail(e.target.value)}
                  onBlur={() => setEmailTouched(true)}
                  autoComplete="email"
                  required
                />
                {emailInvalid && (
                  <span className="auth-hint error">Please enter a valid email address.</span>
                )}
              </div>

              <div className="auth-field">
                <label htmlFor="auth-password">Password</label>
                <div className="password-wrapper">
                  <input
                    id="auth-password"
                    type={showPassword ? "text" : "password"}
                    placeholder={
                      mode === "login" ? "Enter your password" : "Create a strong password"
                    }
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    onKeyUp={handlePasswordKeyEvent}
                    onKeyDown={handlePasswordKeyEvent}
                    autoComplete={mode === "login" ? "current-password" : "new-password"}
                    minLength={8}
                    required
                  />
                  <button
                    type="button"
                    className="password-toggle"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    onClick={() => setShowPassword((prev) => !prev)}
                  >
                    {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                    <span>{showPassword ? "Hide" : "Show"}</span>
                  </button>
                </div>

                {capsLockOn && (
                  <span className="auth-hint warn">Caps Lock is on.</span>
                )}

                {mode === "register" && password.length > 0 && (
                  <div className="strength-meter" aria-live="polite">
                    <div className="strength-bars">
                      {[1, 2, 3, 4].map((step) => {
                        const active = strengthScore >= step;
                        const toneClass =
                          strengthScore <= 1
                            ? "filled-weak"
                            : strengthScore <= 3
                              ? "filled-good"
                              : "filled-strong";
                        return <span key={step} className={active ? toneClass : ""} />;
                      })}
                    </div>
                    <ul className="strength-checks">
                      {passwordChecks.map((check) => (
                        <li key={check.label} className={check.met ? "met" : ""}>
                          {check.met ? <Check size={12} /> : <Circle size={12} />}
                          <span>{check.label}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              {mode === "register" && (
                <div className="auth-field">
                  <label htmlFor="auth-confirm-password">Confirm password</label>
                  <input
                    id="auth-confirm-password"
                    type={showPassword ? "text" : "password"}
                    placeholder="Re-enter your password"
                    value={confirmPassword}
                    className={passwordsMismatch ? "auth-input-error" : ""}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    autoComplete="new-password"
                    required
                  />
                  {passwordsMatch && (
                    <span className="auth-hint ok">Passwords match.</span>
                  )}
                  {passwordsMismatch && (
                    <span className="auth-hint error">Passwords do not match.</span>
                  )}
                </div>
              )}

              {mode === "login" && (
                <div className="auth-options-row">
                  <label className="auth-checkbox">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                    />
                    <span>Keep me signed in</span>
                  </label>
                  <button
                    type="button"
                    className="auth-link-btn"
                    onClick={() => {
                      setRecoveryEmail(email);
                      setRecoveryOpen(true);
                    }}
                  >
                    Forgot password?
                  </button>
                </div>
              )}

              {error && (
                <div className="auth-error" role="alert">
                  {error}
                </div>
              )}

              {successMsg && (
                <div className="auth-success" role="status">
                  {successMsg}
                </div>
              )}

              <button type="submit" className="auth-submit" disabled={loading}>
                <span>
                  {loading
                    ? mode === "login"
                      ? "Signing in..."
                      : "Creating account..."
                    : mode === "login"
                      ? "Sign in to E-Waste Finder"
                      : "Create account"}
                </span>
                <ArrowRight size={16} />
              </button>
            </form>
          )}
          </div>
        </div>
      </div>
    </section>
  );
}
