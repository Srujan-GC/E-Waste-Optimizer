export type GeoJsonGeometry = {
  type: "Point" | "Polygon" | "MultiPolygon";
  coordinates: unknown;
};

export type EntityVerificationStatus =
  | "VERIFIED"
  | "ADDRESS_IDENTIFIED"
  | "PENDING_VERIFICATION"
  | "HISTORICAL"
  | "INACTIVE";

export type OperationalStatus =
  | "operational"
  | "awaiting_verification"
  | "inactive"
  | "maintenance";

export type DataConfidence = "high" | "medium" | "low";

export type Ward = {
  id: number;
  wardNumber?: number;
  name: string;
  corporation: string;
  area: string;
  zone?: string;
  division?: string;
  subdivision?: string;
  assemblyConstituency?: string;
  population?: number | null;
  centroidLat?: number;
  centroidLng?: number;
  boundaryGeojson?: GeoJsonGeometry | null;
  source?: string;
  sourceUrl?: string;
  lastUpdated?: string;
  bins: number;
  historicalBins?: number;
  fill: number | null;
  centres: number;
  recyclersCount?: number;
  dwccCount?: number;
  proposedCount?: number;
  hasVerifiedPublicBin?: boolean;
};

export type VerificationStatus =
  | "verified_government"
  | "verified_cpcb"
  | "pending_verification"
  | "unverified_listing"
  | EntityVerificationStatus;

export type FacilityRole =
  | "collection_centre"
  | "registered_recycler"
  | "dwcc_centre"
  | "unverified_business";

export type Centre = {
  id: number | string;
  name: string;
  address: string;
  locality?: string | null;
  pincode?: string | null;
  lat: number | null;
  lng: number | null;
  district?: string | null;
  corporation?: string | null;
  wardId?: number | null;
  wardNumber?: number | null;
  wardName?: string | null;
  contactNumber?: string | null;
  email?: string | null;
  type: string;
  verified: boolean;
  verificationStatus?: VerificationStatus;
  operationalStatus?: OperationalStatus;
  facilityRole?: FacilityRole;
  coordinateSource?: string;
  installedCapacityMta?: number | null;
  authorizationStatus?: string | null;
  source?: string;
  sourceUrl?: string;
  lastVerified?: string | null;
  confidence?: DataConfidence;
  notes?: string | null;
  dedupHash?: string;
};

export type RecyclerRecord = {
  id: string | number;
  recyclerCode?: string | null;
  recyclerName: string;
  registeredAddress: string;
  locality?: string | null;
  pincode?: string | null;
  district: string | null;
  state: string;
  latitude: number | null;
  longitude: number | null;
  wardId?: number | null;
  wardNumber?: number | null;
  wardName?: string | null;
  corporation?: string | null;
  authorizationNumber?: string | null;
  installedCapacityMta?: number | null;
  contactNumber?: string | null;
  email?: string | null;
  registrationStatus: string;
  verificationStatus?: EntityVerificationStatus;
  authorizationSource: string;
  coordinateSource: string;
  sourceUrl: string;
  lastVerified: string | null;
  confidence?: DataConfidence;
  dedupHash: string;
};

export type DwccCentre = {
  id: string;
  dwccCode: string;
  name: string;
  address: string;
  locality?: string | null;
  pincode?: string | null;
  lat: number | null;
  lng: number | null;
  wardId?: number | null;
  wardNumber?: number | null;
  wardName?: string | null;
  corporation?: string | null;
  constituency?: string | null;
  acceptsEwaste: boolean;
  ewasteRoutingNote?: string | null;
  operationalStatus: OperationalStatus;
  verificationStatus: EntityVerificationStatus;
  operatorName?: string | null;
  contactNumber?: string | null;
  dataSource: string;
  sourceUrl?: string | null;
  lastVerified?: string | null;
  confidence: DataConfidence;
  notes?: string | null;
  dedupHash: string;
};

export type FillMeasurementType =
  | "sensor"
  | "admin_inspection"
  | "historical"
  | "resident_report";

