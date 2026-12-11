import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { useMapsLibrary } from "@vis.gl/react-google-maps";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  ExternalLink,
  LocateFixed,
  MapPin,
  Navigation,
  PackageCheck,
  RotateCw,
  ShieldCheck,
} from "lucide-react";
import EcoWardLogo from "@/components/EcoWardLogo";
import MapLoader from "@/components/MapLoader";
import { useGoogleMapsStatus } from "@/components/GoogleMapsContext";
import { Reveal } from "@/components/ScrollReveal";
import { MagneticButton, MOTION_EASE } from "@/components/MotionPrimitives";
import type { PickupCategoryKey } from "@/components/PickupCategoryScene3D";
import { useAuth } from "@/components/AuthContext";
import { DATA_CHANGE_EVENT, fetchWards, submitPickupRequest } from "@/lib/api";
import {
  requestCurrentBrowserPosition,
  type GeolocationFailure,
} from "@/lib/browserGeolocation";
import type { Ward } from "@/lib/data";
import { matchPointToGbaWard } from "@/lib/gisIngestion";
import { reverseGeocodeCoordinates } from "@/lib/googleGeocoding";
import { showToast } from "@/lib/toast";

const PickupCategoryScene3D = lazy(() => import("@/components/PickupCategoryScene3D"));

const PICKUP_CATEGORIES: PickupCategoryKey[] = [
  "Small electronics",
  "Computer / laptop",
  "TV / monitor",
  "Battery / cables",
  "Mixed household e-waste",
];

const TIME_SLOTS = [
  "Morning · 9:00 AM – 12:00 PM",
  "Afternoon · 12:00 PM – 4:00 PM",
  "Evening · 4:00 PM – 7:00 PM",
] as const;

type CategoryGuide = {
  title: string;
  recoveredMaterials: string;
  summary: string;
  checklist: string[];
};

const CATEGORY_GUIDES: Record<PickupCategoryKey, CategoryGuide> = {
  "Small electronics": {
    title: "Phones, Audio & Compact Gadgets",
    recoveredMaterials: "OLED glass · Cobalt cells · Neodymium drivers · Gold pins",
    summary:
      "Ideal for retired smartphones, headphones, routers, handheld players, and charging adapters.",
    checklist: [
      "Sign out of cloud accounts and run a factory reset before pickup",
      "Remove SIM cards and external microSD storage cards",
      "Keep cracked screens inside a small pouch or box for safe transit",
    ],
  },
  "Computer / laptop": {
    title: "Desktops, Laptops & Peripherals",
    recoveredMaterials: "FR-4 logic boards · Copper heatpipes · Silicon dies · Aluminum",
    summary:
      "Motherboards, CPUs, keyboards, mice, and laptops are dismantled for high-purity metal recovery.",
    checklist: [
      "Back up personal files and wipe or remove primary drives",
      "Bundle power bricks and peripherals alongside the main device",
      "Note approximate unit count below for multi-item pickups",
    ],
  },
  "TV / monitor": {
    title: "Display Panels & Monitors",
    recoveredMaterials: "Anodized frames · Copper coils · Optical diffusers · Power caps",
    summary:
      "Screens and power boards are handled upright to isolate phosphor and capacitor assemblies safely.",
    checklist: [
      "Unplug stand cables and keep detached bases together if removed",
      "Flag cracked glass panels in Notes so crews bring padded sleeves",
      "Ensure hallway or lift access is clear for larger display sizes",
    ],
  },
  "Battery / cables": {
    title: "Cells, Power Packs & Wiring",
    recoveredMaterials: "Lithium-ion cells · Braided copper cores · Brushed alloy housings",
    summary:
      "Batteries and loose copper cords receive priority isolation to prevent short-circuit hazards.",
    checklist: [
      "Place non-conductive tape over exposed battery terminals",
      "Separate any swollen or warm packs into a rigid container",
      "Coil USB, HDMI, and AC cords loosely without sharp kinks",
    ],
  },
  "Mixed household e-waste": {
    title: "Assorted Household Electronics",
    recoveredMaterials: "Mixed PCBs · Copper wiring · Polymer shells · Li-ion cells",
    summary:
      "Combining multiple electronics into one doorstep slot cuts collection trips across your ward.",
    checklist: [
      "Pack small cables, remotes, and phones together in one bag or carton",
      "Keep loose batteries separated from metal tools or sharp hardware",
      "List heavy or bulky items in Notes so the van allocates space",
    ],
  },
};

