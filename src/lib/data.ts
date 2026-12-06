export type Ward = {
  id: number;
  name: string;
  corporation: string;
  area: string;
  bins: number;
  fill: number;
  centres: number;
};

export type Centre = {
  id: number;
  name: string;
  address: string;
  lat: number;
  lng: number;
  type: string;
  verified: boolean;
};

export type BinStatus = "active" | "needs_pickup" | "maintenance";

export type EwasteBin = {
  id: number;
  name: string;
  wardName: string;
  address: string;
  lat: number;
  lng: number;
  fill: number;
  status: BinStatus;
  wasteTypes: string;
  lastUpdated: string;
  updatedBy: string;
};

export type BinReport = {
  id: number;
  binId?: number | null;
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
  id: number;
  residentName: string;
  phone: string;
  address: string;
  wardName: string;
  wasteCategory: string;
  preferredDate: string;
  notes: string;
  userEmail?: string;
  status: PickupStatus;
  createdAt: string;
};