export type BinFillReading = {
  id: string;
  binId: number | string;
  binCode?: string | null;
  binName?: string;
  wardName?: string | null;
  fillPercentage: number;
  measurementType: FillMeasurementType;
  sensorId?: string | null;
  measuredAt: string;
  dataSource: string;
  verifiedBy?: string | null;
  verifiedAt?: string | null;
  confidence: DataConfidence;
  notes?: string | null;
};

export type LocationSource = {
  id: string;
  sourceKey: string;
  sourceName: string;
  publisher: string;
  sourceType: string;
  sourceUrl: string;
  accessStatus: "accessible" | "blocked_403" | "auth_required_401" | "unavailable_timeout";
  recordsCount: number;
  verificationNotes: string;
  lastCheckedAt: string;
};

export type ProposedCollectionPoint = {
  id: string;
  proposalCode: string;
  pointName: string;
  proposedAddress: string;
  locality?: string | null;
  pincode?: string | null;
  lat: number | null;
  lng: number | null;
  wardId?: number | null;
  wardNumber?: number | null;
  wardName?: string | null;
  corporation?: string | null;
  category: string;
  rationale: string;
  status: "proposed" | "under_review" | "approved" | "rejected";
  dataSource: string;
  sourceUrl?: string | null;
  proposedBy?: string | null;
  createdAt: string;
};

export type DataImportLog = {
  id: string;
  datasetName: string;
  sourceUrl: string;
  importDate: string;
  recordsImported: number;
  recordsUpdated: number;
  recordsRejected: number;
  recordsDuplicate: number;
  importStatus: "success" | "partial" | "blocked" | "failed";
  errorDetails?: string | null;
};

export type BinStatus = "active" | "needs_pickup" | "maintenance";

export type EwasteBin = {
  id: number | string;
  binCode?: string | null;
  name: string;
  wardId?: number | null;
  wardNumber?: number | null;
  wardName: string;
  corporation?: string | null;
  address: string;
  locality?: string | null;
  pincode?: string | null;
  lat: number | null;
  lng: number | null;
  /** Real measured fill % or null when awaiting physical inspection / sensor telemetry. */
  fill: number | null;
  status: BinStatus;
  operationalStatus: OperationalStatus;
  verificationStatus: EntityVerificationStatus;
  category?: string;
  wasteTypes: string;
  installationDate?: string | null;
  measurementType?: FillMeasurementType | null;
  sensorId?: string | null;
  measuredAt?: string | null;
  dataSource: string;
  sourceUrl?: string | null;
  lastVerified?: string | null;
  confidence?: DataConfidence;
  notes?: string | null;
  dedupHash?: string;
  lastUpdated: string;
  updatedBy: string;
};

export type BinReport = {
  id: number | string;
  userId?: string | null;
  binId?: number | string | null;
  wardName: string;
  binLocation: string;
  reportedFill: number;
  wasteType: string;
  notes: string;
  photoDataUrl?: string | null;
  reporterEmail?: string;
  reviewStatus: "pending" | "verified" | "resolved";
  createdAt: string;
};

export type PickupStatus = "pending" | "scheduled" | "completed" | "cancelled";

export type PickupBooking = {
  id: number | string;
  userId?: string | null;
  residentName: string;
  phone: string;
  address: string;
  lat?: number | null;
  lng?: number | null;
  wardId?: number | null;
  wardName: string;
  corporation?: string | null;
  wasteCategory: string;
  preferredDate: string;
  preferredTimeSlot?: string;
  notes: string;
  userEmail?: string;
  status: PickupStatus;
  createdAt: string;
};

export const FILL_UNAVAILABLE_LABEL = "Fill level unavailable – awaiting measurement";

export function formatFillLabel(fill: number | null | undefined): string {
  if (fill == null || !Number.isFinite(fill)) {
    return FILL_UNAVAILABLE_LABEL;
  }
  return `${Math.round(fill)}%`;
}
