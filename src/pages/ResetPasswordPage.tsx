import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Check, Circle, Eye, EyeOff, KeyRound } from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { evaluatePasswordStrength, mapAuthError } from "@/lib/authRules";
import { showToast } from "@/lib/toast";

export default function ResetPasswordPage() {
  const navigate = useNavigate();
  const { user, loading, updatePassword, authConfigured, authConfigMessage } = useAuth();

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  const strength = useMemo(() => evaluatePasswordStrength(password), [password]);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");

    if (!strength.valid) {
      setError("Password must be at least 8 characters and include an uppercase letter and a number.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setBusy(true);
    try {
      await updatePassword(password);
      setDone(true);
      showToast("Your password has been updated!");
      setTimeout(() => navigate("/dashboard", { replace: true }), 1200);
    } catch (err) {
      setError(mapAuthError(err).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="auth-shell">
      <div className="card" style={{ maxWidth: 480, width: "100%", padding: 36 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 14 }}>
          <span className="feature-icon">
            <KeyRound size={20} />
          </span>
          <div>
            <span className="eyebrow">Account Security</span>
            <h1 style={{ fontSize: 24, margin: "2px 0 0" }}>Set a new password</h1>
          </div>
        </div>

        {loading ? (
          <p className="muted">Checking your session…</p>
        ) : !authConfigured ? (
          <div>
            <div className="auth-error" role="alert" style={{ marginBottom: 18 }}>
              {authConfigMessage || "PostgreSQL database is not configured."}
            </div>
            <Link className="btn" to="/login">
              Return to Sign in
            </Link>
          </div>
        ) : !user ? (
          <div>
            <div className="auth-error" role="alert" style={{ marginBottom: 18 }}>
              Please sign in via Google SSO or your current credentials before updating your account password.
            </div>
            <Link className="btn" to="/login">
              Return to Sign in
            </Link>
          </div>
        ) : done ? (
          <div className="auth-success" role="status">
            Password updated successfully. Redirecting to your dashboard…
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="auth-form" noValidate>
            <div className="auth-field">
              <label htmlFor="reset-password">New password</label>
              <div className="password-wrapper">
                <input
                  id="reset-password"
                  type={showPassword ? "text" : "password"}
                  placeholder="Create a strong password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="new-password"
                  required
                />
                <button
                  type="button"
                  className="password-toggle"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                  <span>{showPassword ? "Hide" : "Show"}</span>
                </button>
              </div>
              {password.length > 0 && (
                <ul className="strength-checks" style={{ marginTop: 6 }}>
                  <li className={strength.checks.minLength ? "met" : ""}>
                    {strength.checks.minLength ? <Check size={12} /> : <Circle size={12} />}
                    <span>8+ characters</span>
                  </li>
                  <li className={strength.checks.hasUppercase ? "met" : ""}>
                    {strength.checks.hasUppercase ? <Check size={12} /> : <Circle size={12} />}
                    <span>Uppercase letter</span>
                  </li>
                  <li className={strength.checks.hasNumber ? "met" : ""}>
                    {strength.checks.hasNumber ? <Check size={12} /> : <Circle size={12} />}
                    <span>Number</span>
                  </li>
                  <li className={strength.checks.hasSymbol ? "met" : ""}>
                    {strength.checks.hasSymbol ? <Check size={12} /> : <Circle size={12} />}
                    <span>Symbol</span>
                  </li>
                </ul>
              )}
            </div>

            <div className="auth-field">
              <label htmlFor="reset-confirm">Confirm new password</label>
              <input
                id="reset-confirm"
                type={showPassword ? "text" : "password"}
                placeholder="Re-enter your new password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                autoComplete="new-password"
                required
              />
            </div>

            {error && (
              <div className="auth-error" role="alert">
                {error}
              </div>
            )}

            <button type="submit" className="auth-submit" disabled={busy}>
              {busy ? "Updating password..." : "Update password"}
            </button>
          </form>
        )}
      </div>
    </section>
  );
}
