import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Check,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  ShieldCheck,
  Trash2,
  UserCheck,
} from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { fetchWards } from "@/lib/api";
import { evaluatePasswordStrength, mapAuthError } from "@/lib/authRules";
import type { Ward } from "@/lib/data";
import { showToast } from "@/lib/toast";

export default function ProfilePage() {
  const navigate = useNavigate();
  const { user, updateProfile, updatePassword, deleteAccount, signOut } = useAuth();

  const [wards, setWards] = useState<Ward[]>([]);
  const [fullNameInput, setFullName] = useState<string | null>(null);
  const [phoneNumberInput, setPhoneNumber] = useState<string | null>(null);
  const [wardNameInput, setWardName] = useState<string | null>(null);
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileMsg, setProfileMsg] = useState("");
  const [profileError, setProfileError] = useState("");

  // Password change
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [pwBusy, setPwBusy] = useState(false);
  const [pwMsg, setPwMsg] = useState("");
  const [pwError, setPwError] = useState("");

  // Account deletion
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  useEffect(() => {
    fetchWards().then(setWards);
  }, []);

  const fullName = fullNameInput ?? user?.fullName ?? "";
  const phoneNumber = phoneNumberInput ?? user?.phoneNumber ?? "";
  const wardName = wardNameInput ?? user?.wardName ?? "Bengaluru";

  const strength = useMemo(() => evaluatePasswordStrength(newPassword), [newPassword]);

  if (!user) return null;

  const initials = user.fullName
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || "")
    .join("") || "EW";

  const createdDateLabel = user.createdAt
    ? new Date(user.createdAt).toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
    : "—";

  async function handleProfileSave(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setProfileError("");
    setProfileMsg("");

    if (fullName.trim().length < 2) {
      setProfileError("Full name must be at least 2 characters.");
      return;
    }

    const matchedWard = wards.find(
      (w) => w.name.trim().toLowerCase() === wardName.trim().toLowerCase()
    );

    setProfileBusy(true);
    try {
      await updateProfile({
        fullName: fullName.trim(),
        phoneNumber: phoneNumber.trim(),
        wardName: wardName.trim() || "Bengaluru",
        corporation: matchedWard?.corporation ?? user?.corporation ?? null,
        wardNumber: matchedWard?.wardNumber ?? user?.wardNumber ?? null,
      });
      setProfileMsg("Profile details updated.");
      showToast("Profile updated successfully.");
    } catch (err) {
      setProfileError(mapAuthError(err).message);
    } finally {
      setProfileBusy(false);
    }
  }

  async function handlePasswordSave(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPwError("");
    setPwMsg("");

    if (!strength.valid) {
      setPwError("New password must be 8+ characters with an uppercase letter and a number.");
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPwError("Passwords do not match.");
      return;
    }

    setPwBusy(true);
    try {
      await updatePassword(newPassword);
      setNewPassword("");
      setConfirmNewPassword("");
      setPwMsg("Password updated securely.");
      showToast("Password changed.");
    } catch (err) {
      setPwError(mapAuthError(err).message);
    } finally {
      setPwBusy(false);
    }
  }

  async function handleSignOut() {
    await signOut();
    showToast("Signed out of E-Waste Optimizer.", "info");
    navigate("/", { replace: true });
  }

  async function handleDeleteAccount(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setDeleteError("");
    if (deleteConfirmText.trim() !== "DELETE MY ACCOUNT") {
      setDeleteError('Please type "DELETE MY ACCOUNT" exactly to confirm deletion.');
      return;
    }

    setDeleteBusy(true);
    try {
      await deleteAccount(deleteConfirmText.trim());
      showToast("Your account has been permanently deleted.", "info");
      navigate("/", { replace: true });
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : "Could not delete account.");
    } finally {
      setDeleteBusy(false);
    }
  }

  return (
    <div className="container" style={{ paddingBottom: 72 }}>
      <div className="pagehead theme-emerald dashboard-header-row">
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          {user.avatarUrl ? (
            <img
              src={user.avatarUrl}
              alt={user.fullName}
              style={{
                width: 64,
                height: 64,
                borderRadius: 18,
                objectFit: "cover",
                border: "1px solid rgba(110, 231, 183, 0.35)",
              }}
            />
          ) : (
            <div
              aria-hidden="true"
              style={{
                width: 64,
                height: 64,
                borderRadius: 18,
                display: "grid",
                placeItems: "center",
                fontWeight: 800,
                fontSize: 22,
                background: "rgba(16, 185, 129, 0.16)",
                border: "1px solid rgba(110, 231, 183, 0.35)",
                color: "#6ee7b7",
              }}
            >
              {initials}
            </div>
          )}

          <div>
            <span className="eyebrow">Account &amp; Profile</span>
            <h1 style={{ marginBottom: 4 }}>{user.fullName}</h1>
            <p className="muted" style={{ margin: 0 }}>
              {user.email} ·{" "}
              <strong style={{ color: user.role === "ADMIN" ? "#a3e635" : "#6ee7b7" }}>
                {user.role === "ADMIN" ? "Administrator" : "Resident"}
              </strong>{" "}
              · Member since {createdDateLabel}
            </p>
          </div>
        </div>

        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <Link className="btn light" to="/dashboard">
            Dashboard
          </Link>
          <Link className="btn light" to="/my-pickups">
            My pickups
          </Link>
          <button type="button" className="btn outline" onClick={handleSignOut}>
            <LogOut size={16} />
            <span>Sign out</span>
          </button>
        </div>
      </div>

      <div className="admin-gate-grid" style={{ marginTop: 28 }}>
        {/* Update Profile Details */}
        <form className="form-card" onSubmit={handleProfileSave}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 18 }}>
            <UserCheck size={18} color="#6ee7b7" />
            <h2 style={{ margin: 0, fontSize: 20 }}>Profile information</h2>
          </div>

          <div className="form-group">
            <label htmlFor="profile-name">Full name</label>
            <input
              id="profile-name"
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              required
            />
          </div>

          <div className="form-row">
            <div className="form-group">
              <label htmlFor="profile-email">Email address</label>
              <input id="profile-email" type="email" value={user.email} disabled />
            </div>
            <div className="form-group">
              <label htmlFor="profile-phone">Phone number</label>
              <input
                id="profile-phone"
                type="tel"
                placeholder="+91 98XXXXXXXX"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
              />
            </div>
          </div>

          <div className="form-row">
            <div className="form-group">
              <label htmlFor="profile-ward">Bengaluru ward</label>
              <input
                id="profile-ward"
                type="text"
                list="profile-ward-list"
                value={wardName}
                onChange={(e) => setWardName(e.target.value)}
              />
              <datalist id="profile-ward-list">
                {wards.map((w) => (
                  <option key={w.id} value={w.name} />
                ))}
              </datalist>
            </div>
            <div className="form-group">
              <label htmlFor="profile-role">Account role</label>
              <input
                id="profile-role"
                type="text"
                value={user.role === "ADMIN" ? "Admin (Verified)" : "Resident"}
                disabled
              />
            </div>
          </div>

          {profileError && (
            <div className="auth-error" role="alert" style={{ marginBottom: 14 }}>
              {profileError}
            </div>
          )}
          {profileMsg && (
            <div className="auth-success" role="status" style={{ marginBottom: 14 }}>
              <Check size={14} style={{ display: "inline", marginRight: 6 }} />
              {profileMsg}
            </div>
          )}

          <button className="btn" type="submit" disabled={profileBusy}>
            {profileBusy ? "Saving changes..." : "Save profile changes"}
          </button>
        </form>

        {/* Security: Password + Session + Account Deletion */}
        <div style={{ display: "grid", gap: 22 }}>
          <form className="form-card" onSubmit={handlePasswordSave}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 16 }}>
              <KeyRound size={18} color="#6ee7b7" />
              <h2 style={{ margin: 0, fontSize: 20 }}>Change password</h2>
            </div>

            <div className="form-group">
              <label htmlFor="profile-new-pw">New password</label>
              <div className="password-wrapper">
                <input
                  id="profile-new-pw"
                  type={showPassword ? "text" : "password"}
                  placeholder="Min. 8 chars, uppercase + number"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  autoComplete="new-password"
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
            </div>

            <div className="form-group">
              <label htmlFor="profile-confirm-pw">Confirm new password</label>
              <input
                id="profile-confirm-pw"
                type={showPassword ? "text" : "password"}
                placeholder="Re-enter new password"
                value={confirmNewPassword}
                onChange={(e) => setConfirmNewPassword(e.target.value)}
                autoComplete="new-password"
              />
            </div>

            {pwError && (
              <div className="auth-error" role="alert" style={{ marginBottom: 14 }}>
                {pwError}
              </div>
            )}
            {pwMsg && (
              <div className="auth-success" role="status" style={{ marginBottom: 14 }}>
                {pwMsg}
              </div>
            )}

            <button className="btn light" type="submit" disabled={pwBusy}>
              {pwBusy ? "Updating..." : "Update password"}
            </button>
          </form>

          <div className="card" style={{ padding: 24 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
              <div>
                <h3 style={{ margin: "0 0 4px", fontSize: 17 }}>Account summary</h3>
                <p className="small" style={{ margin: 0 }}>
                  Sign-in provider: <strong>{user.provider || "email"}</strong> · Eco points:{" "}
                  <strong>{user.points} pts</strong>
                </p>
              </div>
              <ShieldCheck size={22} color="#6ee7b7" />
            </div>

            <hr style={{ borderColor: "var(--line)", margin: "18px 0" }} />

            {!deleteOpen ? (
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
                <span className="small">Permanently remove your profile and authentication record</span>
                <button
                  type="button"
                  className="btn outline"
                  style={{ borderColor: "rgba(244, 63, 94, 0.4)", color: "#fda4af" }}
                  onClick={() => setDeleteOpen(true)}
                >
                  <Trash2 size={15} />
                  <span>Delete account</span>
                </button>
              </div>
            ) : (
              <form onSubmit={handleDeleteAccount} style={{ display: "grid", gap: 12 }}>
                <p className="small" style={{ margin: 0, color: "#fecdd3" }}>
                  This action is permanent and removes your profile through the server backend. Type{" "}
                  <strong>DELETE MY ACCOUNT</strong> to confirm.
                </p>
                <input
                  type="text"
                  placeholder="DELETE MY ACCOUNT"
                  value={deleteConfirmText}
                  onChange={(e) => setDeleteConfirmText(e.target.value)}
                  aria-label="Account deletion confirmation phrase"
                />
                {deleteError && (
                  <div className="auth-error" role="alert">
                    {deleteError}
                  </div>
                )}
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                  <button
                    type="submit"
                    className="btn"
                    style={{ background: "#e11d48", color: "#fff" }}
                    disabled={deleteBusy}
                  >
                    {deleteBusy ? "Deleting..." : "Confirm permanent deletion"}
                  </button>
                  <button
                    type="button"
                    className="btn light"
                    onClick={() => {
                      setDeleteOpen(false);
                      setDeleteConfirmText("");
                      setDeleteError("");
                    }}
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
