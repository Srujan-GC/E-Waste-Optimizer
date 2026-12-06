import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Building2,
  CheckCircle2,
  LogOut,
  MapPin,
  Plus,
  Shield,
  Trash2,
  Truck,
} from "lucide-react";
import MapLoader from "@/components/MapLoader";
import {
  AUTH_CHANGE_EVENT,
  DATA_CHANGE_EVENT,
  clearSession,
  createBin,
  createCentre,
  createWard,
  deleteBin,
  deleteCentre,
  deleteWard,
  fetchBins,
  fetchCentres,
  fetchPickups,
  fetchReports,
  fetchWards,
  getStoredUser,
  hasAdminAccount,
  loginResident,
  setupFirstAdmin,
  toggleCentreVerified,
  updateBin,
  updatePickupStatus,
  updateReportStatus,
  type AuthUser,
} from "@/lib/api";
import type {
  BinReport,
  BinStatus,
  Centre,
  EwasteBin,
  PickupBooking,
  PickupStatus,
  Ward,
} from "@/lib/data";
import { showToast } from "@/lib/toast";

type AdminTab = "map" | "wards" | "reports" | "pickups" | "centres";
type ReportFilter = "all" | "pending" | "verified" | "resolved";
type PickupFilter = "all" | PickupStatus;

