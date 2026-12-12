import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  ArrowRight,
  Camera,
  Check,
  Circle,
  Eye,
  EyeOff,
  Loader2,
  MailCheck,
  MapPin,
  RefreshCw,
  Trophy,
} from "lucide-react";
import { BrandWordmark } from "@/components/EcoWardLogo";
import { useAuth } from "@/components/AuthContext";
import {
  DATA_CHANGE_EVENT,
  fetchStats,
  fetchWards,
  type Stats,
} from "@/lib/api";
import {
  evaluatePasswordStrength,
  isValidEmail,
  mapAuthError,
  sanitizeRedirectPath,
} from "@/lib/authRules";
import { formatFillLabel, type Ward } from "@/lib/data";
import { showToast } from "@/lib/toast";

type AuthMode = "login" | "register";

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.65z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.44 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.28v3.1A12 12 0 0 0 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.29A7.2 7.2 0 0 1 4.9 12c0-.8.14-1.57.38-2.29V6.61H1.28A12 12 0 0 0 0 12c0 1.94.46 3.77 1.28 5.39l4-3.1z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.61l4 3.1C6.23 6.86 8.88 4.75 12 4.75z"
      />
    </svg>
  );
}

export default function AuthPortal({ initialMode = "login" }: { initialMode?: AuthMode }) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const {
    authConfigured,
    googleOAuthConfigured,
    authConfigMessage,
    refreshUser,
    signInWithEmail,
    signUpWithEmail,
    signInWithGoogle,
    resendVerificationEmail,
    sendPasswordReset,
  } = useAuth();

  const urlMode = searchParams.get("mode") === "register" ? "register" : initialMode;
  const [mode, setMode] = useState<AuthMode>(urlMode);
  const nextPath = sanitizeRedirectPath(searchParams.get("next"), "/dashboard");
  const urlError = searchParams.get("error");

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
  const [showPassword, setShowPassword] = useState(false);
  const [capsLockOn, setCapsLockOn] = useState(false);

  // Verification & forgot password states
  const [recoveryOpen, setRecoveryOpen] = useState(false);
  const [recoveryEmail, setRecoveryEmail] = useState("");
  const [recoveryStatus, setRecoveryStatus] = useState("");
  const [recoveryError, setRecoveryError] = useState("");
  const [recoveryBusy, setRecoveryBusy] = useState(false);

  const [pendingVerificationEmail, setPendingVerificationEmail] = useState("");
  const [resendBusy, setResendBusy] = useState(false);

  // Submission status
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState(() => (urlError ? mapAuthError(urlError).message : ""));
  const [successMsg, setSuccessMsg] = useState("");
  const [showResendOnError, setShowResendOnError] = useState(false);

  const emailInvalid = emailTouched && email.trim().length > 0 && !isValidEmail(email);

  const strength = useMemo(() => evaluatePasswordStrength(password), [password]);
  const passwordChecks = useMemo(
    () => [
      { label: "8+ characters", met: strength.checks.minLength },
      { label: "Uppercase letter", met: strength.checks.hasUppercase },
      { label: "Number", met: strength.checks.hasNumber },
      { label: "Symbol", met: strength.checks.hasSymbol },
    ],
    [strength]
  );
  const passwordsMatch =
    confirmPassword.length > 0 && password.length > 0 && password === confirmPassword;
  const passwordsMismatch = confirmPassword.length > 0 && password !== confirmPassword;

  function switchMode(next: AuthMode) {
    setMode(next);
    setError("");
    setSuccessMsg("");
    setRecoveryOpen(false);
    setPendingVerificationEmail("");
    setShowResendOnError(false);
  }

  function handlePasswordKeyEvent(e: React.KeyboardEvent<HTMLInputElement>) {
    setCapsLockOn(e.getModifierState("CapsLock"));
  }

  async function handleGoogleSignIn() {
    setError("");
    setSuccessMsg("");
    setShowResendOnError(false);
    setGoogleLoading(true);
    try {
      await signInWithGoogle(nextPath);
      const profile = await refreshUser();
      if (profile) {
        showToast(`Signed in as ${profile.fullName}`);
        const dest = profile.role === "ADMIN" && nextPath === "/dashboard" ? "/admin" : nextPath;
        navigate(dest, { replace: true });
      }
    } catch (err) {
      const classified = mapAuthError(err);
      setError(classified.message);
    } finally {
      setGoogleLoading(false);
    }
  }

  async function handleResendVerification(targetEmail: string) {
    if (!isValidEmail(targetEmail)) {
      setError("Enter a valid email address first to resend verification.");
      return;
    }
    setResendBusy(true);
    try {
      await resendVerificationEmail(targetEmail);
      const msg = `Verification email sent to ${targetEmail.trim()}. Check your inbox and spam folder.`;
      setSuccessMsg(msg);
      showToast(msg, "info");
    } catch (err) {
      setError(mapAuthError(err).message);
    } finally {
      setResendBusy(false);
    }
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setSuccessMsg("");
    setShowResendOnError(false);
    setEmailTouched(true);

    if (!isValidEmail(email)) {
      setError("Please enter a valid email address.");
      return;
    }

    if (mode === "login") {
      if (!password) {
        setError("Please enter your password.");
        return;
      }
    } else {
      if (fullName.trim().length < 2) {
        setError("Please enter your full name.");
        return;
      }
      if (!strength.valid) {
        setError(
          "Password must be at least 8 characters and include an uppercase letter and a number."
        );
        return;
      }
      if (password !== confirmPassword) {
        setError("Passwords do not match.");
        return;
      }
    }

    setLoading(true);
    try {
      if (mode === "login") {
        const auth = await signInWithEmail(email, password);
        showToast(`Welcome back, ${auth.user.fullName}!`);
        const dest = auth.user.role === "ADMIN" ? "/admin" : nextPath;
        navigate(dest, { replace: true });
      } else {
        const matchedWard = wards.find(
          (w) => w.name.trim().toLowerCase() === wardName.trim().toLowerCase()
        );
        const auth = await signUpWithEmail({
          fullName,
          email,
          password,
          wardName: wardName.trim() || "Bengaluru",
          corporation: matchedWard?.corporation ?? null,
        });

        if (auth.requiresEmailVerification) {
          setPendingVerificationEmail(email.trim().toLowerCase());
          setSuccessMsg(
            `Account created for ${fullName.trim()}. We sent a verification link to ${email.trim().toLowerCase()} — confirm your email to sign in.`
          );
          showToast("Verification email sent. Check your inbox.", "info");
        } else {
          showToast(`Account created for ${auth.user.fullName}!`);
          navigate(nextPath, { replace: true });
        }
      }
    } catch (err) {
      const classified = mapAuthError(err);
      setError(classified.message);
      setShowResendOnError(Boolean(classified.canResendVerification));
    } finally {
      setLoading(false);
    }
  }

  async function handleRecoverySubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setRecoveryError("");
    setRecoveryStatus("");

    if (!isValidEmail(recoveryEmail)) {
      setRecoveryError("Enter a valid email address to receive password reset instructions.");
      return;
    }

    setRecoveryBusy(true);
    try {
      await sendPasswordReset(recoveryEmail);
      setRecoveryStatus(
        `Password reset instructions sent to ${recoveryEmail.trim()}. Follow the email link to choose a new password.`
      );
      showToast("Password reset link sent.", "info");
    } catch (err) {
      setRecoveryError(mapAuthError(err).message);
    } finally {
      setRecoveryBusy(false);
    }
  }

  return (
    <section className="auth-shell">
      <div className="auth-grid">
        {/* Left panel: Live Bengaluru ward status & member benefits */}
        <aside className="auth-showcase">
          <div>
            <Link to="/" className="auth-showcase-brand" aria-label="E-Waste Optimizer home">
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
                Sign in with Google or your email to book doorstep pickups, track bin reports, earn
                eco rewards, and manage your GBA ward profile.
              </p>
            </div>
          </div>

          <div className="auth-ward-widget">
            {activeWard ? (
              <>
                <div className="auth-ward-widget-head">
                  <span className="auth-ward-widget-title">Live ward status</span>
                  <span className="auth-ward-widget-sub">
                    {activeWard.corporation}
                    {activeWard.area ? ` · ${activeWard.area}` : ""}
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
                    <strong style={{ fontSize: activeWard.fill == null ? 13 : 20 }}>
                      {activeWard.fill == null ? "Awaiting data" : formatFillLabel(activeWard.fill)}
                    </strong>
                  </div>
                </div>

                <div className="auth-ward-bar" aria-hidden="true">
                  <span style={{ width: `${activeWard.fill ?? 0}%` }} />
                </div>
              </>
            ) : (
              <>
                <div className="auth-ward-widget-head">
                  <span className="auth-ward-widget-title">Live city network</span>
                  <span className="auth-ward-widget-sub">Verified GBA 2025 GIS</span>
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
              </>
            )}
          </div>

          <ul className="auth-perks">
            <li>
              <span className="auth-perk-icon">
                <MapPin size={16} />
              </span>
              <span>Locate verified e-waste bins, CPCB recyclers &amp; DWCC centres</span>
            </li>
            <li>
              <span className="auth-perk-icon">
                <Camera size={16} />
              </span>
              <span>Report bin fill levels and schedule doorstep e-waste pickups</span>
            </li>
            <li>
              <span className="auth-perk-icon">
                <Trophy size={16} />
              </span>
              <span>Earn verified eco points and track pickup history across devices</span>
            </li>
          </ul>
        </aside>

        {/* Right panel: Google SSO + Sign In / Create Account form */}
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
                {recoveryOpen
                  ? "Reset your password"
                  : mode === "login"
                    ? "Sign in to your account"
                    : "Create your E-Waste Optimizer account"}
              </h2>
              <p>
                {recoveryOpen
                  ? "Enter your registered email address and we will send a secure reset link."
                  : mode === "login"
                    ? "Continue with Google or enter your email and password."
                    : "Sign up with Google or create an account with your Bengaluru ward."}
              </p>
            </div>

            {(!authConfigured || !googleOAuthConfigured) && authConfigMessage && (
              <div className="auth-notice-warn" role="note">
                {authConfigMessage}
              </div>
            )}

            {recoveryOpen ? (
              <form onSubmit={handleRecoverySubmit} className="auth-recovery-box" noValidate>
                <div className="auth-recovery-head">
                  <h3>Password recovery</h3>
                  <button
                    type="button"
                    className="auth-link-btn"
                    onClick={() => {
                      setRecoveryOpen(false);
                      setRecoveryStatus("");
                      setRecoveryError("");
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
                    autoComplete="email"
                    required
                  />
                </div>
                {recoveryError && (
                  <div className="auth-error" role="alert">
                    {recoveryError}
                  </div>
                )}
                {recoveryStatus && (
                  <div className="auth-success" role="status">
                    {recoveryStatus}
                  </div>
                )}
                <button type="submit" className="auth-submit" disabled={recoveryBusy}>
                  {recoveryBusy ? (
                    <>
                      <Loader2 size={16} className="spin" />
                      <span>Sending reset link...</span>
                    </>
                  ) : (
                    <span>Send reset link</span>
                  )}
                </button>
              </form>
            ) : pendingVerificationEmail ? (
              <div className="auth-recovery-box" role="status">
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <MailCheck size={20} color="#6ee7b7" />
                  <h3 style={{ margin: 0, fontSize: 16 }}>Confirm your email address</h3>
                </div>
                <p className="muted" style={{ margin: 0, fontSize: 13, lineHeight: 1.6 }}>
                  We sent a verification link to <strong>{pendingVerificationEmail}</strong>. Open
                  the link in your email to verify your account and access your dashboard.
                </p>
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
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                  <button
                    type="button"
                    className="btn light"
                    disabled={resendBusy}
                    onClick={() => handleResendVerification(pendingVerificationEmail)}
                  >
                    <RefreshCw size={14} />
                    <span>{resendBusy ? "Resending..." : "Resend verification email"}</span>
                  </button>
                  <button
                    type="button"
                    className="btn outline"
                    onClick={() => switchMode("login")}
                  >
                    Go to Sign in
                  </button>
                </div>
              </div>
            ) : (
              <>
                <button
                  type="button"
                  className="auth-google-btn"
                  onClick={handleGoogleSignIn}
                  disabled={googleLoading || loading}
                >
                  {googleLoading ? <Loader2 size={18} className="spin" /> : <GoogleIcon />}
                  <span>
                    {googleLoading
                      ? "Redirecting to Google..."
                      : mode === "login"
                        ? "Continue with Google"
                        : "Sign up with Google"}
                  </span>
                </button>

                <div className="auth-divider" aria-hidden="true">
                  <span>or continue with email</span>
                </div>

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
                        <label htmlFor="auth-ward">Bengaluru ward (optional)</label>
                        <input
                          id="auth-ward"
                          type="text"
                          list="auth-ward-options"
                          placeholder="e.g. Koramangala"
                          value={wardName}
                          onChange={(e) => setWardName(e.target.value)}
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

                    {capsLockOn && <span className="auth-hint warn">Caps Lock is on.</span>}

                    {mode === "register" && password.length > 0 && (
                      <div className="strength-meter" aria-live="polite">
                        <div className="strength-bars">
                          {[1, 2, 3, 4].map((step) => {
                            const active = strength.score >= step;
                            const toneClass =
                              strength.score <= 1
                                ? "filled-weak"
                                : strength.score <= 3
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
                      {passwordsMatch && <span className="auth-hint ok">Passwords match.</span>}
                      {passwordsMismatch && (
                        <span className="auth-hint error">Passwords do not match.</span>
                      )}
                    </div>
                  )}

                  {mode === "login" && (
                    <div className="auth-options-row">
                      <span className="auth-hint">Session secured via encrypted cookies</span>
                      <button
                        type="button"
                        className="auth-link-btn"
                        onClick={() => {
                          setRecoveryEmail(email);
                          setRecoveryError("");
                          setRecoveryStatus("");
                          setRecoveryOpen(true);
                        }}
                      >
                        Forgot password?
                      </button>
                    </div>
                  )}

                  {error && (
                    <div className="auth-error" role="alert">
                      <div>{error}</div>
                      {showResendOnError && isValidEmail(email) && (
                        <button
                          type="button"
                          className="auth-link-btn"
                          style={{ marginTop: 6 }}
                          disabled={resendBusy}
                          onClick={() => handleResendVerification(email)}
                        >
                          {resendBusy ? "Resending..." : "Resend verification email"}
                        </button>
                      )}
                    </div>
                  )}

                  {successMsg && (
                    <div className="auth-success" role="status">
                      {successMsg}
                    </div>
                  )}

                  <button
                    type="submit"
                    className="auth-submit"
                    disabled={loading || googleLoading}
                  >
                    <span>
                      {loading
                        ? mode === "login"
                          ? "Signing in..."
                          : "Creating account..."
                        : mode === "login"
                          ? "Sign in with email"
                          : "Create resident account"}
                    </span>
                    {loading ? <Loader2 size={16} className="spin" /> : <ArrowRight size={16} />}
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
