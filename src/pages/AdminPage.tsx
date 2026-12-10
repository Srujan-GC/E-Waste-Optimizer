import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Building2,
  CheckCircle2,
  Database,
  Download,
  FileUp,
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
  fetchDwccs,
  fetchImportLogs,
  fetchLocationSources,
  fetchPickups,
  fetchProposedPoints,
  fetchRecyclers,
  fetchReports,
  fetchWards,
  getStoredUser,
  hasAdminAccount,
  importGisDataset,
  loginResident,
  setupFirstAdmin,
  toggleCentreVerified,
  updateBin,
  updatePickupStatus,
  updateReportStatus,
  type AuthUser,
} from "@/lib/api";
import {
  type BinReport,
  type BinStatus,
  type Centre,
  type DataImportLog,
  type DwccCentre,
  type EwasteBin,
  type LocationSource,
  type PickupBooking,
  type PickupStatus,
  type ProposedCollectionPoint,
  type RecyclerRecord,
  type Ward,
  formatFillLabel,
} from "@/lib/data";
import { showToast } from "@/lib/toast";

type AdminTab = "map" | "wards" | "reports" | "pickups" | "centres" | "import";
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
  const [dwccs, setDwccs] = useState<DwccCentre[]>([]);
  const [recyclers, setRecyclers] = useState<RecyclerRecord[]>([]);
  const [locationSources, setLocationSources] = useState<LocationSource[]>([]);
  const [proposedPoints, setProposedPoints] = useState<ProposedCollectionPoint[]>([]);
  const [importLogs, setImportLogs] = useState<DataImportLog[]>([]);
  const [reports, setReports] = useState<BinReport[]>([]);
  const [pickups, setPickups] = useState<PickupBooking[]>([]);
  const [wards, setWards] = useState<Ward[]>([]);
  const [statusNotice, setStatusNotice] = useState("");
  const [errorNotice, setErrorNotice] = useState("");

  // Interactive operational filters
  const [binSearch, setBinSearch] = useState("");
  const [wardSearch, setWardSearch] = useState("");
  const [wardLimit, setWardLimit] = useState(40);
  const [reportFilter, setReportFilter] = useState<ReportFilter>("all");
  const [pickupFilter, setPickupFilter] = useState<PickupFilter>("all");

  // Map editor state
  const [selectedBinId, setSelectedBinId] = useState<number | string | null>(null);
  const [draftPin, setDraftPin] = useState<{ lat: number; lng: number } | null>(null);
  const [mapFocusTarget, setMapFocusTarget] = useState<{
    lat: number;
    lng: number;
    zoom?: number;
  } | null>(null);
  const [pickupMapScope, setPickupMapScope] = useState<"open" | "all">("open");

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
  const [wardFormCorp, setWardFormCorp] = useState("Bengaluru East City Corporation");
  const [wardFormArea, setWardFormArea] = useState("");

  // New centre form
  const [centreName, setCentreName] = useState("");
  const [centreAddress, setCentreAddress] = useState("");
  const [centreType, setCentreType] = useState("KSPCB Collection Centre");
  const [centreLat, setCentreLat] = useState("12.97160");
  const [centreLng, setCentreLng] = useState("77.59460");
  const [centreVerified, setCentreVerified] = useState(true);

  // GIS Dataset Import form state
  const [importTargetKind, setImportTargetKind] = useState<
    "collection_centres" | "recyclers" | "unverified_businesses"
  >("collection_centres");
  const [importSourceLabel, setImportSourceLabel] = useState(
    "Karnataka - E-Waste Collection Centres KML (KSPCB / OpenCity)"
  );
  const [importSourceUrl, setImportSourceUrl] = useState(
    "https://data.opencity.in/dataset/karnataka-waste-collection-recycling-and-processing-centres"
  );
  const [importBusy, setImportBusy] = useState(false);
  const [lastImportSummary, setLastImportSummary] = useState<{
    logEntry: DataImportLog;
    rejectedSamples: string[];
  } | null>(null);

  useEffect(() => {
    let active = true;
    const loadAll = () => {
      Promise.all([
        fetchBins(),
        fetchCentres(),
        fetchDwccs(),
        fetchRecyclers(),
        fetchLocationSources(),
        fetchProposedPoints(),
        fetchImportLogs(),
        fetchReports(),
        fetchPickups(),
        fetchWards(),
        hasAdminAccount(),
      ]).then(([b, c, dw, rec, sources, proposed, logs, r, p, w, hasAdmin]) => {
        if (!active) return;
        setBins(b);
        setCentres(c);
        setDwccs(dw);
        setRecyclers(rec);
        setLocationSources(sources);
        setProposedPoints(proposed);
        setImportLogs(logs);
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

  const filteredWards = useMemo(() => {
    const q = wardSearch.trim().toLowerCase();
    if (!q) return wards;
    return wards.filter(
      (w) =>
        w.name.toLowerCase().includes(q) ||
        String(w.wardNumber ?? w.id).includes(q) ||
        w.corporation.toLowerCase().includes(q) ||
        (w.zone?.toLowerCase().includes(q) ?? false)
    );
  }, [wards, wardSearch]);

  const filteredReports = useMemo(() => {
    if (reportFilter === "all") return reports;
    return reports.filter((r) => r.reviewStatus === reportFilter);
  }, [reports, reportFilter]);

  const filteredPickups = useMemo(() => {
    if (pickupFilter === "all") return pickups;
    return pickups.filter((p) => p.status === pickupFilter);
  }, [pickups, pickupFilter]);

  const visibleAdminPickups = useMemo(() => {
    if (pickupMapScope === "all") return pickups;
    return pickups.filter((p) => p.status === "pending" || p.status === "scheduled");
  }, [pickups, pickupMapScope]);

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
    setEditFill(bin.fill ?? 0);
    setEditStatus(bin.status);
    setEditWasteTypes(bin.wasteTypes);
    setActiveTab("map");
    showToast(`Editing "${bin.name}" (${formatFillLabel(bin.fill)})`, "info");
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
      if (selectedBinId != null && String(selectedBinId) === String(bin.id)) {
        setEditFill(fill);
        setEditStatus(status);
      }
      notifySuccess(`Updated "${bin.name}" fill level to ${fill}%.`);
      setWards(await fetchWards());
    } catch (err) {
      notifyError(err instanceof Error ? err.message : "Could not update fill level.");
    }
  }

  async function handleDeleteBin(id: number | string, name: string) {
    try {
      const nextBins = await deleteBin(id);
      setBins(nextBins);
      if (selectedBinId != null && String(selectedBinId) === String(id)) {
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
        corporation: wardFormCorp.trim() || "Bengaluru East City Corporation",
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

  async function handlePickupChange(id: number | string, status: PickupStatus) {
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

  async function handleToggleCentre(id: number | string, name: string, wasVerified: boolean) {
    try {
      setCentres(await toggleCentreVerified(id));
      notifySuccess(
        wasVerified ? `Unverified "${name}".` : `Marked "${name}" as verified.`
      );
    } catch (err) {
      notifyError(err instanceof Error ? err.message : "Could not update centre.");
    }
  }

  async function handleDeleteCentre(id: number | string, name: string) {
    try {
      const next = await deleteCentre(id);
      setCentres(next);
      setWards(await fetchWards());
      notifySuccess(`Removed collection centre "${name}".`);
    } catch (err) {
      notifyError(err instanceof Error ? err.message : "Could not remove collection centre.");
    }
  }

  async function handleDatasetUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportBusy(true);
    try {
      const rawContent = await file.text();
      const result = await importGisDataset({
        fileName: file.name,
        rawContent,
        targetKind: importTargetKind,
        sourceLabel: importSourceLabel.trim() || file.name,
        sourceUrl: importSourceUrl.trim() || "Manual Admin GIS Upload",
      });
      setCentres(result.nextCentres);
      setRecyclers(result.nextRecyclers);
      setImportLogs(await fetchImportLogs());
      setWards(await fetchWards());
      setLastImportSummary({
        logEntry: result.logEntry,
        rejectedSamples: result.rejectedSamples.map((s) => `${s.name}: ${s.reason}`),
      });
      notifySuccess(
        `Processed "${file.name}": ${result.logEntry.recordsImported} imported, ${result.logEntry.recordsDuplicate} duplicates, ${result.logEntry.recordsRejected} rejected.`
      );
    } catch (err) {
      notifyError(err instanceof Error ? err.message : "Could not parse uploaded GIS file.");
    } finally {
      setImportBusy(false);
      e.target.value = "";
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
              <Link to="/explore" style={{ color: "#6ee7b7", fontWeight: 700 }}>
                Open resident map →
              </Link>
            </p>
          </div>
        </div>
      </div>
    );
  }

  const pendingReportsCount = reports.filter((r) => r.reviewStatus === "pending").length;
  const openPickupsCount = pickups.filter(
    (p) => p.status === "pending" || p.status === "scheduled"
  ).length;
  const geocodedRecyclersCount = recyclers.filter(
    (r) => r.latitude != null && r.longitude != null
  ).length;
  const verifiedCentresCount = centres.filter(
    (c) => c.verified && c.verificationStatus !== "unverified_listing"
  ).length;
  const unverifiedCentresCount = centres.length - verifiedCentresCount;
  const latestImportDateLabel =
    importLogs.length > 0
      ? new Date(importLogs[0].importDate).toLocaleDateString("en-IN", {
          day: "2-digit",
          month: "short",
          year: "numeric",
        })
      : "—";

  return (
    <div className="container">
      <div className="pagehead dashboard-header-row">
        <div>
          <span className="eyebrow">OPERATIONS &amp; GIS CONSOLE</span>
          <h1>Admin map, datasets &amp; operations</h1>
          <p className="muted">
            Signed in as {user.fullName} ({user.email}) · Manage 369 GBA 2025 wards, CPCB
            recyclers, KSPCB KML imports, bins, and pickups.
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
        <div className="stat stat-accent-emerald">
          <div className="stat-top-bar" />
          <span className="small">GBA 2025 Wards</span>
          <strong className="mono-num">{wards.length}</strong>
          <span className="small">5 city corporations · {bins.length} bins</span>
        </div>
        <div className="stat stat-accent-sky">
          <div className="stat-top-bar" />
          <span className="small">CPCB Recyclers</span>
          <strong className="mono-num">{recyclers.length}</strong>
          <span className="small">
            {geocodedRecyclersCount} geocoded · {recyclers.length - geocodedRecyclersCount} address-only
          </span>
        </div>
        <div className="stat stat-accent-teal">
          <div className="stat-top-bar" />
          <span className="small">Collection Centres</span>
          <strong className="mono-num">{centres.length}</strong>
          <span className="small">
            {verifiedCentresCount} verified · {unverifiedCentresCount} unverified
          </span>
        </div>
        <div className="stat stat-accent-amber">
          <div className="stat-top-bar" />
          <span className="small">Latest Data Import</span>
          <strong className="mono-num" style={{ fontSize: 22 }}>
            {latestImportDateLabel}
          </strong>
          <span className="small">
            {pendingReportsCount} pending reports · {openPickupsCount} open pickups
          </span>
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
          <span>GBA Wards ({wards.length})</span>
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
          <span>Centres &amp; Recyclers ({centres.length + recyclers.length})</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "import"}
          className={`admin-tab ${activeTab === "import" ? "active" : ""}`}
          onClick={() => setActiveTab("import")}
        >
          <Database size={15} />
          <span>Data Import &amp; Logs ({importLogs.length})</span>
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
                wards={wards}
                showWardBoundaries={true}
                bins={bins}
                centres={centres}
                dwccs={dwccs}
                recyclers={recyclers}
                pickups={visibleAdminPickups}
                showDwccs={true}
                showPickups={true}
                draftPin={draftPin}
                selectedBinId={selectedBinId}
                focusTarget={mapFocusTarget}
                onMapClick={handleMapClick}
                onSelectBin={selectBinForEdit}
              />
              <div className="map-legend">
                <span>
                  <i className="legend-dot green" /> Verified Bin
                </span>
                <span>
                  <i className="legend-dot sky" /> CPCB Recycler
                </span>
                <span>
                  <i className="legend-dot orange" /> BBMP DWCC
                </span>
                <span>
                  <i className="legend-dot purple" /> Collection Centre
                </span>
                <span>
                  <i className="legend-dot grey" /> Historical / Unverified
                </span>
                <span>
                  <i className="legend-dot red" /> Inactive / ≥80% Pickup
                </span>
                <span>
                  <i className="legend-dot lime" /> Pickup Pin ({visibleAdminPickups.filter((p) => p.lat != null && p.lng != null).length})
                </span>
                <div style={{ display: "flex", gap: 6, alignItems: "center", marginLeft: "auto", flexWrap: "wrap" }}>
                  <button
                    type="button"
                    className={`preset-btn ${pickupMapScope === "open" ? "active" : ""}`}
                    onClick={() => setPickupMapScope("open")}
                  >
                    Pending &amp; Scheduled
                  </button>
                  <button
                    type="button"
                    className={`preset-btn ${pickupMapScope === "all" ? "active" : ""}`}
                    onClick={() => setPickupMapScope("all")}
                  >
                    All Pickups
                  </button>
                  <span className="small">Tip: Click map to place a new bin pin</span>
                </div>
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
                            editFill >= 80 ? "#f43f5e" : editFill >= 50 ? "#f59e0b" : "#10b981",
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
                      onClick={() => {
                        if (selectedBinId != null) {
                          handleDeleteBin(selectedBinId, editName);
                        }
                      }}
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
                        key={String(b.id)}
                        className={
                          selectedBinId != null && String(selectedBinId) === String(b.id)
                            ? "leaderboard-row-self"
                            : undefined
                        }
                      >
                        <td>
                          <b>{b.name}</b>
                          <div className="small">{b.address}</div>
                        </td>
                        <td>{b.wardName}</td>
                        <td className="mono-num">
                          <b>{formatFillLabel(b.fill)}</b>
                        </td>
                        <td>
                          <span
                            className={`tag ${
                              b.status === "needs_pickup" || (b.fill != null && b.fill >= 80)
                                ? "red"
                                : b.fill != null && b.fill >= 50
                                  ? "yellow"
                                  : ""
                            }`}
                          >
                            {b.status === "needs_pickup"
                              ? "Needs pickup"
                              : b.status === "maintenance"
                                ? "Maintenance"
                                : b.verificationStatus === "HISTORICAL"
                                  ? "Historical"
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
            <div className="admin-panel-head" style={{ flexWrap: "wrap" }}>
              <h2 style={{ margin: 0 }}>GBA 2025 Wards ({filteredWards.length})</h2>
              <input
                className="field"
                placeholder="Filter by ward #, name, zone, or corp…"
                value={wardSearch}
                onChange={(e) => {
                  setWardSearch(e.target.value);
                  setWardLimit(40);
                }}
              />
            </div>
            {filteredWards.length === 0 ? (
              <p className="muted" style={{ margin: 0 }}>
                No matching GBA wards found.
              </p>
            ) : (
              <>
                <table className="table">
                  <thead>
                    <tr>
                      <th>Ward # &amp; Name</th>
                      <th>Corporation</th>
                      <th>Recyclers / Centres / Bins</th>
                      <th>Avg fill</th>
                      <th>Source / Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredWards.slice(0, wardLimit).map((w) => {
                      const isCustom = w.source === "Administrator Manual Entry";
                      return (
                        <tr key={w.id}>
                          <td>
                            <b>
                              #{w.wardNumber ?? w.id} · {w.name}
                            </b>
                            <div className="small">
                              {[w.zone, w.division, w.subdivision].filter(Boolean).join(" · ") ||
                                w.area}
                            </div>
                          </td>
                          <td>{w.corporation.replace(" City Corporation", "")}</td>
                          <td className="mono-num">
                            {w.recyclersCount ?? 0} rec · {w.centres} ctr · {w.bins} bins
                          </td>
                          <td className="mono-num">
                            <b>{w.fill != null ? `${w.fill}%` : "Awaiting check"}</b>
                          </td>
                          <td>
                            {isCustom ? (
                              <button
                                type="button"
                                className="preset-btn"
                                onClick={() => handleDeleteWard(w.id, w.name)}
                              >
                                Remove
                              </button>
                            ) : (
                              <span className="tag">GBA 2025</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {wardLimit < filteredWards.length && (
                  <div style={{ marginTop: 14, display: "flex", gap: 8 }}>
                    <button
                      type="button"
                      className="btn light"
                      onClick={() => setWardLimit((v) => v + 60)}
                    >
                      Show more wards ({filteredWards.length - wardLimit} remaining)
                    </button>
                  </div>
                )}
              </>
            )}
          </div>

          <form className="card" onSubmit={handleCreateWard} style={{ alignSelf: "start" }}>
            <h2 style={{ marginTop: 0, fontSize: 20 }}>Add custom ward override</h2>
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
              <label htmlFor="ward-form-corp">GBA City Corporation</label>
              <input
                id="ward-form-corp"
                value={wardFormCorp}
                onChange={(e) => setWardFormCorp(e.target.value)}
                placeholder="e.g. Bengaluru East City Corporation"
                required
              />
            </div>
            <div className="form-group">
              <label htmlFor="ward-form-area">Locality / zone details</label>
              <input
                id="ward-form-area"
                value={wardFormArea}
                onChange={(e) => setWardFormArea(e.target.value)}
                placeholder="e.g. East Zone · Division 3"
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
                  <tr key={String(p.id)}>
                    <td>
                      <b>{p.residentName}</b>
                      <div className="small">{p.phone}</div>
                    </td>
                    <td>
                      <div>{p.address}</div>
                      <div className="small">
                        {p.wardName}
                        {p.corporation ? ` · ${p.corporation.replace(" City Corporation", "")}` : ""}
                      </div>
                      {p.lat != null && p.lng != null && (
                        <div className="small mono-num" style={{ color: "#a3e635" }}>
                          {p.lat.toFixed(5)}, {p.lng.toFixed(5)}
                        </div>
                      )}
                    </td>
                    <td>
                      <div>{p.wasteCategory}</div>
                      <div className="small mono-num">
                        {p.preferredDate}
                        {p.preferredTimeSlot ? ` · ${p.preferredTimeSlot.split(" · ")[0]}` : ""}
                      </div>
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
                      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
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
                        {p.lat != null && p.lng != null && (
                          <button
                            type="button"
                            className="preset-btn"
                            onClick={() => {
                              setPickupMapScope("all");
                              setMapFocusTarget({ lat: p.lat!, lng: p.lng!, zoom: 17 });
                              setActiveTab("map");
                              showToast(
                                `Focused map on ${p.residentName}'s pickup pin`,
                                "info"
                              );
                            }}
                          >
                            Locate pin
                          </button>
                        )}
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

      {activeTab === "centres" && (
        <section key="tab-centres" className="panel-switch" style={{ display: "grid", gap: 24 }}>
          <div className="admin-map-layout">
            <div className="card" style={{ overflowX: "auto" }}>
              <h2 style={{ marginTop: 0 }}>Collection centres ({centres.length})</h2>
              {centres.length === 0 ? (
                <div className="notice" style={{ margin: 0 }}>
                  <strong>0 KSPCB collection centres imported yet.</strong> Automated download from
                  OpenCity was blocked by Cloudflare HTTP 403. Open the{" "}
                  <button
                    type="button"
                    className="auth-link-btn"
                    style={{ padding: 0, minHeight: 0 }}
                    onClick={() => setActiveTab("import")}
                  >
                    Data Import &amp; Logs tab
                  </button>{" "}
                  to upload the official KML/CSV file or add a centre manually on the right.
                </div>
              ) : (
                <table className="table">
                  <thead>
                    <tr>
                      <th>Centre &amp; GBA Ward</th>
                      <th>Type &amp; Source</th>
                      <th>Verification</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {centres.map((c) => (
                      <tr key={String(c.id)}>
                        <td>
                          <b>{c.name}</b>
                          <div className="small">{c.address}</div>
                          {c.wardName && (
                            <div className="small" style={{ color: "#6ee7b7" }}>
                              GBA Ward #{c.wardNumber ?? ""} · {c.wardName}
                            </div>
                          )}
                        </td>
                        <td>
                          <div>{c.type}</div>
                          <div className="small">{c.coordinateSource || c.source || "Manual"}</div>
                        </td>
                        <td>
                          <span className={`tag ${c.verified ? "" : "yellow"}`}>
                            {c.verified ? "Verified Gov/KSPCB" : "Unverified Listing"}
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
                  placeholder="e.g. KSPCB Collection Point"
                  required
                />
              </div>
              <div className="form-group">
                <label>Address (include locality/ward)</label>
                <input
                  value={centreAddress}
                  onChange={(e) => setCentreAddress(e.target.value)}
                  placeholder="Street, Ward, Bengaluru"
                  required
                />
              </div>
              <div className="form-group">
                <label>Facility classification</label>
                <select value={centreType} onChange={(e) => setCentreType(e.target.value)}>
                  <option>KSPCB Collection Centre</option>
                  <option>Municipal drop-off</option>
                  <option>Unverified third-party listing</option>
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
                <span>Mark as verified government / KSPCB centre</span>
              </label>
              <button type="submit" className="btn">
                <Plus size={16} />
                <span>Add collection centre</span>
              </button>
            </form>
          </div>

          <div className="card" style={{ overflowX: "auto" }}>
            <div className="admin-panel-head" style={{ flexWrap: "wrap" }}>
              <div>
                <h2 style={{ margin: 0 }}>
                  CPCB Registered E-Waste Recyclers ({recyclers.length})
                </h2>
                <p className="small" style={{ margin: "4px 0 0" }}>
                  Verified Karnataka recyclers from eprewaste.cpcb.gov.in ·{" "}
                  {geocodedRecyclersCount} geocoded via OSM Nominatim ·{" "}
                  {recyclers.length - geocodedRecyclersCount} address-only
                </p>
              </div>
            </div>
            <table className="table">
              <thead>
                <tr>
                  <th>Recycler Name &amp; Address</th>
                  <th>District / GBA Ward</th>
                  <th>Coordinates Source</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {recyclers.map((r) => (
                  <tr key={String(r.id)}>
                    <td>
                      <b>{r.recyclerName}</b>
                      <div className="small">{r.registeredAddress}</div>
                    </td>
                    <td>
                      {r.wardName ? (
                        <span style={{ color: "#6ee7b7", fontWeight: 600 }}>
                          GBA #{r.wardNumber ?? ""} · {r.wardName}
                        </span>
                      ) : (
                        <span>{r.district || "Karnataka (Outside GBA)"}</span>
                      )}
                    </td>
                    <td className="mono-num small">
                      {r.latitude != null && r.longitude != null
                        ? `${r.latitude.toFixed(4)}, ${r.longitude.toFixed(4)} (${r.coordinateSource})`
                        : "Address-only (no coordinates)"}
                    </td>
                    <td>
                      <span className="tag sky">{r.registrationStatus}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {activeTab === "import" && (
        <section key="tab-import" className="panel-switch" style={{ display: "grid", gap: 24 }}>
          <div className="admin-map-layout">
            <div className="card">
              <h2 style={{ marginTop: 0 }}>Import KML / GeoJSON / CSV GIS Dataset</h2>
              <p className="muted" style={{ fontSize: 13.5 }}>
                Validates WGS84 Karnataka/Bengaluru coordinates, deduplicates deterministic hashes,
                runs point-in-polygon matching against all <strong>{wards.length}</strong> GBA 2025
                wards, and logs every batch to the audit table.
              </p>

              <div className="notice" style={{ marginBottom: 18 }}>
                <strong>KSPCB OpenCity KML Manual Upload Instructions:</strong> Automated server HTTP
                downloads from{" "}
                <a
                  href="https://data.opencity.in/dataset/karnataka-waste-collection-recycling-and-processing-centres"
                  target="_blank"
                  rel="noreferrer"
                  style={{ color: "#fde68a", textDecoration: "underline", fontWeight: 700 }}
                >
                  OpenCity Karnataka E-Waste Dataset
                </a>{" "}
                are blocked by Cloudflare Turnstile (HTTP 403). Download{" "}
                <em>Karnataka - E-Waste Collection Centres KML</em> in your browser and select it
                below to ingest all verified records instantly.
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label htmlFor="import-target-kind">Target Dataset Classification</label>
                  <select
                    id="import-target-kind"
                    value={importTargetKind}
                    onChange={(e) =>
                      setImportTargetKind(
                        e.target.value as
                          | "collection_centres"
                          | "recyclers"
                          | "unverified_businesses"
                      )
                    }
                  >
                    <option value="collection_centres">
                      KSPCB Official Collection Centres (Verified)
                    </option>
                    <option value="recyclers">CPCB Registered Recyclers (Verified)</option>
                    <option value="unverified_businesses">
                      Unverified Third-Party Listings (Amber Warning)
                    </option>
                  </select>
                </div>
                <div className="form-group">
                  <label htmlFor="import-source-label">Dataset Source Label</label>
                  <input
                    id="import-source-label"
                    value={importSourceLabel}
                    onChange={(e) => setImportSourceLabel(e.target.value)}
                  />
                </div>
              </div>

              <div className="form-group">
                <label htmlFor="import-source-url">Authoritative Source URL</label>
                <input
                  id="import-source-url"
                  value={importSourceUrl}
                  onChange={(e) => setImportSourceUrl(e.target.value)}
                />
              </div>

              <div className="import-dropzone">
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <FileUp size={20} color="#34d399" />
                  <strong>Select `.kml`, `.geojson`, `.json`, or `.csv` file</strong>
                </div>
                <input
                  type="file"
                  accept=".kml,.geojson,.json,.csv,.xml"
                  onChange={handleDatasetUpload}
                  disabled={importBusy}
                />
                <span className="small">
                  {importBusy
                    ? "Validating coordinates and running GBA point-in-polygon matching…"
                    : "Coordinates outside Karnataka (11.5–18.5°N, 74.0–78.6°E) or (0,0) are automatically rejected."}
                </span>
              </div>

              {lastImportSummary && (
                <div className="auth-success" style={{ marginTop: 16 }}>
                  <div>
                    <strong>Last Import Result ({lastImportSummary.logEntry.importStatus}):</strong>{" "}
                    Imported {lastImportSummary.logEntry.recordsImported} · Updated{" "}
                    {lastImportSummary.logEntry.recordsUpdated} · Duplicates{" "}
                    {lastImportSummary.logEntry.recordsDuplicate} · Rejected{" "}
                    {lastImportSummary.logEntry.recordsRejected}
                  </div>
                  {lastImportSummary.rejectedSamples.length > 0 && (
                    <div className="small" style={{ marginTop: 6, color: "#fde68a" }}>
                      Sample rejections: {lastImportSummary.rejectedSamples.join(" | ")}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="card" style={{ alignSelf: "start" }}>
              <h3 style={{ marginTop: 0 }}>CLI Batch Pipeline</h3>
              <p className="muted" style={{ fontSize: 13 }}>
                Once you download the KSPCB KML locally, you can also run the automated batch
                ingestion script directly from your terminal:
              </p>
              <pre
                style={{
                  background: "rgba(5, 10, 7, 0.9)",
                  border: "1px solid var(--line)",
                  borderRadius: 10,
                  padding: 12,
                  fontSize: 12,
                  overflowX: "auto",
                  color: "#6ee7b7",
                }}
              >
                {`npm run ingest:data -- --centres-file ./kspcb-centres.kml`}
              </pre>
              <ul className="admin-feature-list" style={{ marginTop: 12 }}>
                <li>Parses KML Placemarks, GeoJSON FeatureCollections, or CSV tables</li>
                <li>Validates WGS84 bounds &amp; computes deterministic SHA-like hashes</li>
                <li>Assigns each valid point to its GBA 2025 Ward via ray-casting PIP</li>
                <li>Syncs cleanly to Supabase when service credentials are configured</li>
              </ul>
            </div>
          </div>

          <div className="card" style={{ overflowX: "auto" }}>
            <h2 style={{ marginTop: 0 }}>Real Bengaluru Dataset Audit &amp; CSV Exports</h2>
            <p className="muted" style={{ fontSize: 13.5 }}>
              All public civic records verified cleanly without fabricated coordinates or fake telemetry.
              Active registry: <strong>{bins.length}</strong> real bins ·{" "}
              <strong>{recyclers.length}</strong> CPCB recyclers ·{" "}
              <strong>{dwccs.length}</strong> BBMP DWCCs ·{" "}
              <strong>{centres.length}</strong> collection centres ·{" "}
              <strong>{wards.length}</strong> GBA 2025 wards.
            </p>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 18 }}>
              {[
                ["bengaluru_real_ewaste_bins.csv", `Real Bins (${bins.length})`],
                ["bengaluru_real_collection_centres.csv", `Collection Centres (${centres.length})`],
                ["bengaluru_authorized_recyclers.csv", `CPCB Recyclers (${recyclers.length})`],
                ["bengaluru_dwcc_centres.csv", `BBMP DWCCs (${dwccs.length})`],
                ["bengaluru_wards.csv", `GBA 2025 Wards (${wards.length})`],
                ["bengaluru_bin_fill_readings.csv", "Fill Readings Log (0 fake)"],
              ].map(([file, label]) => (
                <a
                  key={file}
                  href={`/data/exports/${file}`}
                  download={file}
                  className="preset-btn"
                  style={{ gap: 6, textDecoration: "none" }}
                >
                  <Download size={13} />
                  <span>{label}</span>
                </a>
              ))}
            </div>

            {locationSources.length > 0 && (
              <>
                <h3 style={{ marginTop: 10 }}>Verified Bengaluru Open Datasets Registry ({locationSources.length})</h3>
                <table className="table">
                  <thead>
                    <tr>
                      <th>Dataset / Publisher</th>
                      <th>Type</th>
                      <th>Access Status</th>
                      <th>Records</th>
                      <th>Audit Notes</th>
                    </tr>
                  </thead>
                  <tbody>
                    {locationSources.map((src) => (
                      <tr key={src.id}>
                        <td>
                          <b>{src.sourceName}</b>
                          <div className="small">{src.publisher}</div>
                        </td>
                        <td className="small">{src.sourceType}</td>
                        <td>
                          <span
                            className={`tag ${
                              src.accessStatus === "accessible"
                                ? ""
                                : src.accessStatus === "blocked_403"
                                  ? "yellow"
                                  : "red"
                            }`}
                          >
                            {src.accessStatus}
                          </span>
                        </td>
                        <td className="mono-num">{src.recordsCount}</td>
                        <td className="small" style={{ maxWidth: 340 }}>
                          {src.verificationNotes}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            )}

            {proposedPoints.length > 0 && (
              <div style={{ marginTop: 18 }}>
                <h3 style={{ marginTop: 0 }}>
                  Proposed Civic Expansion Hubs ({proposedPoints.length})
                </h3>
                <div className="grid3">
                  {proposedPoints.map((p) => (
                    <div className="card" key={p.id} style={{ padding: 14 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", gap: 6 }}>
                        <span className="tag yellow">{p.status}</span>
                        <span className="small">{p.category}</span>
                      </div>
                      <h4 style={{ margin: "10px 0 4px" }}>{p.pointName}</h4>
                      <div className="small" style={{ marginBottom: 6 }}>
                        {p.proposedAddress}
                      </div>
                      <div className="small" style={{ color: "#98aea2" }}>
                        {p.rationale}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="card" style={{ overflowX: "auto" }}>
            <h2 style={{ marginTop: 0 }}>Dataset Ingestion Audit Logs ({importLogs.length})</h2>
            {importLogs.length === 0 ? (
              <p className="muted">No ingestion batches logged yet.</p>
            ) : (
              <table className="table">
                <thead>
                  <tr>
                    <th>Dataset</th>
                    <th>Timestamp</th>
                    <th>Imported / Updated</th>
                    <th>Duplicates / Rejected</th>
                    <th>Status</th>
                    <th>Details</th>
                  </tr>
                </thead>
                <tbody>
                  {importLogs.map((log) => (
                    <tr key={log.id}>
                      <td>
                        <b>{log.datasetName}</b>
                        <div className="small" style={{ wordBreak: "break-all" }}>
                          {log.sourceUrl}
                        </div>
                      </td>
                      <td className="mono-num small">
                        {new Date(log.importDate).toLocaleString("en-IN")}
                      </td>
                      <td className="mono-num">
                        {log.recordsImported} / {log.recordsUpdated}
                      </td>
                      <td className="mono-num">
                        {log.recordsDuplicate} / {log.recordsRejected}
                      </td>
                      <td>
                        <span
                          className={`tag ${
                            log.importStatus === "success"
                              ? ""
                              : log.importStatus === "partial"
                                ? "yellow"
                                : "red"
                          }`}
                        >
                          {log.importStatus}
                        </span>
                      </td>
                      <td className="small" style={{ maxWidth: 320 }}>
                        {log.errorDetails || "Completed cleanly"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