export default function AdminPage() {
  const [user, setUser] = useState<AuthUser | null>(() => getStoredUser());
  const [adminExists, setAdminExists] = useState<boolean | null>(null);
  const [activeTab, setActiveTab] = useState<AdminTab>("map");

  // Gate login / first-run admin setup state
  const [setupName, setSetupName] = useState("");
  const [setupEmail, setSetupEmail] = useState("");
  const [setupPassword, setSetupPassword] = useState("");
  const [setupConfirmPassword, setSetupConfirmPassword] = useState("");
  const [setupWard, setSetupWard] = useState("Bengaluru Central");

  const [adminEmail, setAdminEmail] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [authError, setAuthError] = useState("");
  const [authBusy, setAuthBusy] = useState(false);

  // Operational state
  const [bins, setBins] = useState<EwasteBin[]>([]);
  const [centres, setCentres] = useState<Centre[]>([]);
  const [reports, setReports] = useState<BinReport[]>([]);
  const [pickups, setPickups] = useState<PickupBooking[]>([]);
  const [wards, setWards] = useState<Ward[]>([]);
  const [statusNotice, setStatusNotice] = useState("");
  const [errorNotice, setErrorNotice] = useState("");

  // Interactive operational filters
  const [binSearch, setBinSearch] = useState("");
  const [reportFilter, setReportFilter] = useState<ReportFilter>("all");
  const [pickupFilter, setPickupFilter] = useState<PickupFilter>("all");

  // Map editor state
  const [selectedBinId, setSelectedBinId] = useState<number | null>(null);
  const [draftPin, setDraftPin] = useState<{ lat: number; lng: number } | null>(null);

  // New bin form
  const [newName, setNewName] = useState("");
  const [newWard, setNewWard] = useState("");
  const [newAddress, setNewAddress] = useState("");
  const [newLat, setNewLat] = useState("12.97160");
  const [newLng, setNewLng] = useState("77.59460");
  const [newFill, setNewFill] = useState(0);
  const [newStatus, setNewStatus] = useState<BinStatus>("active");
  const [newWasteTypes, setNewWasteTypes] = useState("Mixed household e-waste");

  // Edit bin form
  const [editName, setEditName] = useState("");
  const [editWard, setEditWard] = useState("");
  const [editAddress, setEditAddress] = useState("");
  const [editFill, setEditFill] = useState(0);
  const [editStatus, setEditStatus] = useState<BinStatus>("active");
  const [editWasteTypes, setEditWasteTypes] = useState("");

  // New ward form
  const [wardFormName, setWardFormName] = useState("");
  const [wardFormCorp, setWardFormCorp] = useState("BBMP East");
  const [wardFormArea, setWardFormArea] = useState("");

  // New centre form
  const [centreName, setCentreName] = useState("");
  const [centreAddress, setCentreAddress] = useState("");
  const [centreType, setCentreType] = useState("Authorized recycler");
  const [centreLat, setCentreLat] = useState("12.97160");
  const [centreLng, setCentreLng] = useState("77.59460");
  const [centreVerified, setCentreVerified] = useState(true);

  useEffect(() => {
    let active = true;
    const loadAll = () => {
      Promise.all([
        fetchBins(),
        fetchCentres(),
        fetchReports(),
        fetchPickups(),
        fetchWards(),
        hasAdminAccount(),
      ]).then(([b, c, r, p, w, hasAdmin]) => {
        if (!active) return;
        setBins(b);
        setCentres(c);
        setReports(r);
        setPickups(p);
        setWards(w);
        setAdminExists(hasAdmin);
      });
    };
    const syncAuth = () => setUser(getStoredUser());
    loadAll();
    window.addEventListener(AUTH_CHANGE_EVENT, syncAuth);
    window.addEventListener(DATA_CHANGE_EVENT, loadAll);
    return () => {
      active = false;
      window.removeEventListener(AUTH_CHANGE_EVENT, syncAuth);
      window.removeEventListener(DATA_CHANGE_EVENT, loadAll);
    };
  }, []);

  const filteredBins = useMemo(() => {
    const q = binSearch.trim().toLowerCase();
    if (!q) return bins;
    return bins.filter(
      (b) =>
        b.name.toLowerCase().includes(q) ||
        b.wardName.toLowerCase().includes(q) ||
        b.address.toLowerCase().includes(q)
    );
  }, [bins, binSearch]);

  const filteredReports = useMemo(() => {
    if (reportFilter === "all") return reports;
    return reports.filter((r) => r.reviewStatus === reportFilter);
  }, [reports, reportFilter]);

  const filteredPickups = useMemo(() => {
    if (pickupFilter === "all") return pickups;
    return pickups.filter((p) => p.status === pickupFilter);
  }, [pickups, pickupFilter]);

  function notifySuccess(message: string) {
    setErrorNotice("");
    setStatusNotice(message);
    showToast(message, "success");
  }

  function notifyError(message: string) {
    setErrorNotice(message);
    showToast(message, "error");
  }

  function selectBinForEdit(bin: EwasteBin) {
    setSelectedBinId(bin.id);
    setDraftPin(null);
    setEditName(bin.name);
    setEditWard(bin.wardName);
    setEditAddress(bin.address);
    setEditFill(bin.fill);
    setEditStatus(bin.status);
    setEditWasteTypes(bin.wasteTypes);
    setActiveTab("map");
    showToast(`Editing "${bin.name}" (${bin.fill}% full)`, "info");
  }

  function handleMapClick(lat: number, lng: number) {
    setSelectedBinId(null);
    setDraftPin({ lat, lng });
    setNewLat(String(lat));
    setNewLng(String(lng));
    const message = `Pinned (${lat.toFixed(5)}, ${lng.toFixed(5)}). Enter bin details to save.`;
    setErrorNotice("");
    setStatusNotice(message);
    showToast(message, "info");
  }

  async function handleFirstAdminSetup(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setAuthError("");
    if (setupName.trim().length < 2) {
      setAuthError("Please enter the administrator's full name.");
      return;
    }
    if (setupPassword.length < 8) {
      setAuthError("Password must be at least 8 characters.");
      return;
    }
    if (setupPassword !== setupConfirmPassword) {
      setAuthError("Passwords do not match.");
      return;
    }
    setAuthBusy(true);
    try {
      const auth = await setupFirstAdmin(
        setupName.trim(),
        setupEmail.trim(),
        setupPassword,
        setupWard.trim() || "Bengaluru Central"
      );
      setUser(auth.user);
      setAdminExists(true);
      showToast(`Admin account created for ${auth.user.fullName}!`);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : "Could not create admin account.");
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleAdminLogin(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setAuthError("");
    setAuthBusy(true);
    try {
      const auth = await loginResident(adminEmail, adminPassword, true);
      if (auth.user.role !== "ADMIN") {
        setAuthError("This account is a resident account. Sign in with an admin account.");
      } else {
        setUser(auth.user);
        showToast(`Signed in as ${auth.user.fullName}.`);
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : "Admin sign in failed.");
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleCreateBin(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const lat = Number(newLat);
    const lng = Number(newLng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      notifyError("Enter valid latitude and longitude coordinates.");
      return;
    }
    if (!newWard.trim()) {
      notifyError("Enter a ward name for this bin.");
      return;
    }
    try {
      const savedName = newName.trim();
      const nextBins = await createBin({
        name: savedName,
        wardName: newWard.trim(),
        address: newAddress.trim(),
        lat,
        lng,
        fill: newFill,
        status: newStatus,
        wasteTypes: newWasteTypes.trim() || "Mixed e-waste",
      });
      setBins(nextBins);
      setNewName("");
      setNewAddress("");
      setDraftPin(null);
      notifySuccess(`Marked "${savedName}" on the Bengaluru map.`);
      setWards(await fetchWards());
    } catch (err) {
      notifyError(err instanceof Error ? err.message : "Failed to save bin.");
    }
  }

  async function handleSaveBinEdit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!selectedBinId) return;
    try {
      const nextBins = await updateBin(selectedBinId, {
        name: editName.trim(),
        wardName: editWard.trim(),
        address: editAddress.trim(),
        fill: editFill,
        status: editStatus,
        wasteTypes: editWasteTypes.trim(),
        updatedBy: user?.fullName || "Admin",
      });
      setBins(nextBins);
      notifySuccess(`Updated "${editName.trim()}" (${editFill}% fill).`);
      setWards(await fetchWards());
    } catch (err) {
      notifyError(err instanceof Error ? err.message : "Failed to update bin.");
    }
  }

  async function handleQuickFillUpdate(bin: EwasteBin, fill: number) {
    try {
      const status: BinStatus = fill >= 80 ? "needs_pickup" : "active";
      const nextBins = await updateBin(bin.id, {
        fill,
        status,
        updatedBy: user?.fullName || "Admin",
      });
      setBins(nextBins);
      if (selectedBinId === bin.id) {
        setEditFill(fill);
        setEditStatus(status);
      }
      notifySuccess(`Updated "${bin.name}" fill level to ${fill}%.`);
      setWards(await fetchWards());
    } catch (err) {
      notifyError(err instanceof Error ? err.message : "Could not update fill level.");
    }
  }

  async function handleDeleteBin(id: number, name: string) {
    try {
      const nextBins = await deleteBin(id);
      setBins(nextBins);
      if (selectedBinId === id) {
        setSelectedBinId(null);
      }
      notifySuccess(`Removed "${name}" from the map.`);
      setWards(await fetchWards());
    } catch (err) {
      notifyError(err instanceof Error ? err.message : "Could not delete bin.");
    }
  }

  async function handleCreateWard(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!wardFormName.trim()) {
      notifyError("Enter a ward name.");
      return;
    }
    try {
      const name = wardFormName.trim();
      const nextWards = await createWard({
        name,
        corporation: wardFormCorp.trim() || "BBMP",
        area: wardFormArea.trim() || "Bengaluru",
      });
      setWards(nextWards);
      setWardFormName("");
      setWardFormArea("");
      notifySuccess(`Registered ward "${name}".`);
    } catch (err) {
      notifyError(err instanceof Error ? err.message : "Could not add ward.");
    }
  }

  async function handleDeleteWard(id: number, name: string) {
    try {
      const nextWards = await deleteWard(id);
      setWards(nextWards);
      notifySuccess(`Removed ward "${name}".`);
    } catch (err) {
      notifyError(err instanceof Error ? err.message : "Could not delete ward.");
    }
  }

  async function handleReportAction(
    report: BinReport,
    status: BinReport["reviewStatus"],
    applyToBin: boolean
  ) {
    try {
      const nextReports = await updateReportStatus(report.id, status, applyToBin);
      setReports(nextReports);
      setBins(await fetchBins());
      setWards(await fetchWards());
      notifySuccess(
        applyToBin
          ? `Verified report (+50 pts if linked to resident) and synced bin fill to ${report.reportedFill}%.`
          : `Marked report #${report.id} as ${status}.`
      );
    } catch (err) {
      notifyError(err instanceof Error ? err.message : "Could not update report.");
    }
  }

  async function handlePickupChange(id: number, status: PickupStatus) {
    try {
      const nextPickups = await updatePickupStatus(id, status);
      setPickups(nextPickups);
      notifySuccess(
        status === "completed"
          ? `Completed pickup #${id} (+100 pts awarded if linked to resident).`
          : `Updated pickup booking #${id} to ${status}.`
      );
    } catch (err) {
      notifyError(err instanceof Error ? err.message : "Could not update pickup.");
    }
  }

  async function handleAddCentre(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const lat = Number(centreLat);
    const lng = Number(centreLng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      notifyError("Enter valid latitude and longitude for the collection centre.");
      return;
    }
    try {
      const savedName = centreName.trim();
      const next = await createCentre({
        name: savedName,
        address: centreAddress.trim(),
        type: centreType,
        lat,
        lng,
        verified: centreVerified,
      });
      setCentres(next);
      setCentreName("");
      setCentreAddress("");
      notifySuccess(`Added collection centre "${savedName}".`);
      setWards(await fetchWards());
    } catch (err) {
      notifyError(err instanceof Error ? err.message : "Could not add collection centre.");
    }
  }

  async function handleToggleCentre(id: number, name: string, wasVerified: boolean) {
    try {
      setCentres(await toggleCentreVerified(id));
      notifySuccess(
        wasVerified ? `Unverified "${name}".` : `Marked "${name}" as verified.`
      );
    } catch (err) {
      notifyError(err instanceof Error ? err.message : "Could not update centre.");
    }
  }

  async function handleDeleteCentre(id: number, name: string) {
    try {
      const next = await deleteCentre(id);
      setCentres(next);
      setWards(await fetchWards());
      notifySuccess(`Removed collection centre "${name}".`);
    } catch (err) {
      notifyError(err instanceof Error ? err.message : "Could not remove collection centre.");
    }
  }

  if (!user || user.role !== "ADMIN") {
    const needsSetup = adminExists === false;
    return (
      <div className="container" style={{ paddingBottom: 60 }}>
        <div className="pagehead">
          <span className="eyebrow">ADMIN OPERATIONS</span>
          <h1>{needsSetup ? "Create your Admin account" : "Sign in to the Admin console"}</h1>
          <p className="muted">
            {needsSetup
              ? "No administrator is registered yet. Set up the primary admin credentials to start adding wards, map bins, and collection centres."
              : "Admin access is required to register wards, mark e-waste bins on the map, update fill levels, and manage pickup bookings."}
          </p>
        </div>

        <div className="admin-gate-grid">
          {needsSetup ? (
            <form className="form-card" onSubmit={handleFirstAdminSetup}>
              <h2 style={{ marginTop: 0, fontSize: 22 }}>Initial Admin setup</h2>
              <div className="form-row">
                <div className="form-group">
                  <label htmlFor="setup-name">Admin full name</label>
                  <input
                    id="setup-name"
                    type="text"
                    placeholder="Full name"
                    value={setupName}
                    onChange={(e) => setSetupName(e.target.value)}
                    required
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="setup-ward">Primary zone / ward</label>
                  <input
                    id="setup-ward"
                    type="text"
                    placeholder="e.g. Bengaluru Central"
                    value={setupWard}
                    onChange={(e) => setSetupWard(e.target.value)}
                  />
                </div>
              </div>
              <div className="form-group">
                <label htmlFor="setup-email">Admin email</label>
                <input
                  id="setup-email"
                  type="email"
                  placeholder="admin@yourdomain.org"
                  value={setupEmail}
                  onChange={(e) => setSetupEmail(e.target.value)}
                  required
                />
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label htmlFor="setup-password">Password (8+ characters)</label>
                  <input
                    id="setup-password"
                    type="password"
                    placeholder="Create strong password"
                    value={setupPassword}
                    onChange={(e) => setSetupPassword(e.target.value)}
                    minLength={8}
                    required
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="setup-confirm">Confirm password</label>
                  <input
                    id="setup-confirm"
                    type="password"
                    placeholder="Re-enter password"
                    value={setupConfirmPassword}
                    onChange={(e) => setSetupConfirmPassword(e.target.value)}
                    minLength={8}
                    required
                  />
                </div>
              </div>
              {authError && (
                <div className="auth-error" role="alert" style={{ marginBottom: 14 }}>
                  {authError}
                </div>
              )}
              <button className="btn" type="submit" disabled={authBusy}>
                <Shield size={16} />
                <span>{authBusy ? "Creating Admin..." : "Create Admin Account & Open Console"}</span>
              </button>
            </form>
          ) : (
            <form className="form-card" onSubmit={handleAdminLogin}>
              <h2 style={{ marginTop: 0, fontSize: 22 }}>Admin credentials</h2>
              <div className="form-group">
                <label htmlFor="admin-email">Admin email</label>
                <input
                  id="admin-email"
                  type="email"
                  placeholder="Enter admin email"
                  value={adminEmail}
                  onChange={(e) => setAdminEmail(e.target.value)}
                  required
                />
              </div>
              <div className="form-group">
                <label htmlFor="admin-password">Password</label>
                <input
                  id="admin-password"
                  type="password"
                  placeholder="Enter admin password"
                  value={adminPassword}
                  onChange={(e) => setAdminPassword(e.target.value)}
                  required
                />
              </div>
              {authError && (
                <div className="auth-error" role="alert" style={{ marginBottom: 14 }}>
                  {authError}
                </div>
              )}
              <button className="btn" type="submit" disabled={authBusy}>
                <Shield size={16} />
                <span>{authBusy ? "Signing in..." : "Sign in as Admin"}</span>
              </button>
            </form>
          )}

          <div className="card">
            <h3 style={{ marginTop: 0 }}>What Admin can manage</h3>
            <ul className="admin-feature-list">
              <li>Register Bengaluru wards and monitor ward-level bin fill averages</li>
              <li>Click anywhere on the Bengaluru map to mark new e-waste bin pins</li>
              <li>Update any bin fill level (0–100%) and operational status</li>
              <li>Verify resident bin reports (+50 eco points) and complete pickups (+100 eco points)</li>
              <li>Add, verify, or remove authorized collection centres</li>
            </ul>
            <p className="small" style={{ marginTop: 16 }}>
              Looking for the resident view?{" "}
              <Link to="/explore" style={{ color: "#14532d", fontWeight: 700 }}>
                Open resident map →
              </Link>
            </p>
          </div>
        </div>
      </div>
    );
  }

  const highFillCount = bins.filter((b) => b.fill >= 80 || b.status === "needs_pickup").length;
  const pendingReportsCount = reports.filter((r) => r.reviewStatus === "pending").length;
  const openPickupsCount = pickups.filter(
    (p) => p.status === "pending" || p.status === "scheduled"
  ).length;

  return (
    <div className="container">
      <div className="pagehead dashboard-header-row">
        <div>
          <span className="eyebrow">OPERATIONS CONSOLE</span>
          <h1>Admin map &amp; operations</h1>
          <p className="muted">
            Signed in as {user.fullName} ({user.email}) · Register wards, click the map to mark
            bins, and manage reports and pickups.
          </p>
        </div>

        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <Link className="btn light" to="/explore">
            View user map
          </Link>
          <button
            type="button"
            className="btn outline"
            onClick={() => {
              clearSession();
              setUser(null);
              showToast("Signed out of Admin console.", "info");
            }}
          >
            <LogOut size={16} />
            <span>Sign out</span>
          </button>
        </div>
      </div>

      <datalist id="admin-ward-options">
        {wards.map((w) => (
          <option key={w.id} value={w.name} />
        ))}
      </datalist>

      <div className="stats">
        <div className="stat">
          <span className="small">Marked bins on map</span>
          <strong className="mono-num">{bins.length}</strong>
          <span className="small">{wards.length} registered wards</span>
        </div>
        <div className="stat">
          <span className="small">High fill / pickup needed</span>
          <strong className="mono-num">{highFillCount}</strong>
          <span className="small">Fill ≥80% or flagged</span>
        </div>
        <div className="stat">
          <span className="small">Pending user reports</span>
          <strong className="mono-num">{pendingReportsCount}</strong>
          <span className="small">Awaiting admin review</span>
        </div>
        <div className="stat">
          <span className="small">Open pickup bookings</span>
          <strong className="mono-num">{openPickupsCount}</strong>
          <span className="small">Pending or scheduled</span>
        </div>
      </div>

      <div className="admin-tabs" role="tablist" aria-label="Admin sections">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "map"}
          className={`admin-tab ${activeTab === "map" ? "active" : ""}`}
          onClick={() => setActiveTab("map")}
        >
          <MapPin size={15} />
          <span>Map &amp; Bin Editor ({bins.length})</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "wards"}
          className={`admin-tab ${activeTab === "wards" ? "active" : ""}`}
          onClick={() => setActiveTab("wards")}
        >
          <Building2 size={15} />
          <span>Wards ({wards.length})</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "reports"}
          className={`admin-tab ${activeTab === "reports" ? "active" : ""}`}
          onClick={() => setActiveTab("reports")}
        >
          <CheckCircle2 size={15} />
          <span>User Reports ({reports.length})</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "pickups"}
          className={`admin-tab ${activeTab === "pickups" ? "active" : ""}`}
          onClick={() => setActiveTab("pickups")}
        >
          <Truck size={15} />
          <span>Pickup Bookings ({pickups.length})</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "centres"}
          className={`admin-tab ${activeTab === "centres" ? "active" : ""}`}
          onClick={() => setActiveTab("centres")}
        >
          <Shield size={15} />
          <span>Collection Centres ({centres.length})</span>
        </button>
      </div>

      {statusNotice && (
        <div className="auth-success" role="status" style={{ marginBottom: 18 }}>
          {statusNotice}
        </div>
      )}

      {errorNotice && (
        <div className="auth-error" role="alert" style={{ marginBottom: 18 }}>
          {errorNotice}
        </div>
      )}

      {activeTab === "map" && (
        <section key="tab-map" className="panel-switch">
          <div className="admin-map-layout">
            <div>
              <MapLoader
                bins={bins}
                centres={centres}
                draftPin={draftPin}
                selectedBinId={selectedBinId}
                onMapClick={handleMapClick}
                onSelectBin={selectBinForEdit}
              />
              <div className="map-legend">
                <span>
                  <i className="legend-dot green" /> &lt;50% active
                </span>
                <span>
                  <i className="legend-dot amber" /> 50–79% filling
                </span>
                <span>
                  <i className="legend-dot red" /> ≥80% needs pickup
                </span>
                <span>
                  <i className="legend-dot forest" /> Collection centre
                </span>
                <span className="small" style={{ marginLeft: "auto" }}>
                  Tip: Click map to place a new bin pin
                </span>
              </div>
            </div>

            <div key={selectedBinId ?? "new"} className="card panel-switch">
              {selectedBinId ? (
                <form onSubmit={handleSaveBinEdit}>
                  <div className="admin-panel-head">
                    <h2 style={{ margin: 0, fontSize: 20 }}>Update bin #{selectedBinId}</h2>
                    <button
                      type="button"
                      className="auth-link-btn"
                      onClick={() => setSelectedBinId(null)}
                    >
                      + Mark new bin instead
                    </button>
                  </div>

                  <div className="form-group">
                    <label>Bin name</label>
                    <input
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      required
                    />
                  </div>
                  <div className="form-row">
                    <div className="form-group">
                      <label>Ward</label>
                      <input
                        list="admin-ward-options"
                        value={editWard}
                        onChange={(e) => setEditWard(e.target.value)}
                        placeholder="Enter or select ward"
                        required
                      />
                    </div>
                    <div className="form-group">
                      <label>Status</label>
                      <select
                        value={editStatus}
                        onChange={(e) => setEditStatus(e.target.value as BinStatus)}
                      >
                        <option value="active">Active</option>
                        <option value="needs_pickup">Needs pickup</option>
                        <option value="maintenance">Maintenance</option>
                      </select>
                    </div>
                  </div>
                  <div className="form-group">
                    <label>Address / landmark</label>
                    <input
                      value={editAddress}
                      onChange={(e) => setEditAddress(e.target.value)}
                      required
                    />
                  </div>
                  <div className="form-group">
                    <div className="fill-live-banner">
                      <label style={{ margin: 0 }}>Manual fill level</label>
                      <span
                        className={`tag ${
                          editFill >= 80 ? "red" : editFill >= 50 ? "yellow" : ""
                        }`}
                      >
                        <span className="mono-num">{editFill}%</span>
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={editFill}
                      onChange={(e) => setEditFill(Number(e.target.value))}
                    />
                    <div className="progress" style={{ margin: "8px 0" }}>
                      <span
                        style={{
                          width: `${editFill}%`,
                          background:
                            editFill >= 80 ? "#dc2626" : editFill >= 50 ? "#d97706" : "#2e9b5b",
                        }}
                      />
                    </div>
                    <div className="fill-presets">
                      {[0, 25, 50, 75, 100].map((v) => (
                        <button
                          key={v}
                          type="button"
                          className={`preset-btn ${editFill === v ? "active" : ""}`}
                          onClick={() => setEditFill(v)}
                        >
                          {v}%
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="form-group">
                    <label>Accepted waste types</label>
                    <input
                      value={editWasteTypes}
                      onChange={(e) => setEditWasteTypes(e.target.value)}
                    />
                  </div>
                  <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                    <button type="submit" className="btn">
                      Save bin update
                    </button>
                    <button
                      type="button"
                      className="btn outline"
                      onClick={() => handleDeleteBin(selectedBinId, editName)}
                    >
                      <Trash2 size={15} />
                      <span>Remove bin</span>
                    </button>
                  </div>
                </form>
              ) : (
                <form onSubmit={handleCreateBin}>
                  <h2 style={{ marginTop: 0, fontSize: 20 }}>Mark new bin on map</h2>
                  <p className="small" style={{ marginTop: 0, marginBottom: 14 }}>
                    Click anywhere on the map to auto-fill latitude and longitude.
                  </p>
                  <div className="form-group">
                    <label>Bin name</label>
                    <input
                      placeholder="e.g. HSR Sector 2 Park Bin"
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      required
                    />
                  </div>
                  <div className="form-row">
                    <div className="form-group">
                      <label>Ward</label>
                      <input
                        list="admin-ward-options"
                        placeholder="Enter or select ward"
                        value={newWard}
                        onChange={(e) => setNewWard(e.target.value)}
                        required
                      />
                    </div>
                    <div className="form-group">
                      <label>Status</label>
                      <select
                        value={newStatus}
                        onChange={(e) => setNewStatus(e.target.value as BinStatus)}
                      >
                        <option value="active">Active</option>
                        <option value="needs_pickup">Needs pickup</option>
                        <option value="maintenance">Maintenance</option>
                      </select>
                    </div>
                  </div>
                  <div className="form-group">
                    <label>Address / landmark</label>
                    <input
                      placeholder="Street or intersection"
                      value={newAddress}
                      onChange={(e) => setNewAddress(e.target.value)}
                      required
                    />
                  </div>
                  <div className="form-row">
                    <div className="form-group">
                      <label>Latitude</label>
                      <input
                        className="mono-num"
                        value={newLat}
                        onChange={(e) => setNewLat(e.target.value)}
                        required
                      />
                    </div>
                    <div className="form-group">
                      <label>Longitude</label>
                      <input
                        className="mono-num"
                        value={newLng}
                        onChange={(e) => setNewLng(e.target.value)}
                        required
                      />
                    </div>
                  </div>
                  <div className="form-group">
                    <div className="fill-live-banner">
                      <label style={{ margin: 0 }}>Initial fill level</label>
                      <span className="tag">
                        <span className="mono-num">{newFill}%</span>
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={newFill}
                      onChange={(e) => setNewFill(Number(e.target.value))}
                    />
                  </div>
                  <div className="form-group">
                    <label>Accepted waste types</label>
                    <input
                      value={newWasteTypes}
                      onChange={(e) => setNewWasteTypes(e.target.value)}
                    />
                  </div>
                  <button type="submit" className="btn">
                    <Plus size={16} />
                    <span>Mark bin on map</span>
                  </button>
                </form>
              )}
            </div>
          </div>

          <div className="section" style={{ paddingTop: 28 }}>
            <div className="admin-panel-head" style={{ flexWrap: "wrap" }}>
              <h2 style={{ margin: 0 }}>All e-waste bins ({filteredBins.length})</h2>
              <input
                className="field"
                placeholder="Filter bins by name or ward…"
                value={binSearch}
                onChange={(e) => setBinSearch(e.target.value)}
              />
            </div>
            <div className="card" style={{ overflowX: "auto" }}>
              {filteredBins.length === 0 ? (
                <p className="muted" style={{ margin: 0 }}>
                  {bins.length === 0
                    ? "No bins marked yet. Click anywhere on the map above or fill out the form to add your first e-waste bin."
                    : "No bins match this filter."}
                </p>
              ) : (
                <table className="table">
                  <thead>
                    <tr>
                      <th>Bin</th>
                      <th>Ward</th>
                      <th>Fill</th>
                      <th>Status</th>
                      <th>Quick actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredBins.map((b) => (
                      <tr
                        key={b.id}
                        className={selectedBinId === b.id ? "leaderboard-row-self" : undefined}
                      >
                        <td>
                          <b>{b.name}</b>
                          <div className="small">{b.address}</div>
                        </td>
                        <td>{b.wardName}</td>
                        <td className="mono-num">
                          <b>{b.fill}%</b>
                        </td>
                        <td>
                          <span
                            className={`tag ${
                              b.status === "needs_pickup" || b.fill >= 80
                                ? "red"
                                : b.fill >= 50
                                  ? "yellow"
                                  : ""
                            }`}
                          >
                            {b.status === "needs_pickup"
                              ? "Needs pickup"
                              : b.status === "maintenance"
                                ? "Maintenance"
                                : "Active"}
                          </span>
                        </td>
                        <td>
                          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                            <button
                              type="button"
                              className="preset-btn"
                              onClick={() => handleQuickFillUpdate(b, 0)}
                            >
                              Empty (0%)
                            </button>
                            <button
                              type="button"
                              className="preset-btn"
                              onClick={() => handleQuickFillUpdate(b, 100)}
                            >
                              Full (100%)
                            </button>
                            <button
                              type="button"
                              className="preset-btn"
                              onClick={() => selectBinForEdit(b)}
                            >
                              Edit
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </section>
      )}

      {activeTab === "wards" && (
        <section key="tab-wards" className="admin-map-layout panel-switch">
          <div className="card" style={{ overflowX: "auto" }}>
            <h2 style={{ marginTop: 0 }}>Registered Bengaluru wards ({wards.length})</h2>
            {wards.length === 0 ? (
              <p className="muted" style={{ margin: 0 }}>
                No wards added yet. Use the form on the right to register Bengaluru wards.
              </p>
            ) : (
              <table className="table">
                <thead>
                  <tr>
                    <th>Ward</th>
                    <th>Corporation</th>
                    <th>Bins / Centres</th>
                    <th>Avg fill</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {wards.map((w) => (
                    <tr key={w.id}>
                      <td>
                        <b>{w.name}</b>
                        <div className="small">{w.area}</div>
                      </td>
                      <td>{w.corporation}</td>
                      <td className="mono-num">
                        {w.bins} bins · {w.centres} centres
                      </td>
                      <td className="mono-num">
                        <b>{w.fill}%</b>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="preset-btn"
                          onClick={() => handleDeleteWard(w.id, w.name)}
                        >
                          Remove
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          <form className="card" onSubmit={handleCreateWard} style={{ alignSelf: "start" }}>
            <h2 style={{ marginTop: 0, fontSize: 20 }}>Add Bengaluru ward</h2>
            <div className="form-group">
              <label htmlFor="ward-form-name">Ward name</label>
              <input
                id="ward-form-name"
                value={wardFormName}
                onChange={(e) => setWardFormName(e.target.value)}
                placeholder="e.g. Indiranagar"
                required
              />
            </div>
            <div className="form-group">
              <label htmlFor="ward-form-corp">Municipal corporation</label>
              <input
                id="ward-form-corp"
                value={wardFormCorp}
                onChange={(e) => setWardFormCorp(e.target.value)}
                placeholder="e.g. BBMP East"
                required
              />
            </div>
            <div className="form-group">
              <label htmlFor="ward-form-area">Locality / zone details</label>
              <input
                id="ward-form-area"
                value={wardFormArea}
                onChange={(e) => setWardFormArea(e.target.value)}
                placeholder="e.g. 100 Feet Road & HAL 2nd Stage"
                required
              />
            </div>
            <button type="submit" className="btn">
              <Plus size={16} />
              <span>Register ward</span>
            </button>
          </form>
        </section>
      )}

      {activeTab === "reports" && (
        <section key="tab-reports" className="card panel-switch" style={{ overflowX: "auto" }}>
          <div className="admin-panel-head" style={{ flexWrap: "wrap" }}>
            <h2 style={{ margin: 0 }}>Community bin fill reports</h2>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {(["all", "pending", "verified", "resolved"] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  className={`preset-btn ${reportFilter === status ? "active" : ""}`}
                  onClick={() => setReportFilter(status)}
                >
                  {status.charAt(0).toUpperCase() + status.slice(1)}
                </button>
              ))}
            </div>
          </div>
          <div key={reportFilter} className="panel-switch">
          {filteredReports.length === 0 ? (
            <p className="muted">No bin reports matching this filter.</p>
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>Ward &amp; Bin</th>
                  <th>Reported fill</th>
                  <th>Waste &amp; notes</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredReports.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <b>{r.binLocation}</b>
                      <div className="small">
                        {r.wardName} · {r.reporterEmail || "Resident"}
                      </div>
                    </td>
                    <td className="mono-num">
                      <b>{r.reportedFill}%</b>
                    </td>
                    <td>
                      <div>{r.wasteType}</div>
                      {r.notes && <div className="small">{r.notes}</div>}
                      {r.photoDataUrl && (
                        <img
                          src={r.photoDataUrl}
                          alt="Reported bin"
                          style={{
                            marginTop: 6,
                            width: 72,
                            height: 48,
                            objectFit: "cover",
                            borderRadius: 6,
                          }}
                        />
                      )}
                    </td>
                    <td>
                      <span
                        className={`tag ${
                          r.reviewStatus === "pending" ? "yellow" : ""
                        }`}
                      >
                        {r.reviewStatus}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                        <button
                          type="button"
                          className="preset-btn"
                          onClick={() => handleReportAction(r, "verified", true)}
                        >
                          Apply fill &amp; verify
                        </button>
                        <button
                          type="button"
                          className="preset-btn"
                          onClick={() => handleReportAction(r, "resolved", false)}
                        >
                          Mark resolved
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          </div>
        </section>
      )}

      {activeTab === "pickups" && (
        <section key="tab-pickups" className="card panel-switch" style={{ overflowX: "auto" }}>
          <div className="admin-panel-head" style={{ flexWrap: "wrap" }}>
            <h2 style={{ margin: 0 }}>Resident pickup bookings</h2>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {(["all", "pending", "scheduled", "completed", "cancelled"] as const).map(
                (status) => (
                  <button
                    key={status}
                    type="button"
                    className={`preset-btn ${pickupFilter === status ? "active" : ""}`}
                    onClick={() => setPickupFilter(status)}
                  >
                    {status.charAt(0).toUpperCase() + status.slice(1)}
                  </button>
                )
              )}
            </div>
          </div>
          <div key={pickupFilter} className="panel-switch">
          {filteredPickups.length === 0 ? (
            <p className="muted">No pickup bookings matching this filter.</p>
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>Resident</th>
                  <th>Location &amp; Ward</th>
                  <th>Category &amp; Date</th>
                  <th>Status</th>
                  <th>Update status</th>
                </tr>
              </thead>
              <tbody>
                {filteredPickups.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <b>{p.residentName}</b>
                      <div className="small">{p.phone}</div>
                    </td>
                    <td>
                      <div>{p.address}</div>
                      <div className="small">{p.wardName}</div>
                    </td>
                    <td>
                      <div>{p.wasteCategory}</div>
                      <div className="small mono-num">Preferred: {p.preferredDate}</div>
                    </td>
                    <td>
                      <span
                        className={`tag ${
                          p.status === "pending"
                            ? "yellow"
                            : p.status === "cancelled"
                              ? "red"
                              : ""
                        }`}
                      >
                        {p.status}
                      </span>
                    </td>
                    <td>
                      <select
                        className="field"
                        style={{ minWidth: 140, padding: "8px 10px" }}
                        value={p.status}
                        onChange={(e) =>
                          handlePickupChange(p.id, e.target.value as PickupStatus)
                        }
                      >
                        <option value="pending">Pending</option>
                        <option value="scheduled">Scheduled</option>
                        <option value="completed">Completed</option>
                        <option value="cancelled">Cancelled</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          </div>
        </section>
      )}

      {activeTab === "centres" && (
        <section key="tab-centres" className="admin-map-layout panel-switch">
          <div className="card" style={{ overflowX: "auto" }}>
            <h2 style={{ marginTop: 0 }}>Collection centres ({centres.length})</h2>
            {centres.length === 0 ? (
              <p className="muted" style={{ margin: 0 }}>
                No collection centres added yet. Use the form on the right to add an authorized
                recycler or drop-off point.
              </p>
            ) : (
              <table className="table">
                <thead>
                  <tr>
                    <th>Centre</th>
                    <th>Type</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {centres.map((c) => (
                    <tr key={c.id}>
                      <td>
                        <b>{c.name}</b>
                        <div className="small">{c.address}</div>
                      </td>
                      <td>{c.type}</td>
                      <td>
                        <span className={`tag ${c.verified ? "" : "yellow"}`}>
                          {c.verified ? "Verified" : "Unverified"}
                        </span>
                      </td>
                      <td>
                        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                          <button
                            type="button"
                            className="preset-btn"
                            onClick={() => handleToggleCentre(c.id, c.name, c.verified)}
                          >
                            {c.verified ? "Unverify" : "Mark verified"}
                          </button>
                          <button
                            type="button"
                            className="preset-btn"
                            onClick={() => handleDeleteCentre(c.id, c.name)}
                          >
                            Remove
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          <form className="card" onSubmit={handleAddCentre} style={{ alignSelf: "start" }}>
            <h2 style={{ marginTop: 0, fontSize: 20 }}>Add collection centre</h2>
            <div className="form-group">
              <label>Centre name</label>
              <input
                value={centreName}
                onChange={(e) => setCentreName(e.target.value)}
                placeholder="e.g. KSPCB Authorized Recycler"
                required
              />
            </div>
            <div className="form-group">
              <label>Address (include ward name to link ward counts)</label>
              <input
                value={centreAddress}
                onChange={(e) => setCentreAddress(e.target.value)}
                placeholder="Street, Ward, Bengaluru"
                required
              />
            </div>
            <div className="form-group">
              <label>Type</label>
              <select value={centreType} onChange={(e) => setCentreType(e.target.value)}>
                <option>Authorized recycler</option>
                <option>Collection point</option>
                <option>Municipal drop-off</option>
              </select>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label>Latitude</label>
                <input
                  className="mono-num"
                  value={centreLat}
                  onChange={(e) => setCentreLat(e.target.value)}
                  required
                />
              </div>
              <div className="form-group">
                <label>Longitude</label>
                <input
                  className="mono-num"
                  value={centreLng}
                  onChange={(e) => setCentreLng(e.target.value)}
                  required
                />
              </div>
            </div>
            <label className="auth-checkbox" style={{ marginBottom: 14 }}>
              <input
                type="checkbox"
                checked={centreVerified}
                onChange={(e) => setCentreVerified(e.target.checked)}
              />
              <span>Mark as verified collection centre</span>
            </label>
            <button type="submit" className="btn">
              <Plus size={16} />
              <span>Add collection centre</span>
            </button>
          </form>
        </section>
      )}
    </div>
  );
}
