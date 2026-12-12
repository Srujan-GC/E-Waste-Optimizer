import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Activity,
  Building2,
  ClipboardCheck,
  Database,
  Download,
  Eye,
  FileUp,
  LayoutDashboard,
  LogOut,
  MapPin,
  Plus,
  RefreshCw,
  Shield,
  Trash2,
  Truck,
  Users,
  X,
} from "lucide-react";
import MapLoader from "@/components/MapLoader";
import { useAuth } from "@/components/AuthContext";
import {
  type AdminAuditLogEntry,
  type AdminOverviewStats,
  type AdminUserSummary,
  DATA_CHANGE_EVENT,
  createBin,
  createCentre,
  createWard,
  deleteBin,
  deleteCentre,
  deleteWard,
  fetchAdminAuditLogs,
  fetchAdminOverview,
  fetchAdminPickups,
  fetchAdminReports,
  fetchAdminUsers,
  fetchBins,
  fetchCentres,
  fetchDwccs,
  fetchImportLogs,
  fetchLocationSources,
  fetchProposedPoints,
  fetchRecyclers,
  fetchWards,
  importGisDataset,
  toggleCentreVerified,
  updateBin,
  updatePickupStatus,
  updateReportStatus,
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

type AdminSection =
  | "overview"
  | "pickups"
  | "reports"
  | "bins"
  | "centres"
  | "wards"
  | "users"
  | "activity";

type ReportFilter = "all" | "pending" | "verified" | "resolved";
type PickupFilter = "all" | PickupStatus;
type BinFilter = "all" | BinStatus;
type UserRoleFilter = "ALL" | "ADMIN" | "RESIDENT";

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatAuditDetails(details: Record<string, unknown> | null): string {
  if (!details) return "—";
  const entries = Object.entries(details).filter(
    ([, val]) => val !== null && val !== undefined && val !== ""
  );
  if (entries.length === 0) return "—";
  return entries
    .map(([key, val]) => `${key}: ${typeof val === "object" ? JSON.stringify(val) : String(val)}`)
    .join(" · ");
}

export default function AdminPage() {
  const navigate = useNavigate();
  const { user, signOut } = useAuth();
  const [activeSection, setActiveSection] = useState<AdminSection>("overview");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Operational state
  const [overview, setOverview] = useState<AdminOverviewStats | null>(null);
  const [adminUsers, setAdminUsers] = useState<AdminUserSummary[]>([]);
  const [auditLogs, setAuditLogs] = useState<AdminAuditLogEntry[]>([]);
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

  // Filters & search
  const [binSearch, setBinSearch] = useState("");
  const [binFilter, setBinFilter] = useState<BinFilter>("all");
  const [wardSearch, setWardSearch] = useState("");
  const [wardLimit, setWardLimit] = useState(40);
  const [reportFilter, setReportFilter] = useState<ReportFilter>("all");
  const [reportSearch, setReportSearch] = useState("");
  const [pickupFilter, setPickupFilter] = useState<PickupFilter>("all");
  const [pickupSearch, setPickupSearch] = useState("");
  const [centreSearch, setCentreSearch] = useState("");
  const [centreFilter, setCentreFilter] = useState<"all" | "verified" | "unverified">("all");
  const [userSearch, setUserSearch] = useState("");
  const [userRoleFilter, setUserRoleFilter] = useState<UserRoleFilter>("ALL");
  const [auditSearch, setAuditSearch] = useState("");
  const [auditActionFilter, setAuditActionFilter] = useState("ALL");

  // Photo inspection modal
  const [inspectedReport, setInspectedReport] = useState<BinReport | null>(null);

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

  const loadAll = useCallback(async (showSpinner = false) => {
    if (showSpinner) setRefreshing(true);
    try {
      const [
        ov,
        usersList,
        logsList,
        b,
        c,
        dw,
        rec,
        sources,
        proposed,
        impLogs,
        r,
        p,
        w,
      ] = await Promise.all([
        fetchAdminOverview(),
        fetchAdminUsers(),
        fetchAdminAuditLogs(),
        fetchBins(),
        fetchCentres(),
        fetchDwccs(),
        fetchRecyclers(),
        fetchLocationSources(),
        fetchProposedPoints(),
        fetchImportLogs(),
        fetchAdminReports(),
        fetchAdminPickups(),
        fetchWards(),
      ]);

      setOverview(ov);
      setAdminUsers(usersList);
      setAuditLogs(logsList);
      setBins(b);
      setCentres(c);
      setDwccs(dw);
      setRecyclers(rec);
      setLocationSources(sources);
      setProposedPoints(proposed);
      setImportLogs(impLogs);
      setReports(r);
      setPickups(p);
      setWards(w);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const run = () => {
      if (active) {
        void loadAll(false);
      }
    };
    run();
    window.addEventListener(DATA_CHANGE_EVENT, run);
    return () => {
      active = false;
      window.removeEventListener(DATA_CHANGE_EVENT, run);
    };
  }, [loadAll]);

  const filteredBins = useMemo(() => {
    const q = binSearch.trim().toLowerCase();
    return bins.filter((b) => {
      if (binFilter !== "all" && b.status !== binFilter) return false;
      if (!q) return true;
      return (
        b.name.toLowerCase().includes(q) ||
        b.wardName.toLowerCase().includes(q) ||
        b.address.toLowerCase().includes(q)
      );
    });
  }, [bins, binSearch, binFilter]);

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
    const q = reportSearch.trim().toLowerCase();
    return reports.filter((r) => {
      if (reportFilter !== "all" && r.reviewStatus !== reportFilter) return false;
      if (!q) return true;
      return (
        r.binLocation.toLowerCase().includes(q) ||
        r.wardName.toLowerCase().includes(q) ||
        r.wasteType.toLowerCase().includes(q) ||
        (r.reporterEmail?.toLowerCase().includes(q) ?? false) ||
        r.notes.toLowerCase().includes(q)
      );
    });
  }, [reports, reportFilter, reportSearch]);

  const filteredPickups = useMemo(() => {
    const q = pickupSearch.trim().toLowerCase();
    return pickups.filter((p) => {
      if (pickupFilter !== "all" && p.status !== pickupFilter) return false;
      if (!q) return true;
      return (
        p.residentName.toLowerCase().includes(q) ||
        p.phone.toLowerCase().includes(q) ||
        (p.userEmail?.toLowerCase().includes(q) ?? false) ||
        p.address.toLowerCase().includes(q) ||
        p.wardName.toLowerCase().includes(q) ||
        p.wasteCategory.toLowerCase().includes(q)
      );
    });
  }, [pickups, pickupFilter, pickupSearch]);

  const filteredCentres = useMemo(() => {
    const q = centreSearch.trim().toLowerCase();
    return centres.filter((c) => {
      if (centreFilter === "verified" && !c.verified) return false;
      if (centreFilter === "unverified" && c.verified) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.address.toLowerCase().includes(q) ||
        (c.wardName?.toLowerCase().includes(q) ?? false) ||
        c.type.toLowerCase().includes(q)
      );
    });
  }, [centres, centreSearch, centreFilter]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return adminUsers.filter((u) => {
      if (userRoleFilter !== "ALL" && u.role !== userRoleFilter) return false;
      if (!q) return true;
      return (
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.wardName.toLowerCase().includes(q) ||
        (u.corporation?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [adminUsers, userSearch, userRoleFilter]);

  const uniqueAuditActions = useMemo(() => {
    const actions = new Set(auditLogs.map((l) => l.action));
    return ["ALL", ...Array.from(actions).sort()];
  }, [auditLogs]);

  const filteredAuditLogs = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    return auditLogs.filter((log) => {
      if (auditActionFilter !== "ALL" && log.action !== auditActionFilter) return false;
      if (!q) return true;
      return (
        log.action.toLowerCase().includes(q) ||
        log.adminName.toLowerCase().includes(q) ||
        (log.adminEmail?.toLowerCase().includes(q) ?? false) ||
        log.targetType.toLowerCase().includes(q) ||
        (log.targetId?.toLowerCase().includes(q) ?? false) ||
        formatAuditDetails(log.details).toLowerCase().includes(q)
      );
    });
  }, [auditLogs, auditSearch, auditActionFilter]);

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
    setActiveSection("bins");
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
      void loadAll(false);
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
      void loadAll(false);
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
      void loadAll(false);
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
      void loadAll(false);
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
      void loadAll(false);
    } catch (err) {
      notifyError(err instanceof Error ? err.message : "Could not add ward.");
    }
  }

  async function handleDeleteWard(id: number, name: string) {
    try {
      const nextWards = await deleteWard(id);
      setWards(nextWards);
      notifySuccess(`Removed ward "${name}".`);
      void loadAll(false);
    } catch (err) {
      notifyError(err instanceof Error ? err.message : "Could not delete ward.");
    }
  }

  async function handleReportAction(
    report: BinReport,
    status: BinReport["reviewStatus"],
    applyToBin: boolean,
    decision: "approved" | "rejected" | "resolved"
  ) {
    try {
      const nextReports = await updateReportStatus(report.id, status, applyToBin, decision);
      setReports(nextReports);
      if (inspectedReport?.id === report.id) {
        setInspectedReport(null);
      }
      if (decision === "approved") {
        notifySuccess(
          applyToBin && report.binId
            ? `Approved report and updated linked bin fill to ${report.reportedFill}%.`
            : `Approved report for ${report.wardName}.`
        );
      } else if (decision === "rejected") {
        notifySuccess(`Rejected report for ${report.binLocation} without modifying bin data.`);
      } else {
        notifySuccess(`Marked report for ${report.binLocation} as resolved.`);
      }
      void loadAll(false);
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
          ? `Completed pickup booking (+100 pts awarded if linked to resident).`
          : `Updated pickup booking status to ${status}.`
      );
      void loadAll(false);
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
      void loadAll(false);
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
      void loadAll(false);
    } catch (err) {
      notifyError(err instanceof Error ? err.message : "Could not update centre.");
    }
  }

  async function handleDeleteCentre(id: number | string, name: string) {
    try {
      const next = await deleteCentre(id);
      setCentres(next);
      notifySuccess(`Removed collection centre "${name}".`);
      void loadAll(false);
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
      setLastImportSummary({
        logEntry: result.logEntry,
        rejectedSamples: result.rejectedSamples.map((s) => `${s.name}: ${s.reason}`),
      });
      notifySuccess(
        `Processed "${file.name}": ${result.logEntry.recordsImported} imported, ${result.logEntry.recordsDuplicate} duplicates, ${result.logEntry.recordsRejected} rejected.`
      );
      void loadAll(false);
    } catch (err) {
      notifyError(err instanceof Error ? err.message : "Could not parse uploaded GIS file.");
    } finally {
      setImportBusy(false);
      e.target.value = "";
    }
  }

  if (!user || user.role !== "ADMIN") {
    return null;
  }

  const pendingReportsCount =
    overview?.pendingReports ?? reports.filter((r) => r.reviewStatus === "pending").length;
  const completedPickupsCount =
    overview?.completedPickups ?? pickups.filter((p) => p.status === "completed").length;
  const openPickupsCount =
    (overview?.pendingPickups ?? 0) + (overview?.scheduledPickups ?? 0) ||
    pickups.filter((p) => p.status === "pending" || p.status === "scheduled").length;
  const totalUsersCount = overview?.totalUsers ?? adminUsers.length;
  const totalBinsCount = overview?.totalBins ?? bins.length;
  const totalPickupsCount = overview?.totalPickups ?? pickups.length;
  const totalCentresCount = overview?.totalCentres ?? centres.length;
  const verifiedCentresCount =
    overview?.verifiedCentres ??
    centres.filter((c) => c.verified && c.verificationStatus !== "unverified_listing").length;
  const geocodedRecyclersCount = recyclers.filter(
    (r) => r.latitude != null && r.longitude != null
  ).length;
  const adminsCount =
    overview?.adminUsers ?? adminUsers.filter((u) => u.role === "ADMIN").length;

  const sidebarItems: Array<{
    id: AdminSection;
    label: string;
    count: number;
    icon: React.ReactNode;
  }> = [
    {
      id: "overview",
      label: "Overview",
      count: totalBinsCount + totalPickupsCount,
      icon: <LayoutDashboard size={16} />,
    },
    {
      id: "pickups",
      label: "Pickup Requests",
      count: totalPickupsCount,
      icon: <Truck size={16} />,
    },
    {
      id: "reports",
      label: "Bin Reports",
      count: pendingReportsCount > 0 ? pendingReportsCount : reports.length,
      icon: <ClipboardCheck size={16} />,
    },
    {
      id: "bins",
      label: "Bin Management",
      count: totalBinsCount,
      icon: <MapPin size={16} />,
    },
    {
      id: "centres",
      label: "Recycling Centres",
      count: totalCentresCount + recyclers.length,
      icon: <Shield size={16} />,
    },
    {
      id: "wards",
      label: "Wards & GIS Import",
      count: wards.length,
      icon: <Building2 size={16} />,
    },
    {
      id: "users",
      label: "User Management",
      count: totalUsersCount,
      icon: <Users size={16} />,
    },
    {
      id: "activity",
      label: "Admin Activity",
      count: auditLogs.length,
      icon: <Activity size={16} />,
    },
  ];

  const pendingReportsQueue = reports.filter((r) => r.reviewStatus === "pending").slice(0, 5);
  const recentPickupsQueue = pickups
    .filter((p) => p.status === "pending" || p.status === "scheduled")
    .slice(0, 5);

  return (
    <div className="container">
      <div className="pagehead dashboard-header-row">
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          {user.avatarUrl ? (
            <img
              src={user.avatarUrl}
              alt={user.fullName}
              referrerPolicy="no-referrer"
              style={{
                width: 48,
                height: 48,
                borderRadius: 14,
                objectFit: "cover",
                border: "1px solid rgba(110, 231, 183, 0.35)",
                flexShrink: 0,
              }}
            />
          ) : null}
          <div>
            <span className="eyebrow">ADMINISTRATOR DASHBOARD</span>
            <h1>E-Waste Optimizer Operations Console</h1>
            <p className="muted" style={{ margin: 0 }}>
              {user.fullName} · {user.email} · Bengaluru Civic Operations &amp; GIS Registry
            </p>
          </div>
        </div>

        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
          <button
            type="button"
            className="btn light"
            onClick={() => void loadAll(true)}
            disabled={refreshing}
          >
            <RefreshCw size={15} className={refreshing ? "spin" : undefined} />
            <span>{refreshing ? "Refreshing…" : "Refresh data"}</span>
          </button>
          <Link className="btn light" to="/explore">
            View public map
          </Link>
          <button
            type="button"
            className="btn outline"
            onClick={async () => {
              await signOut();
              showToast("Signed out of Admin Dashboard.", "info");
              navigate("/", { replace: true });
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

      <div className="admin-workspace">
        <aside className="admin-sidebar" aria-label="Admin navigation">
          <div className="admin-sidebar-header">
            <span className="feature-icon" style={{ width: 40, height: 40, borderRadius: 11 }}>
              <Shield size={18} />
            </span>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 700, fontSize: 14, color: "#f4f7f5" }}>
                Admin Controls
              </div>
              <div className="small" style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                Role: ADMIN
              </div>
            </div>
          </div>

          <nav className="admin-sidebar-nav" role="tablist" aria-label="Admin sections">
            {sidebarItems.map((item) => {
              const selected = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  className={`admin-sidebar-item ${selected ? "active" : ""}`}
                  onClick={() => setActiveSection(item.id)}
                >
                  <span className="admin-sidebar-item-label">
                    {item.icon}
                    <span>{item.label}</span>
                  </span>
                  <span className="admin-sidebar-count">{item.count}</span>
                </button>
              );
            })}
          </nav>
        </aside>

        <div className="admin-main">
          {statusNotice && (
            <div className="auth-success" role="status">
              {statusNotice}
            </div>
          )}

          {errorNotice && (
            <div className="auth-error" role="alert">
              {errorNotice}
            </div>
          )}

          {loading ? (
            <div className="card" style={{ padding: 36, textAlign: "center" }}>
              <p className="muted" style={{ margin: 0 }}>
                Loading live Bengaluru database metrics, pickups, reports, and audit logs…
              </p>
            </div>
          ) : (
            <>
              {/* 1. OVERVIEW DASHBOARD */}
              {activeSection === "overview" && (
                <section key="sec-overview" className="panel-switch" style={{ display: "grid", gap: 22 }}>
                  <div className="admin-overview-kpis">
                    <div className="stat stat-accent-emerald">
                      <div className="stat-top-bar" />
                      <span className="small">Total Registered Users</span>
                      <strong className="mono-num">{totalUsersCount}</strong>
                      <span className="small">
                        {adminsCount} admin · {Math.max(0, totalUsersCount - adminsCount)} residents
                      </span>
                    </div>

                    <div className="stat stat-accent-teal">
                      <div className="stat-top-bar" />
                      <span className="small">Total E-Waste Bins</span>
                      <strong className="mono-num">{totalBinsCount}</strong>
                      <span className="small">
                        {overview?.binsNeedingPickup ??
                          bins.filter((b) => b.status === "needs_pickup" || (b.fill ?? 0) >= 80).length}{" "}
                        needing pickup
                      </span>
                    </div>

                    <div className="stat stat-accent-amber">
                      <div className="stat-top-bar" />
                      <span className="small">Pending Reports</span>
                      <strong className="mono-num">{pendingReportsCount}</strong>
                      <span className="small">{reports.length} total bin reports</span>
                    </div>

                    <div className="stat stat-accent-sky">
                      <div className="stat-top-bar" />
                      <span className="small">Total Pickup Requests</span>
                      <strong className="mono-num">{totalPickupsCount}</strong>
                      <span className="small">{openPickupsCount} pending or scheduled</span>
                    </div>

                    <div className="stat stat-accent-emerald">
                      <div className="stat-top-bar" />
                      <span className="small">Completed Pickups</span>
                      <strong className="mono-num">{completedPickupsCount}</strong>
                      <span className="small">
                        {totalPickupsCount > 0
                          ? `${Math.round((completedPickupsCount / totalPickupsCount) * 100)}% completion rate`
                          : "No pickup requests yet"}
                      </span>
                    </div>

                    <div className="stat stat-accent-indigo">
                      <div className="stat-top-bar" />
                      <span className="small">Total Recycling Centres</span>
                      <strong className="mono-num">{totalCentresCount}</strong>
                      <span className="small">
                        {verifiedCentresCount} verified · {recyclers.length} CPCB recyclers · {wards.length} wards
                      </span>
                    </div>
                  </div>

                  <div className="admin-overview-split">
                    <div className="card" style={{ display: "grid", gap: 14 }}>
                      <div className="admin-panel-head" style={{ marginBottom: 0 }}>
                        <div>
                          <h2 style={{ margin: 0, fontSize: 19 }}>Pending Bin Reports</h2>
                          <span className="small">Verify community fill reports or dismiss inaccurate entries</span>
                        </div>
                        <button
                          type="button"
                          className="preset-btn"
                          onClick={() => setActiveSection("reports")}
                        >
                          Manage all ({reports.length})
                        </button>
                      </div>

                      {pendingReportsQueue.length === 0 ? (
                        <p className="muted" style={{ margin: 0 }}>
                          All community bin reports have been reviewed.
                        </p>
                      ) : (
                        <div style={{ display: "grid", gap: 10 }}>
                          {pendingReportsQueue.map((r) => (
                            <div key={String(r.id)} className="admin-queue-row">
                              <div style={{ minWidth: 0 }}>
                                <div style={{ fontWeight: 700, fontSize: 13.5 }}>{r.binLocation}</div>
                                <div className="small">
                                  {r.wardName} · <span className="mono-num">{r.reportedFill}%</span> ·{" "}
                                  {r.reporterEmail || "Resident"}
                                </div>
                              </div>
                              <div style={{ display: "flex", gap: 6, flexShrink: 0 }}>
                                <button
                                  type="button"
                                  className="preset-btn"
                                  onClick={() =>
                                    void handleReportAction(r, "verified", Boolean(r.binId), "approved")
                                  }
                                >
                                  Approve
                                </button>
                                <button
                                  type="button"
                                  className="preset-btn"
                                  onClick={() =>
                                    void handleReportAction(r, "resolved", false, "rejected")
                                  }
                                >
                                  Reject
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="card" style={{ display: "grid", gap: 14 }}>
                      <div className="admin-panel-head" style={{ marginBottom: 0 }}>
                        <div>
                          <h2 style={{ margin: 0, fontSize: 19 }}>Open Pickup Queue</h2>
                          <span className="small">Schedule or complete resident e-waste pickups</span>
                        </div>
                        <button
                          type="button"
                          className="preset-btn"
                          onClick={() => setActiveSection("pickups")}
                        >
                          Manage all ({pickups.length})
                        </button>
                      </div>

                      {recentPickupsQueue.length === 0 ? (
                        <p className="muted" style={{ margin: 0 }}>
                          No pending or scheduled pickup requests right now.
                        </p>
                      ) : (
                        <div style={{ display: "grid", gap: 10 }}>
                          {recentPickupsQueue.map((p) => (
                            <div key={String(p.id)} className="admin-queue-row">
                              <div style={{ minWidth: 0 }}>
                                <div style={{ fontWeight: 700, fontSize: 13.5 }}>{p.residentName}</div>
                                <div className="small">
                                  {p.wardName} · {p.wasteCategory} ·{" "}
                                  <span className="mono-num">{p.preferredDate || "Unscheduled"}</span>
                                </div>
                              </div>
                              <div style={{ display: "flex", gap: 6, alignItems: "center", flexShrink: 0 }}>
                                <select
                                  aria-label={`Update status for ${p.residentName}`}
                                  className="field"
                                  style={{ minWidth: 120, padding: "6px 10px" }}
                                  value={p.status}
                                  onChange={(e) =>
                                    void handlePickupChange(p.id, e.target.value as PickupStatus)
                                  }
                                >
                                  <option value="pending">Pending</option>
                                  <option value="scheduled">Scheduled</option>
                                  <option value="completed">Completed</option>
                                  <option value="cancelled">Cancelled</option>
                                </select>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="card" style={{ overflowX: "auto" }}>
                    <div className="admin-panel-head">
                      <div>
                        <h2 style={{ margin: 0, fontSize: 19 }}>Recent Admin Activity</h2>
                        <span className="small">Latest audited actions recorded in PostgreSQL</span>
                      </div>
                      <button
                        type="button"
                        className="preset-btn"
                        onClick={() => setActiveSection("activity")}
                      >
                        Full audit log ({auditLogs.length})
                      </button>
                    </div>
                    {auditLogs.length === 0 ? (
                      <p className="muted" style={{ margin: 0 }}>
                        No admin audit entries recorded yet.
                      </p>
                    ) : (
                      <table className="table">
                        <thead>
                          <tr>
                            <th>Timestamp</th>
                            <th>Admin</th>
                            <th>Action</th>
                            <th>Target</th>
                          </tr>
                        </thead>
                        <tbody>
                          {auditLogs.slice(0, 6).map((log) => (
                            <tr key={log.id}>
                              <td className="mono-num small">{formatDateTime(log.createdAt)}</td>
                              <td>
                                <b>{log.adminName}</b>
                                {log.adminEmail && <div className="small">{log.adminEmail}</div>}
                              </td>
                              <td>
                                <span className="tag">{log.action}</span>
                              </td>
                              <td className="small">
                                {log.targetType}
                                {log.targetId ? ` · ${log.targetId}` : ""}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                </section>
              )}

              {/* 2. PICKUP MANAGEMENT */}
              {activeSection === "pickups" && (
                <section key="sec-pickups" className="card panel-switch" style={{ overflowX: "auto" }}>
                  <div className="admin-panel-head" style={{ flexWrap: "wrap" }}>
                    <div>
                      <h2 style={{ margin: 0 }}>Pickup Request Management ({filteredPickups.length})</h2>
                      <span className="small">
                        Review resident addresses, dates, and update status to Scheduled, Completed, or Cancelled
                      </span>
                    </div>
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                      <input
                        className="field"
                        placeholder="Search resident, phone, email, ward…"
                        value={pickupSearch}
                        onChange={(e) => setPickupSearch(e.target.value)}
                      />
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
                  </div>

                  {filteredPickups.length === 0 ? (
                    <p className="muted" style={{ margin: 0 }}>
                      No pickup bookings matching this filter.
                    </p>
                  ) : (
                    <table className="table">
                      <thead>
                        <tr>
                          <th>Resident &amp; Contact</th>
                          <th>Location &amp; Ward</th>
                          <th>Category &amp; Schedule</th>
                          <th>Status</th>
                          <th>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredPickups.map((p) => (
                          <tr key={String(p.id)}>
                            <td>
                              <b>{p.residentName}</b>
                              <div className="small mono-num">{p.phone}</div>
                              {p.userEmail && <div className="small">{p.userEmail}</div>}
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
                                {p.preferredDate || "Date flexible"}
                                {p.preferredTimeSlot ? ` · ${p.preferredTimeSlot.split(" · ")[0]}` : ""}
                              </div>
                              <div className="small">Requested {formatDateTime(p.createdAt)}</div>
                            </td>
                            <td>
                              <span
                                className={`tag ${
                                  p.status === "pending"
                                    ? "yellow"
                                    : p.status === "scheduled"
                                      ? "sky"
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
                                  aria-label={`Status for ${p.residentName}`}
                                  className="field"
                                  style={{ minWidth: 136, padding: "8px 10px" }}
                                  value={p.status}
                                  onChange={(e) =>
                                    void handlePickupChange(p.id, e.target.value as PickupStatus)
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
                                      setActiveSection("bins");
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
                </section>
              )}

              {/* 3. BIN REPORT MANAGEMENT */}
              {activeSection === "reports" && (
                <section key="sec-reports" className="card panel-switch" style={{ overflowX: "auto" }}>
                  <div className="admin-panel-head" style={{ flexWrap: "wrap" }}>
                    <div>
                      <h2 style={{ margin: 0 }}>Bin Report Management ({filteredReports.length})</h2>
                      <span className="small">
                        Review uploaded photos &amp; reported fill levels; approve to update bin telemetry or reject
                      </span>
                    </div>
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                      <input
                        className="field"
                        placeholder="Search location, ward, reporter…"
                        value={reportSearch}
                        onChange={(e) => setReportSearch(e.target.value)}
                      />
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
                  </div>

                  {filteredReports.length === 0 ? (
                    <p className="muted" style={{ margin: 0 }}>
                      No bin reports matching this filter.
                    </p>
                  ) : (
                    <table className="table">
                      <thead>
                        <tr>
                          <th>Ward &amp; Bin Location</th>
                          <th>Reported Fill</th>
                          <th>Waste, Notes &amp; Photo</th>
                          <th>Status</th>
                          <th>Review Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredReports.map((r) => (
                          <tr key={String(r.id)}>
                            <td>
                              <b>{r.binLocation}</b>
                              <div className="small">
                                {r.wardName} · {r.reporterEmail || "Resident"}
                              </div>
                              <div className="small mono-num">{formatDateTime(r.createdAt)}</div>
                            </td>
                            <td className="mono-num">
                              <b>{r.reportedFill}%</b>
                            </td>
                            <td>
                              <div>{r.wasteType}</div>
                              {r.notes && <div className="small">{r.notes}</div>}
                              {r.photoDataUrl && (
                                <button
                                  type="button"
                                  className="admin-photo-btn"
                                  title="Inspect full-size photo"
                                  onClick={() => setInspectedReport(r)}
                                >
                                  <img
                                    src={r.photoDataUrl}
                                    alt={`Reported bin at ${r.binLocation}`}
                                    referrerPolicy="no-referrer"
                                    style={{
                                      width: 84,
                                      height: 54,
                                      objectFit: "cover",
                                      display: "block",
                                    }}
                                  />
                                </button>
                              )}
                            </td>
                            <td>
                              <span
                                className={`tag ${
                                  r.reviewStatus === "pending"
                                    ? "yellow"
                                    : r.reviewStatus === "resolved"
                                      ? "sky"
                                      : ""
                                }`}
                              >
                                {r.reviewStatus}
                              </span>
                            </td>
                            <td>
                              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                                {r.photoDataUrl && (
                                  <button
                                    type="button"
                                    className="preset-btn"
                                    onClick={() => setInspectedReport(r)}
                                  >
                                    <Eye size={13} style={{ marginRight: 5 }} />
                                    Photo
                                  </button>
                                )}
                                <button
                                  type="button"
                                  className="preset-btn"
                                  onClick={() =>
                                    void handleReportAction(
                                      r,
                                      "verified",
                                      Boolean(r.binId),
                                      "approved"
                                    )
                                  }
                                >
                                  {r.binId ? "Approve & update bin" : "Approve report"}
                                </button>
                                <button
                                  type="button"
                                  className="preset-btn"
                                  onClick={() =>
                                    void handleReportAction(r, "resolved", false, "rejected")
                                  }
                                >
                                  Reject
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </section>
              )}

              {/* 4. BIN MANAGEMENT */}
              {activeSection === "bins" && (
                <section key="sec-bins" className="panel-switch" style={{ display: "grid", gap: 22 }}>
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
                          <i className="legend-dot lime" /> Pickup Pin (
                          {visibleAdminPickups.filter((p) => p.lat != null && p.lng != null).length})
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
                          <span className="small">Click map to pin a new bin</span>
                        </div>
                      </div>
                    </div>

                    <div key={String(selectedBinId ?? "new")} className="card panel-switch">
                      {selectedBinId ? (
                        <form onSubmit={handleSaveBinEdit}>
                          <div className="admin-panel-head">
                            <h2 style={{ margin: 0, fontSize: 20 }}>Edit e-waste bin</h2>
                            <button
                              type="button"
                              className="auth-link-btn"
                              onClick={() => setSelectedBinId(null)}
                            >
                              + Add new bin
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
                              <label style={{ margin: 0 }}>Fill level</label>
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
                              Save changes
                            </button>
                            <button
                              type="button"
                              className="btn outline"
                              onClick={() => {
                                if (selectedBinId != null) {
                                  void handleDeleteBin(selectedBinId, editName);
                                }
                              }}
                            >
                              <Trash2 size={15} />
                              <span>Delete bin</span>
                            </button>
                          </div>
                        </form>
                      ) : (
                        <form onSubmit={handleCreateBin}>
                          <h2 style={{ marginTop: 0, fontSize: 20 }}>Register new bin</h2>
                          <p className="small" style={{ marginTop: 0, marginBottom: 14 }}>
                            Click anywhere on the map to populate latitude and longitude coordinates.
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
                            <span>Add bin</span>
                          </button>
                        </form>
                      )}
                    </div>
                  </div>

                  <div className="card" style={{ overflowX: "auto" }}>
                    <div className="admin-panel-head" style={{ flexWrap: "wrap" }}>
                      <h2 style={{ margin: 0 }}>Registered E-Waste Bins ({filteredBins.length})</h2>
                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                        <input
                          className="field"
                          placeholder="Search bins by name, ward, address…"
                          value={binSearch}
                          onChange={(e) => setBinSearch(e.target.value)}
                        />
                        {(["all", "active", "needs_pickup", "maintenance"] as const).map((status) => (
                          <button
                            key={status}
                            type="button"
                            className={`preset-btn ${binFilter === status ? "active" : ""}`}
                            onClick={() => setBinFilter(status)}
                          >
                            {status === "needs_pickup"
                              ? "Needs pickup"
                              : status.charAt(0).toUpperCase() + status.slice(1)}
                          </button>
                        ))}
                      </div>
                    </div>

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
                            <th>Bin &amp; Coordinates</th>
                            <th>Ward</th>
                            <th>Fill Level</th>
                            <th>Status</th>
                            <th>Quick Actions</th>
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
                                {b.lat != null && b.lng != null && (
                                  <div className="small mono-num" style={{ color: "#6ee7b7" }}>
                                    {b.lat.toFixed(5)}, {b.lng.toFixed(5)}
                                  </div>
                                )}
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
                                    onClick={() => void handleQuickFillUpdate(b, 0)}
                                  >
                                    0%
                                  </button>
                                  <button
                                    type="button"
                                    className="preset-btn"
                                    onClick={() => void handleQuickFillUpdate(b, 50)}
                                  >
                                    50%
                                  </button>
                                  <button
                                    type="button"
                                    className="preset-btn"
                                    onClick={() => void handleQuickFillUpdate(b, 100)}
                                  >
                                    100%
                                  </button>
                                  <button
                                    type="button"
                                    className="preset-btn"
                                    onClick={() => {
                                      selectBinForEdit(b);
                                      if (b.lat != null && b.lng != null) {
                                        setMapFocusTarget({ lat: b.lat, lng: b.lng, zoom: 16 });
                                      }
                                    }}
                                  >
                                    Edit
                                  </button>
                                  <button
                                    type="button"
                                    className="preset-btn"
                                    onClick={() => void handleDeleteBin(b.id, b.name)}
                                  >
                                    Delete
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

              {/* 5. RECYCLING CENTRES & CPCB RECYCLERS */}
              {activeSection === "centres" && (
                <section key="sec-centres" className="panel-switch" style={{ display: "grid", gap: 22 }}>
                  <div className="admin-map-layout">
                    <div className="card" style={{ overflowX: "auto" }}>
                      <div className="admin-panel-head" style={{ flexWrap: "wrap" }}>
                        <h2 style={{ margin: 0 }}>Collection Centres ({filteredCentres.length})</h2>
                        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                          <input
                            className="field"
                            placeholder="Search centres…"
                            value={centreSearch}
                            onChange={(e) => setCentreSearch(e.target.value)}
                          />
                          {(["all", "verified", "unverified"] as const).map((f) => (
                            <button
                              key={f}
                              type="button"
                              className={`preset-btn ${centreFilter === f ? "active" : ""}`}
                              onClick={() => setCentreFilter(f)}
                            >
                              {f.charAt(0).toUpperCase() + f.slice(1)}
                            </button>
                          ))}
                        </div>
                      </div>

                      {filteredCentres.length === 0 ? (
                        <div className="notice" style={{ margin: 0 }}>
                          {centres.length === 0 ? (
                            <>
                              <strong>0 collection centres imported yet.</strong> Use the{" "}
                              <button
                                type="button"
                                className="auth-link-btn"
                                style={{ padding: 0, minHeight: 0 }}
                                onClick={() => setActiveSection("wards")}
                              >
                                Wards &amp; GIS Import section
                              </button>{" "}
                              or add a collection centre on the right.
                            </>
                          ) : (
                            "No collection centres match this filter."
                          )}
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
                            {filteredCentres.map((c) => (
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
                                      onClick={() => void handleToggleCentre(c.id, c.name, c.verified)}
                                    >
                                      {c.verified ? "Unverify" : "Mark verified"}
                                    </button>
                                    <button
                                      type="button"
                                      className="preset-btn"
                                      onClick={() => void handleDeleteCentre(c.id, c.name)}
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
                          Verified Karnataka recyclers · {geocodedRecyclersCount} geocoded ·{" "}
                          {recyclers.length - geocodedRecyclersCount} address-only · {dwccs.length} BBMP DWCCs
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

              {/* 6. WARDS & GIS DATA IMPORT */}
              {activeSection === "wards" && (
                <section key="sec-wards" className="panel-switch" style={{ display: "grid", gap: 22 }}>
                  <div className="admin-map-layout">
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
                                <th>Avg Fill</th>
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
                                          onClick={() => void handleDeleteWard(w.id, w.name)}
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
                  </div>

                  <div className="admin-map-layout">
                    <div className="card">
                      <h2 style={{ marginTop: 0 }}>Import KML / GeoJSON / CSV GIS Dataset</h2>
                      <p className="muted" style={{ fontSize: 13.5 }}>
                        Validates WGS84 Karnataka/Bengaluru coordinates, deduplicates deterministic hashes,
                        runs point-in-polygon matching against all <strong>{wards.length}</strong> GBA 2025
                        wards, and logs every batch to PostgreSQL.
                      </p>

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
                      <h3 style={{ marginTop: 0 }}>CSV Registry Exports</h3>
                      <p className="muted" style={{ fontSize: 13 }}>
                        Download verified civic datasets and audit exports:
                      </p>
                      <div style={{ display: "grid", gap: 8 }}>
                        {[
                          ["bengaluru_real_ewaste_bins.csv", `Real Bins (${bins.length})`],
                          ["bengaluru_real_collection_centres.csv", `Collection Centres (${centres.length})`],
                          ["bengaluru_authorized_recyclers.csv", `CPCB Recyclers (${recyclers.length})`],
                          ["bengaluru_dwcc_centres.csv", `BBMP DWCCs (${dwccs.length})`],
                          ["bengaluru_wards.csv", `GBA 2025 Wards (${wards.length})`],
                        ].map(([file, label]) => (
                          <a
                            key={file}
                            href={`/data/exports/${file}`}
                            download={file}
                            className="preset-btn"
                            style={{ gap: 8, textDecoration: "none", justifyContent: "flex-start" }}
                          >
                            <Download size={14} />
                            <span>{label}</span>
                          </a>
                        ))}
                      </div>
                    </div>
                  </div>

                  {locationSources.length > 0 && (
                    <div className="card" style={{ overflowX: "auto" }}>
                      <h2 style={{ marginTop: 0 }}>
                        Verified Open Datasets Registry ({locationSources.length})
                      </h2>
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
                    </div>
                  )}

                  {proposedPoints.length > 0 && (
                    <div className="card">
                      <h2 style={{ marginTop: 0 }}>
                        Proposed Civic Expansion Hubs ({proposedPoints.length})
                      </h2>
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
                            <div className="small">{p.rationale}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </section>
              )}

              {/* 7. USER MANAGEMENT */}
              {activeSection === "users" && (
                <section key="sec-users" className="panel-switch" style={{ display: "grid", gap: 20 }}>
                  <div className="card" style={{ overflowX: "auto" }}>
                    <div className="admin-panel-head" style={{ flexWrap: "wrap" }}>
                      <div>
                        <h2 style={{ margin: 0 }}>Registered Users ({filteredUsers.length})</h2>
                        <span className="small">
                          Directory of authenticated accounts stored in PostgreSQL ({adminsCount} admins ·{" "}
                          {Math.max(0, adminUsers.length - adminsCount)} residents)
                        </span>
                      </div>
                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                        <input
                          className="field"
                          placeholder="Search name, email, ward…"
                          value={userSearch}
                          onChange={(e) => setUserSearch(e.target.value)}
                        />
                        {(["ALL", "ADMIN", "RESIDENT"] as const).map((role) => (
                          <button
                            key={role}
                            type="button"
                            className={`preset-btn ${userRoleFilter === role ? "active" : ""}`}
                            onClick={() => setUserRoleFilter(role)}
                          >
                            {role === "ALL" ? "All Roles" : role}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="notice" style={{ marginBottom: 16 }}>
                      <strong>Role Security Policy:</strong> Administrator promotion is strictly restricted to
                      server-side database CLI (`npm run create-admin -- &lt;email&gt; --confirm-promote`) so
                      resident accounts cannot elevate privileges from the browser.
                    </div>

                    {filteredUsers.length === 0 ? (
                      <p className="muted" style={{ margin: 0 }}>
                        No registered users matching this filter.
                      </p>
                    ) : (
                      <table className="table">
                        <thead>
                          <tr>
                            <th>User &amp; Email</th>
                            <th>Role</th>
                            <th>Auth Provider</th>
                            <th>Ward &amp; Corporation</th>
                            <th>Eco Points / Activity</th>
                            <th>Joined</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredUsers.map((u) => (
                            <tr key={u.id}>
                              <td>
                                <b>{u.name || "Unnamed User"}</b>
                                <div className="small">{u.email}</div>
                              </td>
                              <td>
                                <span className={`tag ${u.role === "ADMIN" ? "sky" : ""}`}>
                                  {u.role}
                                </span>
                              </td>
                              <td>
                                <div style={{ textTransform: "capitalize" }}>{u.provider}</div>
                                <div className="small">
                                  {u.emailVerified ? "Verified email" : "Unverified"}
                                </div>
                              </td>
                              <td>
                                <div>{u.wardName || "Bengaluru"}</div>
                                {u.corporation && (
                                  <div className="small">
                                    {u.corporation.replace(" City Corporation", "")}
                                  </div>
                                )}
                              </td>
                              <td className="mono-num">
                                <b>{u.ecoPoints} pts</b>
                                <div className="small">
                                  {u.pickupsCount} pickups · {u.reportsCount} reports
                                </div>
                              </td>
                              <td className="mono-num small">{formatDateTime(u.createdAt)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                </section>
              )}

              {/* 8. ADMIN ACTIVITY & AUDIT LOGS */}
              {activeSection === "activity" && (
                <section key="sec-activity" className="panel-switch" style={{ display: "grid", gap: 22 }}>
                  <div className="card" style={{ overflowX: "auto" }}>
                    <div className="admin-panel-head" style={{ flexWrap: "wrap" }}>
                      <div>
                        <h2 style={{ margin: 0 }}>Admin Activity Audit Log ({filteredAuditLogs.length})</h2>
                        <span className="small">
                          Server-side trail of bin edits, pickup transitions, report reviews, and role changes
                        </span>
                      </div>
                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                        <input
                          className="field"
                          placeholder="Search admin, action, target…"
                          value={auditSearch}
                          onChange={(e) => setAuditSearch(e.target.value)}
                        />
                        <select
                          aria-label="Filter by audit action"
                          className="field"
                          value={auditActionFilter}
                          onChange={(e) => setAuditActionFilter(e.target.value)}
                        >
                          {uniqueAuditActions.map((act) => (
                            <option key={act} value={act}>
                              {act === "ALL" ? "All Actions" : act}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {filteredAuditLogs.length === 0 ? (
                      <p className="muted" style={{ margin: 0 }}>
                        No admin audit log records match this filter.
                      </p>
                    ) : (
                      <table className="table">
                        <thead>
                          <tr>
                            <th>Timestamp</th>
                            <th>Admin</th>
                            <th>Action</th>
                            <th>Target</th>
                            <th>Details</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredAuditLogs.map((log) => (
                            <tr key={log.id}>
                              <td className="mono-num small">{formatDateTime(log.createdAt)}</td>
                              <td>
                                <b>{log.adminName}</b>
                                {log.adminEmail && <div className="small">{log.adminEmail}</div>}
                              </td>
                              <td>
                                <span
                                  className={`tag ${
                                    log.action.includes("DELETE") || log.action.includes("REJECT")
                                      ? "red"
                                      : log.action.includes("PROMOTE")
                                        ? "sky"
                                        : ""
                                  }`}
                                >
                                  {log.action}
                                </span>
                              </td>
                              <td className="small mono-num">
                                {log.targetType}
                                {log.targetId ? ` · ${log.targetId}` : ""}
                              </td>
                              <td className="small" style={{ maxWidth: 340 }}>
                                {formatAuditDetails(log.details)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>

                  <div className="card" style={{ overflowX: "auto" }}>
                    <div className="admin-panel-head">
                      <div>
                        <h2 style={{ margin: 0 }}>
                          <Database size={18} style={{ verticalAlign: "middle", marginRight: 8 }} />
                          Dataset Ingestion Logs ({importLogs.length})
                        </h2>
                        <span className="small">Historical GIS dataset import runs</span>
                      </div>
                    </div>
                    {importLogs.length === 0 ? (
                      <p className="muted" style={{ margin: 0 }}>
                        No ingestion batches logged yet.
                      </p>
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
                              <td className="mono-num small">{formatDateTime(log.importDate)}</td>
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
            </>
          )}
        </div>
      </div>

      {/* PHOTO INSPECTION MODAL */}
      {inspectedReport && (
        <div
          className="admin-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Inspect reported bin photo"
          onClick={() => setInspectedReport(null)}
        >
          <div className="admin-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="admin-panel-head" style={{ marginBottom: 0 }}>
              <div>
                <h3 style={{ margin: 0 }}>{inspectedReport.binLocation}</h3>
                <span className="small">
                  {inspectedReport.wardName} · Reported fill{" "}
                  <span className="mono-num">{inspectedReport.reportedFill}%</span> ·{" "}
                  {inspectedReport.reporterEmail || "Resident"}
                </span>
              </div>
              <button
                type="button"
                className="btn outline"
                style={{ padding: "8px 10px" }}
                aria-label="Close photo preview"
                onClick={() => setInspectedReport(null)}
              >
                <X size={16} />
              </button>
            </div>

            {inspectedReport.photoDataUrl ? (
              <img
                src={inspectedReport.photoDataUrl}
                alt={`Bin report at ${inspectedReport.binLocation}`}
                referrerPolicy="no-referrer"
                style={{
                  width: "100%",
                  maxHeight: 420,
                  objectFit: "contain",
                  borderRadius: 12,
                  border: "1px solid var(--line)",
                  background: "#050a07",
                }}
              />
            ) : null}

            {inspectedReport.notes && (
              <div className="small">
                <strong>Notes:</strong> {inspectedReport.notes}
              </div>
            )}

            <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", flexWrap: "wrap" }}>
              <button
                type="button"
                className="btn outline"
                onClick={() =>
                  void handleReportAction(inspectedReport, "resolved", false, "rejected")
                }
              >
                Reject report
              </button>
              <button
                type="button"
                className="btn"
                onClick={() =>
                  void handleReportAction(
                    inspectedReport,
                    "verified",
                    Boolean(inspectedReport.binId),
                    "approved"
                  )
                }
              >
                {inspectedReport.binId ? "Approve & update bin fill" : "Approve report"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