export default function PickupPage() {
  const [searchParams] = useSearchParams();
  const { user: authUser } = useAuth();
  const initialWard = searchParams.get("ward") || authUser?.wardName || "";
  const { hasApiKey, mapsLoadError } = useGoogleMapsStatus();
  const geocodingLib = useMapsLibrary("geocoding");

  const [wards, setWards] = useState<Ward[]>([]);
  const [residentNameInput, setResidentName] = useState<string | null>(null);
  const [phoneInput, setPhone] = useState<string | null>(null);
  const [address, setAddress] = useState("");
  const [wardId, setWardId] = useState<number | null>(null);
  const [wardNameInput, setWardName] = useState<string | null>(searchParams.get("ward"));

  const residentName = residentNameInput ?? authUser?.fullName ?? "";
  const phone = phoneInput ?? authUser?.phoneNumber ?? "";
  const wardName = wardNameInput ?? authUser?.wardName ?? "";
  const [corporation, setCorporation] = useState("");
  const [wasteCategory, setWasteCategory] = useState<PickupCategoryKey>("Small electronics");
  const [preferredDate, setPreferredDate] = useState("");
  const [preferredTimeSlot, setPreferredTimeSlot] = useState<string>(TIME_SLOTS[0]);
  const [notes, setNotes] = useState("");

  // Geospatial & smart pickup confirmation states
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [focusTarget, setFocusTarget] = useState<{
    lat: number;
    lng: number;
    zoom?: number;
    key?: number;
  } | null>(null);
  const [detectedAddress, setDetectedAddress] = useState("");
  const [locationConfirmed, setLocationConfirmed] = useState(false);
  const [geoBusy, setGeoBusy] = useState(false);
  const [geocodeBusy, setGeocodeBusy] = useState(false);
  const [geoFailure, setGeoFailure] = useState<GeolocationFailure | null>(null);
  const [geocodeNotice, setGeocodeNotice] = useState("");
  const [outsideGbaNotice, setOutsideGbaNotice] = useState(false);

  const geoInFlightRef = useRef(false);
  const geocodeSeqRef = useRef(0);
  const focusNonceRef = useRef(0);
  const userEditedAddressRef = useRef(false);
  const pendingAutoGeocodeRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const [msg, setMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    const load = () => {
      fetchWards().then((list) => {
        if (!active) return;
        setWards(list);
        if (initialWard) {
          const found = list.find(
            (w) =>
              w.name.toLowerCase() === initialWard.toLowerCase() ||
              String(w.wardNumber) === initialWard
          );
          if (found) {
            setWardId((prev) => prev ?? found.id);
            setWardName((prev) => prev || found.name);
            setCorporation((prev) => prev || found.corporation);
            setFocusTarget((prev) =>
              prev
                ? prev
                : found.centroidLat && found.centroidLng
                  ? { lat: found.centroidLat, lng: found.centroidLng, zoom: 14 }
                  : null
            );
          }
        }
      });
    };
    load();
    window.addEventListener(DATA_CHANGE_EVENT, load);
    return () => {
      active = false;
      window.removeEventListener(DATA_CHANGE_EVENT, load);
    };
  }, [initialWard]);

  const syncWardFromCoordinates = useCallback(
    (lat: number, lng: number) => {
      if (wards.length === 0) return;
      const matched = matchPointToGbaWard(lat, lng, wards);
      if (matched) {
        setWardId(matched.id);
        setWardName(matched.name);
        setCorporation(matched.corporation);
        setOutsideGbaNotice(false);
      } else {
        setWardId(null);
        setOutsideGbaNotice(true);
      }
    },
    [wards]
  );

  const applySelectedCoordinates = useCallback(
    async (
      lat: number,
      lng: number,
      options?: {
        zoom?: number;
        presetAddress?: string;
        shouldPan?: boolean;
      }
    ) => {
      const nextLat = Number(lat.toFixed(6));
      const nextLng = Number(lng.toFixed(6));
      const requestSeq = ++geocodeSeqRef.current;
      userEditedAddressRef.current = false;

      setCoords({ lat: nextLat, lng: nextLng });
      setLocationConfirmed(false);
      setGeoFailure(null);
      setGeocodeNotice("");

      if (options?.shouldPan !== false) {
        setFocusTarget({
          lat: nextLat,
          lng: nextLng,
          zoom: options?.zoom ?? 17,
          key: ++focusNonceRef.current,
        });
      }

      syncWardFromCoordinates(nextLat, nextLng);

      if (options?.presetAddress) {
        pendingAutoGeocodeRef.current = false;
        setGeocodeBusy(false);
        setAddress(options.presetAddress);
        setDetectedAddress(options.presetAddress);
        return;
      }

      if (!geocodingLib) {
        pendingAutoGeocodeRef.current = true;
      } else {
        pendingAutoGeocodeRef.current = false;
      }

      setGeocodeBusy(true);
      const rev = await reverseGeocodeCoordinates(geocodingLib, nextLat, nextLng);
      if (!mountedRef.current || requestSeq !== geocodeSeqRef.current) {
        return;
      }
      setGeocodeBusy(false);

      if (rev.ok && rev.formattedAddress) {
        setAddress(rev.formattedAddress);
        setDetectedAddress(rev.formattedAddress);
        setGeocodeNotice("");
      } else {
        setDetectedAddress("");
        if (rev.errorMessage) {
          setGeocodeNotice(rev.errorMessage);
        }
      }
    },
    [geocodingLib, syncWardFromCoordinates]
  );

  useEffect(() => {
    if (!geocodingLib || !coords || !pendingAutoGeocodeRef.current || userEditedAddressRef.current) {
      return;
    }
    pendingAutoGeocodeRef.current = false;
    let active = true;
    const requestSeq = ++geocodeSeqRef.current;
    setGeocodeBusy(true);
    void reverseGeocodeCoordinates(geocodingLib, coords.lat, coords.lng).then((rev) => {
      if (!active || !mountedRef.current || requestSeq !== geocodeSeqRef.current) return;
      setGeocodeBusy(false);
      if (rev.ok && rev.formattedAddress) {
        if (!userEditedAddressRef.current) {
          setAddress(rev.formattedAddress);
        }
        setDetectedAddress(rev.formattedAddress);
        setGeocodeNotice("");
      } else if (rev.errorMessage) {
        setGeocodeNotice(rev.errorMessage);
      }
    });
    return () => {
      active = false;
    };
  }, [geocodingLib, coords]);

  async function handleUseCurrentLocation() {
    if (geoInFlightRef.current) {
      return;
    }

    geoInFlightRef.current = true;
    setGeoBusy(true);
    setGeoFailure(null);
    setGeocodeNotice("");

    try {
      const result = await requestCurrentBrowserPosition();
      if (!mountedRef.current) return;

      if (result.ok) {
        void applySelectedCoordinates(result.lat, result.lng, { zoom: 17, shouldPan: true });
        showToast("Location detected — drag the bright green pin if needed.", "info");
      } else {
        setGeoFailure(result.failure);
      }
    } finally {
      geoInFlightRef.current = false;
      if (mountedRef.current) {
        setGeoBusy(false);
      }
    }
  }

  function handleConfirmLocation() {
    setErrorMsg("");
    if (!address.trim()) {
      setErrorMsg("Please ensure a pickup street address is filled before confirming.");
      showToast("Enter or select your pickup address first.", "error");
      return;
    }
    if (!wardName.trim() && !coords) {
      setErrorMsg("Select your GBA ward or place a pin on the map before confirming.");
      return;
    }
    setLocationConfirmed(true);
    showToast("Pickup location confirmed!");
  }

  const matchedWardForDropdown = useMemo(() => {
    if (!wardName) return null;
    return wards.find((w) => w.name.toLowerCase() === wardName.toLowerCase()) ?? null;
  }, [wards, wardName]);

  const activeWardRecord = useMemo(() => {
    if (wardId) return wards.find((w) => w.id === wardId) ?? matchedWardForDropdown;
    return matchedWardForDropdown;
  }, [wards, wardId, matchedWardForDropdown]);

  const mapsUnavailableMode = !hasApiKey || Boolean(mapsLoadError);
  const hasVerifiedOrFallbackPoint = Boolean(coords) || (mapsUnavailableMode && Boolean(address.trim()));

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMsg("");
    setMsg("");

    if (!locationConfirmed) {
      const msgText =
        "Please pin or enter your pickup address and click 'CONFIRM PICKUP LOCATION' before submitting.";
      setErrorMsg(msgText);
      showToast(msgText, "error");
      return;
    }

    if (!hasVerifiedOrFallbackPoint) {
      setErrorMsg("Please drop your lime-green pickup pin on the map or use GPS location.");
      return;
    }

    if (!wardName.trim()) {
      setErrorMsg("Please select or enter your GBA ward.");
      showToast("Please select or enter your ward.", "error");
      return;
    }

    setBusy(true);
    try {
      const resultMsg = await submitPickupRequest({
        residentName: residentName.trim(),
        phone: phone.trim(),
        address: address.trim(),
        lat: coords?.lat ?? null,
        lng: coords?.lng ?? null,
        wardId: activeWardRecord?.id ?? wardId ?? null,
        wardName: wardName.trim(),
        corporation: activeWardRecord?.corporation || corporation || null,
        wasteCategory,
        preferredDate,
        preferredTimeSlot,
        notes: notes.trim(),
      });

      setMsg(resultMsg);
      showToast(`Pickup scheduled in ${wardName.trim()}!`);
      setPhone("");
      setPreferredDate("");
      setNotes("");
    } catch (err) {
      const errText = err instanceof Error ? err.message : "Could not submit pickup booking.";
      setErrorMsg(errText);
      showToast(errText, "error");
    } finally {
      setBusy(false);
    }
  }

  const activeGuide = CATEGORY_GUIDES[wasteCategory];

  return (
    <div className="container" style={{ paddingBottom: 64 }}>
      <div className="pagehead">
        <span className="eyebrow">Doorstep Collection · Google Maps Precision</span>
        <h1>Schedule a smart e-waste pickup</h1>
        <p className="muted" style={{ margin: 0 }}>
          Pin your exact doorstep with Google Maps, auto-detect your Greater Bengaluru Authority
          (GBA 2025) ward, confirm your pickup spot, and reserve a collection crew window.
        </p>
      </div>

      <div className="pickup-layout">
        <Reveal className="pickup-form-col">
          <form className="form-card" onSubmit={submit}>
            {/* STEP 1: E-WASTE CATEGORY */}
            <div className="pickup-step-card">
              <div className="pickup-step-header">
                <span className="pickup-step-num">Step 1</span>
                <strong>Select E-Waste Category</strong>
              </div>
              <div className="category-chips" role="radiogroup" aria-label="Pickup waste category">
                {PICKUP_CATEGORIES.map((category) => (
                  <button
                    key={category}
                    type="button"
                    className={`category-chip ${wasteCategory === category ? "active" : ""}`}
                    onClick={() => setWasteCategory(category)}
                  >
                    {category}
                  </button>
                ))}
              </div>
            </div>

            {/* STEP 2–6: GOOGLE MAPS DOORSTEP LOCATION PICKER */}
            <div className="pickup-step-card">
              <div className="pickup-step-header">
                <span className="pickup-step-num">Steps 2–6</span>
                <strong>Pinpoint &amp; Confirm Pickup Location</strong>
              </div>

              <div className="pickup-location-explainer">
                <p className="small" style={{ margin: 0, lineHeight: 1.55 }}>
                  Location access is only requested when you click below so we can center the map
                  and detect your exact doorstep address and GBA 2025 ward automatically. You can
                  also search via Google Places or click/drag the marker manually.
                </p>
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 10 }}>
                  <button
                    type="button"
                    className="btn"
                    onClick={handleUseCurrentLocation}
                    disabled={geoBusy}
                  >
                    <LocateFixed size={15} />
                    <span>{geoBusy ? "Detecting GPS…" : "USE MY CURRENT LOCATION"}</span>
                  </button>
                  {matchedWardForDropdown?.centroidLat && matchedWardForDropdown?.centroidLng && (
                    <button
                      type="button"
                      className="btn outline"
                      onClick={() => {
                        void applySelectedCoordinates(
                          matchedWardForDropdown.centroidLat!,
                          matchedWardForDropdown.centroidLng!,
                          { zoom: 15, shouldPan: true }
                        );
                      }}
                    >
                      <Navigation size={14} />
                      <span>Use {matchedWardForDropdown.name} centre</span>
                    </button>
                  )}
                </div>
              </div>

              {geoFailure && (
                <div className="notice" role="status" style={{ marginTop: 12, marginBottom: 0 }}>
                  <div style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
                    <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
                    <div style={{ flex: 1 }}>
                      <strong style={{ display: "block", marginBottom: 4 }}>
                        {geoFailure.title}
                      </strong>
                      <div style={{ lineHeight: 1.5 }}>{geoFailure.message}</div>
                      {geoFailure.instructions && (
                        <div className="small" style={{ marginTop: 6, color: "#dce9e1", lineHeight: 1.45 }}>
                          {geoFailure.instructions}
                        </div>
                      )}
                      {(geoFailure.canRetry || geoFailure.canOpenStandaloneTab) && (
                        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 10 }}>
                          {geoFailure.canRetry && (
                            <button
                              type="button"
                              className="btn outline"
                              style={{ minHeight: 34, padding: "6px 12px", fontSize: 12.5 }}
                              onClick={() => void handleUseCurrentLocation()}
                              disabled={geoBusy}
                            >
                              <RotateCw size={13} />
                              <span>{geoBusy ? "Retrying…" : "Try Again"}</span>
                            </button>
                          )}
                          {geoFailure.canOpenStandaloneTab && typeof window !== "undefined" && (
                            <a
                              href={window.location.href}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="btn outline"
                              style={{ minHeight: 34, padding: "6px 12px", fontSize: 12.5 }}
                            >
                              <ExternalLink size={13} />
                              <span>Open in new tab</span>
                            </a>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {geocodeNotice && (
                <div className="notice" role="status" style={{ marginTop: 12, marginBottom: 0 }}>
                  <div style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
                    <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
                    <span>{geocodeNotice}</span>
                  </div>
                </div>
              )}

              <div style={{ marginTop: 14 }}>
                <MapLoader
                  height={360}
                  wards={wards}
                  showWardBoundaries={true}
                  selectedWardId={activeWardRecord?.id ?? null}
                  onSelectWard={(w) => {
                    setWardId(w.id);
                    setWardName(w.name);
                    setCorporation(w.corporation);
                    setOutsideGbaNotice(false);
                  }}
                  showCentres={false}
                  showRecyclers={false}
                  showBins={false}
                  pickupLocation={
                    coords
                      ? {
                          lat: coords.lat,
                          lng: coords.lng,
                          address: address || detectedAddress,
                          wardLabel: wardName
                            ? `${wardName}${corporation ? ` · ${corporation}` : ""}`
                            : undefined,
                        }
                      : null
                  }
                  draggablePickupPin={true}
                  onPickupLocationChange={(lat, lng) => {
                    void applySelectedCoordinates(lat, lng, { shouldPan: false });
                  }}
                  focusTarget={focusTarget}
                  onMapClick={(lat, lng) => {
                    void applySelectedCoordinates(lat, lng, { shouldPan: false });
                  }}
                  enablePlaceSearch={true}
                  searchPlaceholder="Search apartment, street, or locality in Bengaluru…"
                  onPlaceSelect={(place) => {
                    void applySelectedCoordinates(place.lat, place.lng, {
                      zoom: 17,
                      presetAddress: place.address,
                      shouldPan: true,
                    });
                  }}
                />
              </div>

              <div className="pickup-pin-telemetry">
                <div>
                  <span className="small">Pin Status:</span>{" "}
                  {coords ? (
                    <strong className="mono-num" style={{ color: "#a3e635" }}>
                      {coords.lat.toFixed(5)}, {coords.lng.toFixed(5)}
                    </strong>
                  ) : (
                    <span className="small" style={{ color: "#fbbf24" }}>
                      No pin placed yet — click GPS button, search, or click on map
                    </span>
                  )}
                </div>
                {geocodeBusy && (
                  <span className="small" style={{ color: "#6ee7b7" }}>
                    Resolving street address…
                  </span>
                )}
              </div>

              {detectedAddress && (
                <div className="pickup-detected-badge">
                  <MapPin size={14} color="#a3e635" style={{ flexShrink: 0, marginTop: 2 }} />
                  <div>
                    <span className="small" style={{ color: "#a7f3d0", fontWeight: 700 }}>
                      Detected Google Maps Address:
                    </span>
                    <div style={{ fontSize: 13 }}>{detectedAddress}</div>
                  </div>
                </div>
              )}

              <div className="form-group" style={{ marginTop: 14 }}>
                <label htmlFor="pickup-address">
                  Doorstep Pickup Address (editable flat/floor details)
                </label>
                <textarea
                  id="pickup-address"
                  rows={2}
                  value={address}
                  onChange={(e) => {
                    userEditedAddressRef.current = true;
                    setAddress(e.target.value);
                    setLocationConfirmed(false);
                  }}
                  placeholder="House/flat number, building name, street, landmark"
                  required
                />
              </div>

              <div className="form-row">
                <div className="form-group" style={{ marginBottom: 8 }}>
                  <label htmlFor="pickup-ward">
                    GBA 2025 Ward{" "}
                    {activeWardRecord ? (
                      <span style={{ color: "#6ee7b7", fontWeight: 600 }}>
                        · #{activeWardRecord.wardNumber ?? activeWardRecord.id}
                      </span>
                    ) : null}
                  </label>
                  <input
                    id="pickup-ward"
                    list="pickup-ward-list"
                    value={wardName}
                    onChange={(e) => {
                      const val = e.target.value;
                      setWardName(val);
                      const match = wards.find(
                        (w) => w.name.toLowerCase() === val.trim().toLowerCase()
                      );
                      setWardId(match?.id ?? null);
                      setCorporation(match?.corporation ?? "");
                      setLocationConfirmed(false);
                    }}
                    placeholder="Auto-detected from pin or select ward"
                    required
                  />
                  <datalist id="pickup-ward-list">
                    {wards.map((w) => (
                      <option key={w.id} value={w.name} />
                    ))}
                  </datalist>
                </div>

                <div className="form-group" style={{ marginBottom: 8 }}>
                  <label>City Corporation</label>
                  <input
                    value={
                      corporation ||
                      activeWardRecord?.corporation ||
                      (outsideGbaNotice
                        ? "Unavailable / Outside GBA 2025 polygon"
                        : "Auto-detected on pin placement")
                    }
                    readOnly
                    className="readonly-field"
                  />
                </div>
              </div>

              {outsideGbaNotice && (
                <div className="notice" style={{ marginTop: 8, marginBottom: 8 }}>
                  Coordinates fall outside the 369 notified GBA 2025 ward polygons. Coordinates are
                  still saved — please confirm or type your nearest ward/locality name above.
                </div>
              )}

              <div className="pickup-confirm-bar">
                <button
                  type="button"
                  className={`btn ${locationConfirmed ? "light" : ""}`}
                  onClick={handleConfirmLocation}
                  disabled={!address.trim() || (!coords && !mapsUnavailableMode)}
                >
                  <CheckCircle2 size={16} />
                  <span>
                    {locationConfirmed
                      ? "PICKUP LOCATION CONFIRMED"
                      : "CONFIRM PICKUP LOCATION"}
                  </span>
                </button>
                <span
                  className="small"
                  style={{
                    color: locationConfirmed
                      ? "#a3e635"
                      : !coords && !mapsUnavailableMode
                        ? "#fbbf24"
                        : "#98aea2",
                  }}
                >
                  {locationConfirmed
                    ? "Verified coordinates locked for scheduling"
                    : !coords && !mapsUnavailableMode
                      ? "Place your pickup pin on the map (GPS, search, or click) first"
                      : !address.trim()
                        ? "Enter doorstep street address above before confirming"
                        : "Adjust pin if needed, then click Confirm"}
                </span>
              </div>
            </div>

            {/* STEP 7: CONTACT, DATE & TIME SLOT */}
            <div className="pickup-step-card">
              <div className="pickup-step-header">
                <span className="pickup-step-num">Step 7</span>
                <strong>Contact &amp; Pickup Schedule</strong>
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label htmlFor="pickup-name">Your name</label>
                  <input
                    id="pickup-name"
                    value={residentName}
                    onChange={(e) => setResidentName(e.target.value)}
                    placeholder="Full name"
                    required
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="pickup-phone">Phone number</label>
                  <input
                    id="pickup-phone"
                    type="tel"
                    pattern="[0-9+ -]{8,16}"
                    placeholder="+91 98450 00000"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label htmlFor="pickup-date">Preferred date</label>
                  <input
                    id="pickup-date"
                    type="date"
                    min={new Date().toISOString().slice(0, 10)}
                    value={preferredDate}
                    onChange={(e) => setPreferredDate(e.target.value)}
                    required
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="pickup-slot">Preferred time slot</label>
                  <select
                    id="pickup-slot"
                    value={preferredTimeSlot}
                    onChange={(e) => setPreferredTimeSlot(e.target.value)}
                  >
                    {TIME_SLOTS.map((slot) => (
                      <option key={slot} value={slot}>
                        {slot}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="form-group" style={{ marginBottom: 0 }}>
                <label htmlFor="pickup-notes">Notes (optional)</label>
                <textarea
                  id="pickup-notes"
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Approx item count, gate code, or lift access details…"
                />
              </div>
            </div>

            {/* STEP 8: PRE-SUBMISSION SUMMARY & SUBMIT */}
            <div className="pickup-summary-card">
              <div className="pickup-step-header" style={{ marginBottom: 8 }}>
                <span className="pickup-step-num">Step 8</span>
                <strong>Booking Summary</strong>
              </div>
              <div className="pickup-summary-grid">
                <div>
                  <span className="small">Category</span>
                  <strong>{wasteCategory}</strong>
                </div>
                <div>
                  <span className="small">GBA Ward &amp; Corp</span>
                  <strong>
                    {wardName || "Not set"}
                    {corporation ? ` · ${corporation.replace(" City Corporation", "")}` : ""}
                  </strong>
                </div>
                <div>
                  <span className="small">Schedule</span>
                  <strong className="mono-num">
                    {preferredDate || "Select date"} ·{" "}
                    <Clock size={11} style={{ display: "inline", verticalAlign: "middle" }} />{" "}
                    {preferredTimeSlot.split(" · ")[0]}
                  </strong>
                </div>
                <div>
                  <span className="small">Pin Status</span>
                  <strong
                    className="mono-num"
                    style={{ color: locationConfirmed ? "#a3e635" : "#fbbf24" }}
                  >
                    {locationConfirmed
                      ? coords
                        ? `Confirmed (${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)})`
                        : "Confirmed (Manual Address)"
                      : "Confirmation Required"}
                  </strong>
                </div>
              </div>
              {address && (
                <div className="small" style={{ marginTop: 8, color: "#dce9e1" }}>
                  <strong>Address:</strong> {address}
                </div>
              )}
            </div>

            {errorMsg && (
              <div className="auth-error" role="alert" style={{ marginTop: 14, marginBottom: 14 }}>
                {errorMsg}
              </div>
            )}

            <div style={{ marginTop: 16 }}>
              <MagneticButton
                type="submit"
                className="btn"
                disabled={busy || !locationConfirmed}
              >
                {busy ? "Scheduling pickup…" : "Submit Pickup Request"}
              </MagneticButton>
            </div>

            {msg && (
              <div className="auth-success" role="status" style={{ marginTop: 14 }}>
                {msg}{" "}
                <Link to="/dashboard" style={{ fontWeight: 700, textDecoration: "underline" }}>
                  Track on dashboard →
                </Link>
              </div>
            )}
          </form>
        </Reveal>

        <Reveal delayMs={70} className="pickup-preview-col">
          <aside className="card pickup-preview-panel" aria-label="Selected category 3D preview">
            <div className="pickup-preview-header">
              <div className="pickup-preview-meta">
                <span>Interactive 3D Preview</span>
                <span aria-hidden="true">·</span>
                <span>{wasteCategory}</span>
                <span aria-hidden="true">·</span>
                <span className="mono-num">+100 eco pts</span>
              </div>
              <AnimatePresence mode="wait">
                <motion.div
                  key={wasteCategory}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.22, ease: MOTION_EASE }}
                >
                  <h2 style={{ margin: "6px 0 6px", fontSize: 21 }}>{activeGuide.title}</h2>
                  <p className="muted" style={{ margin: 0, fontSize: 13.5, lineHeight: 1.55 }}>
                    {activeGuide.summary}
                  </p>
                </motion.div>
              </AnimatePresence>
            </div>

            <div className="pickup-3d-frame">
              <Suspense
                fallback={
                  <div className="pickup-3d-fallback" aria-hidden="true">
                    <EcoWardLogo size={96} variant="hero" />
                  </div>
                }
              >
                <PickupCategoryScene3D category={wasteCategory} />
              </Suspense>
            </div>

            <AnimatePresence mode="wait">
              <motion.div
                key={`guide-${wasteCategory}`}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.24, ease: MOTION_EASE }}
                className="pickup-guide-body"
              >
                <div className="pickup-guide-block">
                  <div className="pickup-guide-kicker">
                    <PackageCheck size={14} />
                    <span>Recoverable hardware &amp; materials</span>
                  </div>
                  <div className="pickup-materials-line">{activeGuide.recoveredMaterials}</div>
                </div>

                <div className="pickup-guide-block">
                  <div className="pickup-guide-kicker">
                    <ShieldCheck size={14} />
                    <span>Before the collection crew arrives</span>
                  </div>
                  <ul className="pickup-checklist">
                    {activeGuide.checklist.map((step) => (
                      <li key={step}>
                        <Check size={14} className="pickup-check-icon" aria-hidden="true" />
                        <span>{step}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="pickup-guide-footer">
                  <RotateCw size={13} aria-hidden="true" />
                  <span>
                    Select any waste category chip on the left to morph the 3D hardware preview.
                  </span>
                </div>
              </motion.div>
            </AnimatePresence>
          </aside>
        </Reveal>
      </div>
    </div>
  );
}
