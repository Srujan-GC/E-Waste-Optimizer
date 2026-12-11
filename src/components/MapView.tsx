import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  AdvancedMarker,
  ControlPosition,
  InfoWindow,
  Map as GoogleMap,
  MapControl,
  useMap,
  useMapsLibrary,
} from "@vis.gl/react-google-maps";
import { MarkerClusterer, type ClusterStats } from "@googlemaps/markerclusterer";
import type { Feature, FeatureCollection, Geometry } from "geojson";
import {
  AlertTriangle,
  Compass,
  ExternalLink,
  Layers,
  MapPin,
  Navigation,
  Phone,
  Route as RouteIcon,
  ShieldCheck,
  X,
} from "lucide-react";
import {
  GOOGLE_MAPS_ATTRIBUTION_IDS,
  useGoogleMapsStatus,
} from "@/components/GoogleMapsContext";
import type {
  Centre,
  DwccCentre,
  EwasteBin,
  PickupBooking,
  RecyclerRecord,
  Ward,
} from "@/lib/data";
import { formatFillLabel } from "@/lib/data";
import {
  buildGoogleMapsDirectionsUrl,
  dispatchQuotaExceededIfMatched,
} from "@/lib/googleGeocoding";

export type MapViewProps = {
  wards?: Ward[];
  showWardBoundaries?: boolean;
  selectedWardId?: number | null;
  onSelectWard?: (ward: Ward) => void;
  centres?: Centre[];
  recyclers?: RecyclerRecord[];
  dwccs?: DwccCentre[];
  bins?: EwasteBin[];
  pickups?: PickupBooking[];
  showCentres?: boolean;
  showRecyclers?: boolean;
  showDwccs?: boolean;
  showBins?: boolean;
  showPickups?: boolean;
  userLocation?: { lat: number; lng: number } | null;
  pickupLocation?: {
    lat: number;
    lng: number;
    address?: string;
    wardLabel?: string;
  } | null;
  draggablePickupPin?: boolean;
  onPickupLocationChange?: (lat: number, lng: number) => void;
  draftPin?: { lat: number; lng: number } | null;
  selectedBinId?: number | string | null;
  focusTarget?: { lat: number; lng: number; zoom?: number; key?: number } | null;
  onMapClick?: (lat: number, lng: number) => void;
  onSelectBin?: (bin: EwasteBin) => void;
  onSelectRecycler?: (recycler: RecyclerRecord) => void;
  enablePlaceSearch?: boolean;
  searchPlaceholder?: string;
  onPlaceSelect?: (place: {
    lat: number;
    lng: number;
    address: string;
    name?: string;
  }) => void;
  height?: number | string;
};

type WardFeatureProps = {
  id: number;
  wardNumber?: number;
  name: string;
  corporation: string;
  zone?: string;
  division?: string;
};

type PopupState =
  | {
      kind: "centre";
      lat: number;
      lng: number;
      centre: Centre;
    }
  | {
      kind: "recycler";
      lat: number;
      lng: number;
      recycler: RecyclerRecord;
    }
  | {
      kind: "dwcc";
      lat: number;
      lng: number;
      dwcc: DwccCentre;
    }
  | {
      kind: "bin";
      lat: number;
      lng: number;
      bin: EwasteBin;
    }
  | {
      kind: "pickup";
      lat: number;
      lng: number;
      booking: PickupBooking;
    }
  | {
      kind: "user_pickup";
      lat: number;
      lng: number;
      address?: string;
      wardLabel?: string;
    }
  | {
      kind: "user_ref";
      lat: number;
      lng: number;
    }
  | {
      kind: "draft";
      lat: number;
      lng: number;
    };

type RoutePreviewInfo = {
  distanceKm: number;
  durationText: string;
  destinationName: string;
};

const BENGALURU_CENTER = { lat: 12.9716, lng: 77.5946 };

function getBinColor(bin: EwasteBin): string {
  if (
    bin.verificationStatus === "HISTORICAL" ||
    bin.verificationStatus === "PENDING_VERIFICATION" ||
    bin.operationalStatus === "awaiting_verification"
  ) {
    return "#64748b";
  }
  if (bin.operationalStatus === "inactive" || bin.status === "maintenance") return "#ef4444";
  if (bin.status === "needs_pickup" || (bin.fill != null && bin.fill >= 80)) return "#f43f5e";
  if (bin.fill != null && bin.fill >= 50) return "#f59e0b";
  return "#10b981";
}

function formatBinStatus(bin: EwasteBin): string {
  if (bin.verificationStatus === "HISTORICAL") return "Historical archive";
  if (bin.operationalStatus === "inactive") return "Inactive";
  if (bin.status === "maintenance") return "Maintenance";
  if (bin.status === "needs_pickup" || (bin.fill != null && bin.fill >= 80)) return "Needs pickup";
  return "Active verified";
}

function createCentreMarkerElement(verified: boolean, label: string): HTMLDivElement {
  const wrap = document.createElement("div");
  wrap.title = label;
  wrap.style.cursor = "pointer";
  if (verified) {
    // Purple marker for verified KSPCB / PRO collection centres
    wrap.style.width = "26px";
    wrap.style.height = "26px";
    wrap.style.borderRadius = "50% 50% 50% 0";
    wrap.style.transform = "rotate(-45deg)";
    wrap.style.background = "linear-gradient(135deg, #7c3aed, #a855f7)";
    wrap.style.border = "2.5px solid #f3e8ff";
    wrap.style.boxShadow = "0 4px 14px rgba(168, 85, 247, 0.55)";
    wrap.style.display = "flex";
    wrap.style.alignItems = "center";
    wrap.style.justifyContent = "center";
    const dot = document.createElement("span");
    dot.style.transform = "rotate(45deg)";
    dot.style.color = "#ffffff";
    dot.style.fontSize = "11px";
    dot.style.fontWeight = "900";
    dot.style.fontFamily = "'JetBrains Mono', monospace";
    dot.textContent = "C";
    wrap.appendChild(dot);
  } else {
    // Grey marker for unverified / historical facilities
    wrap.style.width = "24px";
    wrap.style.height = "24px";
    wrap.style.borderRadius = "8px";
    wrap.style.background = "linear-gradient(135deg, #475569, #94a3b8)";
    wrap.style.border = "2px solid #f1f5f9";
    wrap.style.boxShadow = "0 3px 10px rgba(15, 23, 42, 0.45)";
    wrap.style.display = "flex";
    wrap.style.alignItems = "center";
    wrap.style.justifyContent = "center";
    wrap.style.color = "#0f172a";
    wrap.style.fontWeight = "900";
    wrap.style.fontSize = "12px";
    wrap.style.fontFamily = "'JetBrains Mono', monospace";
    wrap.textContent = "?";
  }
  return wrap;
}

function createDwccMarkerElement(label: string): HTMLDivElement {
  // Orange marker for BBMP Dry Waste Collection Centres (DWCC)
  const wrap = document.createElement("div");
  wrap.title = label;
  wrap.style.cursor = "pointer";
  wrap.style.width = "25px";
  wrap.style.height = "25px";
  wrap.style.borderRadius = "50% 50% 50% 0";
  wrap.style.transform = "rotate(-45deg)";
  wrap.style.background = "linear-gradient(135deg, #c2410c, #f97316)";
  wrap.style.border = "2.5px solid #ffedd5";
  wrap.style.boxShadow = "0 4px 14px rgba(249, 115, 22, 0.55)";
  wrap.style.display = "flex";
  wrap.style.alignItems = "center";
  wrap.style.justifyContent = "center";

  const span = document.createElement("span");
  span.style.transform = "rotate(45deg)";
  span.style.color = "#ffffff";
  span.style.fontWeight = "900";
  span.style.fontSize = "11px";
  span.style.fontFamily = "'JetBrains Mono', monospace";
  span.textContent = "D";
  wrap.appendChild(span);
  return wrap;
}

function createRecyclerMarkerElement(label: string): HTMLDivElement {
  // Blue marker for verified registered recycling facilities (CPCB)
  const wrap = document.createElement("div");
  wrap.title = label;
  wrap.style.cursor = "pointer";
  wrap.style.width = "24px";
  wrap.style.height = "24px";
  wrap.style.borderRadius = "7px";
  wrap.style.transform = "rotate(45deg)";
  wrap.style.background = "linear-gradient(135deg, #0284c7, #38bdf8)";
  wrap.style.border = "2px solid #e0f2fe";
  wrap.style.boxShadow = "0 4px 12px rgba(56, 189, 248, 0.48)";
  wrap.style.display = "flex";
  wrap.style.alignItems = "center";
  wrap.style.justifyContent = "center";

  const span = document.createElement("span");
  span.style.transform = "rotate(-45deg)";
  span.style.color = "#04121b";
  span.style.fontWeight = "900";
  span.style.fontSize = "11px";
  span.style.fontFamily = "'JetBrains Mono', monospace";
  span.textContent = "R";
  wrap.appendChild(span);
  return wrap;
}

// =========================================================================
// CAMERA CONTROLLER
// =========================================================================
function MapCameraController({
  focusTarget,
  selectedBin,
}: {
  focusTarget?: { lat: number; lng: number; zoom?: number; key?: number } | null;
  selectedBin?: EwasteBin | null;
}) {
  const map = useMap();

  const targetLat = selectedBin ? selectedBin.lat : focusTarget?.lat ?? null;
  const targetLng = selectedBin ? selectedBin.lng : focusTarget?.lng ?? null;
  const targetZoom = selectedBin ? 14 : focusTarget?.zoom ?? 12;
  const focusKey = focusTarget?.key ?? 0;

  useEffect(() => {
    if (!map || targetLat == null || targetLng == null) return;
    map.panTo({ lat: targetLat, lng: targetLng });
    const currentZoom = map.getZoom() ?? 11;
    if (selectedBin) {
      if (currentZoom < targetZoom) map.setZoom(targetZoom);
    } else if (focusTarget?.zoom != null) {
      map.setZoom(targetZoom);
    }
  }, [map, targetLat, targetLng, targetZoom, selectedBin, focusTarget?.zoom, focusKey]);

  return null;
}

// =========================================================================
// GBA 2025 GEOJSON WARD POLYGONS (Google Maps Data Layer)
// =========================================================================
function GbaWardsDataLayer({
  wards,
  showWardBoundaries,
  selectedWardId,
  onSelectWard,
  onHoverWard,
}: {
  wards: Ward[];
  showWardBoundaries: boolean;
  selectedWardId: number | null;
  onSelectWard?: (ward: Ward) => void;
  onHoverWard: (label: string | null) => void;
}) {
  const map = useMap();
  const addedFeaturesRef = useRef<google.maps.Data.Feature[]>([]);
  const hoveredWardIdRef = useRef<number | null>(null);
  const selectedWardIdRef = useRef<number | null>(selectedWardId);
  const onSelectWardRef = useRef(onSelectWard);
  const onHoverWardRef = useRef(onHoverWard);

  useEffect(() => {
    selectedWardIdRef.current = selectedWardId;
    onSelectWardRef.current = onSelectWard;
    onHoverWardRef.current = onHoverWard;
  });

  const wardLookup = useMemo(() => {
    const record: Record<number, Ward> = {};
    for (const w of wards) {
      record[w.id] = w;
    }
    return record;
  }, [wards]);

  const wardLookupRef = useRef(wardLookup);
  useEffect(() => {
    wardLookupRef.current = wardLookup;
  }, [wardLookup]);

  const wardFeatureCollection = useMemo<
    FeatureCollection<Geometry, WardFeatureProps> | null
  >(() => {
    if (!showWardBoundaries || wards.length === 0) return null;
    const features: Array<Feature<Geometry, WardFeatureProps>> = [];
    for (const w of wards) {
      if (!w.boundaryGeojson) continue;
      features.push({
        type: "Feature",
        properties: {
          id: w.id,
          wardNumber: w.wardNumber,
          name: w.name,
          corporation: w.corporation,
          zone: w.zone,
          division: w.division,
        },
        geometry: w.boundaryGeojson as unknown as Geometry,
      });
    }
    return features.length > 0 ? { type: "FeatureCollection", features } : null;
  }, [wards, showWardBoundaries]);

  const applyDataStyle = useCallback(() => {
    if (!map) return;
    map.data.setStyle((feature) => {
      const fid = Number(feature.getProperty("id"));
      const isSelected = selectedWardIdRef.current === fid;
      const isHovered = hoveredWardIdRef.current === fid;
      if (isSelected) {
        return {
          strokeColor: "#a3e635",
          strokeWeight: 2.8,
          strokeOpacity: 0.96,
          fillColor: "#a3e635",
          fillOpacity: 0.16,
          zIndex: 5,
        };
      }
      if (isHovered) {
        return {
          strokeColor: "#6ee7b7",
          strokeWeight: 2.0,
          strokeOpacity: 0.88,
          fillColor: "#10b981",
          fillOpacity: 0.12,
          zIndex: 3,
        };
      }
      return {
        strokeColor: "#34d399",
        strokeWeight: 1.0,
        strokeOpacity: 0.55,
        fillColor: "#10b981",
        fillOpacity: 0.04,
        zIndex: 1,
      };
    });
  }, [map]);

  useEffect(() => {
    if (!map) return;

    // Remove previously loaded GeoJSON features cleanly
    for (const feat of addedFeaturesRef.current) {
      map.data.remove(feat);
    }
    addedFeaturesRef.current = [];

    if (wardFeatureCollection) {
      addedFeaturesRef.current = map.data.addGeoJson(
        wardFeatureCollection as unknown as object
      );
      applyDataStyle();
    }

    const clickListener = map.data.addListener(
      "click",
      (event: google.maps.Data.MouseEvent) => {
        const fid = Number(event.feature.getProperty("id"));
        const target = wardLookupRef.current[fid];
        if (target) onSelectWardRef.current?.(target);
      }
    );

    const overListener = map.data.addListener(
      "mouseover",
      (event: google.maps.Data.MouseEvent) => {
        const fid = Number(event.feature.getProperty("id"));
        hoveredWardIdRef.current = fid;
        const wardNumber = event.feature.getProperty("wardNumber");
        const name = String(event.feature.getProperty("name") || "");
        const corp = String(event.feature.getProperty("corporation") || "");
        onHoverWardRef.current(
          wardNumber ? `GBA Ward #${wardNumber} · ${name} (${corp})` : `${name} (${corp})`
        );
        applyDataStyle();
      }
    );

    const outListener = map.data.addListener("mouseout", () => {
      hoveredWardIdRef.current = null;
      onHoverWardRef.current(null);
      applyDataStyle();
    });

    return () => {
      google.maps.event.removeListener(clickListener);
      google.maps.event.removeListener(overListener);
      google.maps.event.removeListener(outListener);
      for (const feat of addedFeaturesRef.current) {
        map.data.remove(feat);
      }
      addedFeaturesRef.current = [];
    };
  }, [map, wardFeatureCollection, applyDataStyle]);

  useEffect(() => {
    applyDataStyle();
  }, [selectedWardId, applyDataStyle]);

  return null;
}

// =========================================================================
// CLUSTERED FACILITY MARKERS (@googlemaps/markerclusterer + AdvancedMarkerElement)
// =========================================================================
function ClusteredFacilityMarkers({
  centres,
  recyclers,
  dwccs = [],
  showCentres,
  showRecyclers,
  showDwccs = true,
  onSelectFacility,
}: {
  centres: Array<Centre & { lat: number; lng: number }>;
  recyclers: Array<RecyclerRecord & { latitude: number; longitude: number }>;
  dwccs?: Array<DwccCentre & { lat: number; lng: number }>;
  showCentres: boolean;
  showRecyclers: boolean;
  showDwccs?: boolean;
  onSelectFacility: (popup: PopupState) => void;
}) {
  const map = useMap();
  const markerLib = useMapsLibrary("marker");
  const clustererRef = useRef<MarkerClusterer | null>(null);
  const markersRef = useRef<google.maps.marker.AdvancedMarkerElement[]>([]);
  const onSelectRef = useRef(onSelectFacility);

  useEffect(() => {
    onSelectRef.current = onSelectFacility;
  }, [onSelectFacility]);

  useEffect(() => {
    if (!map || !markerLib) return;

    // Clear previous markers & clusterer cleanly
    if (clustererRef.current) {
      clustererRef.current.clearMarkers();
      clustererRef.current.setMap(null);
      clustererRef.current = null;
    }
    for (const m of markersRef.current) {
      m.map = null;
    }
    markersRef.current = [];

    const nextMarkers: google.maps.marker.AdvancedMarkerElement[] = [];

    if (showCentres) {
      for (const c of centres) {
        const isVerified = c.verified && c.verificationStatus !== "unverified_listing";
        const content = createCentreMarkerElement(isVerified, c.name);
        const marker = new markerLib.AdvancedMarkerElement({
          position: { lat: c.lat, lng: c.lng },
          content,
          title: c.name,
        });
        marker.addListener("click", () => {
          onSelectRef.current({
            kind: "centre",
            lat: c.lat,
            lng: c.lng,
            centre: c,
          });
        });
        nextMarkers.push(marker);
      }
    }

    if (showRecyclers) {
      for (const r of recyclers) {
        const content = createRecyclerMarkerElement(r.recyclerName);
        const marker = new markerLib.AdvancedMarkerElement({
          position: { lat: r.latitude, lng: r.longitude },
          content,
          title: r.recyclerName,
        });
        marker.addListener("click", () => {
          onSelectRef.current({
            kind: "recycler",
            lat: r.latitude,
            lng: r.longitude,
            recycler: r,
          });
        });
        nextMarkers.push(marker);
      }
    }

    if (showDwccs && dwccs) {
      for (const d of dwccs) {
        const content = createDwccMarkerElement(d.name);
        const marker = new markerLib.AdvancedMarkerElement({
          position: { lat: d.lat, lng: d.lng },
          content,
          title: d.name,
        });
        marker.addListener("click", () => {
          onSelectRef.current({
            kind: "dwcc",
            lat: d.lat,
            lng: d.lng,
            dwcc: d,
          });
        });
        nextMarkers.push(marker);
      }
    }

    markersRef.current = nextMarkers;

    if (nextMarkers.length > 0) {
      clustererRef.current = new MarkerClusterer({
        map,
        markers: nextMarkers,
        renderer: {
          render: ({ count, position }, stats: ClusterStats) => {
            const isLarge = count > Math.max(8, stats.clusters.markers.mean);
            const el = document.createElement("div");
            el.className = "gmp-cluster-badge";
            el.style.width = isLarge ? "42px" : "36px";
            el.style.height = isLarge ? "42px" : "36px";
            el.style.borderRadius = "999px";
            el.style.display = "flex";
            el.style.alignItems = "center";
            el.style.justifyContent = "center";
            el.style.fontWeight = "800";
            el.style.fontSize = isLarge ? "13px" : "12px";
            el.style.fontFamily = "'JetBrains Mono', monospace";
            el.style.color = "#04140d";
            el.style.background = isLarge
              ? "linear-gradient(135deg, #34d399, #a3e635)"
              : "linear-gradient(135deg, #38bdf8, #34d399)";
            el.style.border = "2.5px solid #ecfdf5";
            el.style.boxShadow = "0 6px 18px rgba(0, 0, 0, 0.45)";
            el.textContent = String(count);

            return new markerLib.AdvancedMarkerElement({
              position,
              content: el,
              zIndex: 1000 + count,
            });
          },
        },
      });
    }

    return () => {
      if (clustererRef.current) {
        clustererRef.current.clearMarkers();
        clustererRef.current.setMap(null);
        clustererRef.current = null;
      }
      for (const m of markersRef.current) {
        m.map = null;
      }
      markersRef.current = [];
    };
  }, [map, markerLib, centres, recyclers, dwccs, showCentres, showRecyclers, showDwccs]);

  return null;
}

// =========================================================================
// PLACES AUTOCOMPLETE WEB COMPONENT (Imperative Mount per CF8)
// =========================================================================
function PlaceAutocompleteControl({
  placeholder,
  onPlaceSelect,
}: {
  placeholder: string;
  onPlaceSelect?: (place: {
    lat: number;
    lng: number;
    address: string;
    name?: string;
  }) => void;
}) {
  const map = useMap();
  const placesLibrary = useMapsLibrary("places");
  const containerRef = useRef<HTMLDivElement>(null);
  const onPlaceSelectRef = useRef(onPlaceSelect);

  useEffect(() => {
    onPlaceSelectRef.current = onPlaceSelect;
  }, [onPlaceSelect]);

  useEffect(() => {
    const container = containerRef.current;
    if (!map || !placesLibrary || !container) return;

    const autocomplete = new placesLibrary.PlaceAutocompleteElement({
      includedRegionCodes: ["in"],
      locationBias: {
        south: 12.6,
        west: 77.2,
        north: 13.35,
        east: 77.95,
      },
    });
    autocomplete.setAttribute("placeholder", placeholder);
    autocomplete.style.width = "100%";
    container.innerHTML = "";
    container.appendChild(autocomplete);

    const handleSelect = (e: Event) => {
      const event = e as google.maps.places.PlacePredictionSelectEvent;
      if (!event?.placePrediction) return;
      const place = event.placePrediction.toPlace();
      void place
        .fetchFields({
          fields: ["location", "viewport", "displayName", "formattedAddress"],
        })
        .then(() => {
          if (place.viewport) {
            map.fitBounds(place.viewport);
          } else if (place.location) {
            map.panTo(place.location);
            map.setZoom(16);
          }
          if (place.location) {
            const lat = place.location.lat();
            const lng = place.location.lng();
            const formatted =
              place.formattedAddress ||
              (place.displayName ? String(place.displayName) : "");
            onPlaceSelectRef.current?.({
              lat: Number(lat.toFixed(6)),
              lng: Number(lng.toFixed(6)),
              address: formatted,
              name: place.displayName ? String(place.displayName) : undefined,
            });
          }
        })
        .catch((err: unknown) => {
          dispatchQuotaExceededIfMatched(err);
        });
    };

    autocomplete.addEventListener("gmp-select", handleSelect);
    return () => {
      autocomplete.removeEventListener("gmp-select", handleSelect);
      if (container) container.innerHTML = "";
    };
  }, [map, placesLibrary, placeholder]);

  return (
    <div className="gmp-autocomplete-wrap" ref={containerRef} />
  );
}

// =========================================================================
// MAIN REUSABLE GOOGLE MAPS VIEW
// =========================================================================
export default function MapView({
  wards = [],
  showWardBoundaries = true,
  selectedWardId = null,
  onSelectWard,
  centres = [],
  recyclers = [],
  dwccs = [],
  bins = [],
  pickups = [],
  showCentres = true,
  showRecyclers = true,
  showDwccs = true,
  showBins = true,
  showPickups = false,
  userLocation = null,
  pickupLocation = null,
  draggablePickupPin = false,
  onPickupLocationChange,
  draftPin = null,
  selectedBinId = null,
  focusTarget = null,
  onMapClick,
  onSelectBin,
  onSelectRecycler,
  enablePlaceSearch = true,
  searchPlaceholder = "Search Bengaluru street, landmark, or pincode…",
  onPlaceSelect,
  height = 490,
}: MapViewProps) {
  const { hasApiKey, mapsLoadError } = useGoogleMapsStatus();
  const [mapTypeId, setMapTypeId] = useState<"roadmap" | "hybrid">("roadmap");
  const [hoveredWardLabel, setHoveredWardLabel] = useState<string | null>(null);
  const [activePopup, setActivePopup] = useState<PopupState | null>(null);
  const [routeInfo, setRouteInfo] = useState<RoutePreviewInfo | null>(null);
  const [routeBusy, setRouteBusy] = useState(false);
  const [routeError, setRouteError] = useState("");

  const map = useMap();
  const routesLib = useMapsLibrary("routes");
  const routePolylineRef = useRef<google.maps.Polyline | null>(null);

  const selectedBin = useMemo(
    () => bins.find((b) => selectedBinId != null && String(b.id) === String(selectedBinId)) ?? null,
    [bins, selectedBinId]
  );

  const mappedCentres = useMemo(
    () =>
      centres.filter(
        (c): c is Centre & { lat: number; lng: number } =>
          c.lat != null &&
          c.lng != null &&
          Number.isFinite(c.lat) &&
          Number.isFinite(c.lng)
      ),
    [centres]
  );

  const mappedRecyclers = useMemo(
    () =>
      recyclers.filter(
        (r): r is RecyclerRecord & { latitude: number; longitude: number } =>
          r.latitude != null &&
          r.longitude != null &&
          Number.isFinite(r.latitude) &&
          Number.isFinite(r.longitude)
      ),
    [recyclers]
  );

  const mappedDwccs = useMemo(
    () =>
      dwccs.filter(
        (d): d is DwccCentre & { lat: number; lng: number } =>
          d.lat != null &&
          d.lng != null &&
          Number.isFinite(d.lat) &&
          Number.isFinite(d.lng)
      ),
    [dwccs]
  );

  const mappedBins = useMemo(
    () =>
      bins.filter(
        (b): b is EwasteBin & { lat: number; lng: number } =>
          b.lat != null &&
          b.lng != null &&
          Number.isFinite(b.lat) &&
          Number.isFinite(b.lng)
      ),
    [bins]
  );

  const mappedPickups = useMemo(
    () =>
      pickups.filter(
        (p): p is PickupBooking & { lat: number; lng: number } =>
          p.lat != null &&
          p.lng != null &&
          Number.isFinite(p.lat) &&
          Number.isFinite(p.lng)
      ),
    [pickups]
  );

  const originForDirections = pickupLocation ?? userLocation ?? null;

  const clearRoutePreview = useCallback(() => {
    if (routePolylineRef.current) {
      routePolylineRef.current.setMap(null);
      routePolylineRef.current = null;
    }
    setRouteInfo(null);
    setRouteError("");
  }, []);

  useEffect(() => {
    return () => {
      if (routePolylineRef.current) {
        routePolylineRef.current.setMap(null);
        routePolylineRef.current = null;
      }
    };
  }, []);

  async function handleComputeRoutePreview(
    destLat: number,
    destLng: number,
    destName: string
  ) {
    if (!map || !routesLib || !originForDirections) {
      setRouteError("Select your reference or pickup location first to preview a route.");
      return;
    }
    clearRoutePreview();
    setRouteBusy(true);
    try {
      const { routes } = await routesLib.Route.computeRoutes({
        origin: { lat: originForDirections.lat, lng: originForDirections.lng },
        destination: { lat: destLat, lng: destLng },
        travelMode: google.maps.TravelMode.DRIVING,
        fields: ["path", "distanceMeters", "localizedValues"],
      });
      const firstRoute = routes?.[0];
      if (!firstRoute) {
        setRouteError("No drivable route found between these coordinates.");
        return;
      }
      const createdPolylines = firstRoute.createPolylines({
        polylineOptions: {
          strokeColor: "#a3e635",
          strokeWeight: 5,
          strokeOpacity: 0.88,
        },
      });
      const mainLine = createdPolylines?.[0] ?? null;
      if (mainLine) {
        mainLine.setMap(map);
        routePolylineRef.current = mainLine;
      }
      const km = (firstRoute.distanceMeters ?? 0) / 1000;
      const durationText =
        firstRoute.localizedValues?.duration || "Estimated drive";
      setRouteInfo({
        distanceKm: Number(km.toFixed(1)),
        durationText,
        destinationName: destName,
      });
    } catch (err) {
      dispatchQuotaExceededIfMatched(err);
      setRouteError(
        "Unable to compute inline route preview right now. Use Open in Google Maps below."
      );
    } finally {
      setRouteBusy(false);
    }
  }

  const handleSelectFacilityPopup = useCallback(
    (popup: PopupState) => {
      setActivePopup(popup);
      if (popup.kind === "recycler") {
        onSelectRecycler?.(popup.recycler);
      }
    },
    [onSelectRecycler]
  );

  const shellStyle = useMemo(
    () => ({
      height: typeof height === "number" ? `${height}px` : height,
      minHeight: typeof height === "number" ? `${height}px` : height,
    }),
    [height]
  );

  if (!hasApiKey || mapsLoadError) {
    return (
      <div
        className="map-shell gmp-fallback-card"
        style={shellStyle}
        role="region"
        aria-label="Map unavailable notice"
      >
        <div className="gmp-fallback-inner">
          <AlertTriangle size={28} color="#f59e0b" />
          <h3 style={{ margin: "6px 0 4px" }}>Google Maps view unavailable</h3>
          <p className="muted" style={{ margin: 0, maxWidth: 480, fontSize: 13.5 }}>
            {mapsLoadError
              ? mapsLoadError
              : "Configure VITE_GOOGLE_MAPS_API_KEY in your environment to render interactive Google Maps."}
          </p>
          {pickupLocation && (
            <div className="tag" style={{ marginTop: 10 }}>
              <MapPin size={13} />
              <span className="mono-num">
                Selected point: {pickupLocation.lat.toFixed(5)},{" "}
                {pickupLocation.lng.toFixed(5)}
              </span>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="map-shell" style={shellStyle}>
      <GoogleMap
        mapId="DEMO_MAP_ID"
        internalUsageAttributionIds={GOOGLE_MAPS_ATTRIBUTION_IDS}
        defaultCenter={BENGALURU_CENTER}
        defaultZoom={11}
        mapTypeId={mapTypeId}
        gestureHandling="greedy"
        mapTypeControl={false}
        streetViewControl={false}
        fullscreenControl={true}
        zoomControl={true}
        clickableIcons={false}
        style={{ width: "100%", height: "100%" }}
        onClick={(e) => {
          setActivePopup(null);
          if (onMapClick && e.detail.latLng) {
            onMapClick(
              Number(e.detail.latLng.lat.toFixed(6)),
              Number(e.detail.latLng.lng.toFixed(6))
            );
          }
        }}
      >
        <MapCameraController
          focusTarget={focusTarget}
          selectedBin={selectedBin}
        />

        <GbaWardsDataLayer
          wards={wards}
          showWardBoundaries={showWardBoundaries}
          selectedWardId={selectedWardId}
          onSelectWard={onSelectWard}
          onHoverWard={setHoveredWardLabel}
        />

        {enablePlaceSearch && (
          <MapControl position={ControlPosition.TOP_LEFT}>
            <div className="gmp-search-control">
              <PlaceAutocompleteControl
                placeholder={searchPlaceholder}
                onPlaceSelect={onPlaceSelect}
              />
            </div>
          </MapControl>
        )}

        <MapControl position={ControlPosition.TOP_RIGHT}>
          <div className="gmp-toolbar-control" role="group" aria-label="Map view controls">
            <button
              type="button"
              className={`gmp-ctrl-btn ${mapTypeId === "roadmap" ? "active" : ""}`}
              onClick={() => setMapTypeId("roadmap")}
            >
              Standard
            </button>
            <button
              type="button"
              className={`gmp-ctrl-btn ${mapTypeId === "hybrid" ? "active" : ""}`}
              onClick={() => setMapTypeId("hybrid")}
            >
              Satellite
            </button>
            <button
              type="button"
              className="gmp-ctrl-btn"
              title="Reset camera to Bengaluru"
              onClick={() => {
                if (map) {
                  map.panTo(BENGALURU_CENTER);
                  map.setZoom(11);
                }
              }}
            >
              <Compass size={13} />
            </button>
          </div>
        </MapControl>

        <ClusteredFacilityMarkers
          centres={mappedCentres}
          recyclers={mappedRecyclers}
          dwccs={mappedDwccs}
          showCentres={showCentres}
          showRecyclers={showRecyclers}
          showDwccs={showDwccs}
          onSelectFacility={handleSelectFacilityPopup}
        />

        {showBins &&
          mappedBins.map((bin) => {
            const bg = getBinColor(bin);
            const isSelected = selectedBinId != null && String(selectedBinId) === String(bin.id);
            const isCritical =
              bin.status === "needs_pickup" || (bin.fill != null && bin.fill >= 80);
            const badgeText =
              bin.fill != null
                ? `${bin.fill}%`
                : bin.verificationStatus === "HISTORICAL"
                  ? "HIST"
                  : "BIN";
            return (
              <AdvancedMarker
                key={`bin-${bin.id}`}
                position={{ lat: bin.lat, lng: bin.lng }}
                onClick={() => {
                  onSelectBin?.(bin);
                  setActivePopup({
                    kind: "bin",
                    lat: bin.lat,
                    lng: bin.lng,
                    bin,
                  });
                }}
              >
                <div
                  className={`map-pin-badge ${
                    isSelected
                      ? "map-pin-selected"
                      : isCritical
                        ? "map-pin-critical"
                        : ""
                  }`}
                  style={{
                    background: bg,
                    color: "#ffffff",
                    border: "2px solid #ffffff",
                    borderRadius: "10px",
                    minWidth: "36px",
                    height: "26px",
                    padding: "0 7px",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: "11px",
                    fontWeight: 800,
                    fontFamily: "'JetBrains Mono', monospace",
                    cursor: "pointer",
                  }}
                >
                  {badgeText}
                </div>
              </AdvancedMarker>
            );
          })}

        {showPickups &&
          mappedPickups.map((p) => (
            <AdvancedMarker
              key={`pickup-req-${p.id}`}
              position={{ lat: p.lat, lng: p.lng }}
              onClick={() =>
                setActivePopup({
                  kind: "pickup",
                  lat: p.lat,
                  lng: p.lng,
                  booking: p,
                })
              }
            >
              <div
                className="map-pin-badge"
                title={`Pickup: ${p.residentName} (${p.status})`}
                style={{
                  background: p.status === "completed" ? "#10b981" : "#a3e635",
                  color: "#04120b",
                  border: "2px solid #04120b",
                  borderRadius: "8px",
                  padding: "2px 7px",
                  fontSize: "10px",
                  fontWeight: 800,
                  fontFamily: "'JetBrains Mono', monospace",
                  cursor: "pointer",
                }}
              >
                PKP
              </div>
            </AdvancedMarker>
          ))}

        {userLocation && !pickupLocation && (
          <AdvancedMarker
            position={{ lat: userLocation.lat, lng: userLocation.lng }}
            onClick={() =>
              setActivePopup({
                kind: "user_ref",
                lat: userLocation.lat,
                lng: userLocation.lng,
              })
            }
          >
            <div
              className="map-pin-badge map-pin-selected"
              style={{
                background: "#a3e635",
                color: "#04120b",
                border: "2.5px solid #ffffff",
                borderRadius: "999px",
                width: "22px",
                height: "22px",
                boxShadow: "0 0 18px rgba(163, 230, 53, 0.8)",
                cursor: "pointer",
              }}
            />
          </AdvancedMarker>
        )}

        {pickupLocation && (
          <AdvancedMarker
            position={{ lat: pickupLocation.lat, lng: pickupLocation.lng }}
            draggable={draggablePickupPin}
            zIndex={900}
            onDragEnd={(e) => {
              if (!e.latLng) return;
              const nextLat = Number(e.latLng.lat().toFixed(6));
              const nextLng = Number(e.latLng.lng().toFixed(6));
              onPickupLocationChange?.(nextLat, nextLng);
            }}
            onClick={() =>
              setActivePopup({
                kind: "user_pickup",
                lat: pickupLocation.lat,
                lng: pickupLocation.lng,
                address: pickupLocation.address,
                wardLabel: pickupLocation.wardLabel,
              })
            }
          >
            <div className="gmp-pickup-pin-wrap" title="Drag or click map to adjust pickup spot">
              <div className="gmp-pickup-pin-pulse" />
              <div className="gmp-pickup-pin-core">
                <MapPin size={15} color="#04120b" strokeWidth={2.6} />
              </div>
            </div>
          </AdvancedMarker>
        )}

        {draftPin && (
          <AdvancedMarker
            position={{ lat: draftPin.lat, lng: draftPin.lng }}
            onClick={() =>
              setActivePopup({
                kind: "draft",
                lat: draftPin.lat,
                lng: draftPin.lng,
              })
            }
          >
            <div
              className="map-pin-badge map-pin-selected"
              style={{
                background: "#0d9488",
                color: "white",
                border: "2.5px dashed #ecfdf5",
                borderRadius: "50%",
                width: "30px",
                height: "30px",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "16px",
                fontWeight: 800,
                cursor: "pointer",
              }}
            >
              +
            </div>
          </AdvancedMarker>
        )}

        {activePopup && (
          <InfoWindow
            position={
              activePopup.kind === "user_pickup" && pickupLocation
                ? { lat: pickupLocation.lat, lng: pickupLocation.lng }
                : { lat: activePopup.lat, lng: activePopup.lng }
            }
            onCloseClick={() => setActivePopup(null)}
            pixelOffset={[0, -24]}
          >
            <div className="gmp-infowindow-card">
              {activePopup.kind === "centre" && (
                <>
                  <div
                    className={`gmp-iw-kicker ${
                      activePopup.centre.verified &&
                      activePopup.centre.verificationStatus !== "unverified_listing"
                        ? "emerald"
                        : "grey"
                    }`}
                  >
                    {activePopup.centre.verified &&
                    activePopup.centre.verificationStatus !== "unverified_listing"
                      ? "Verified Collection Centre"
                      : "Unverified Facility — Authorization Not Verified"}
                  </div>
                  <div className="gmp-iw-title">{activePopup.centre.name}</div>
                  <div className="gmp-iw-addr">{activePopup.centre.address}</div>
                  <div className="gmp-iw-meta">
                    <div>
                      <strong>Category:</strong> {activePopup.centre.type}
                    </div>
                    <div>
                      <strong>Verification:</strong>{" "}
                      {activePopup.centre.verified ? "Verified" : "Unverified"}
                    </div>
                    {activePopup.centre.contactNumber && (
                      <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
                        <Phone size={11} />
                        <span>{activePopup.centre.contactNumber}</span>
                      </div>
                    )}
                    {(activePopup.centre.wardName || activePopup.centre.corporation) && (
                      <div>
                        <strong>GBA Ward:</strong>{" "}
                        {activePopup.centre.wardNumber
                          ? `#${activePopup.centre.wardNumber} `
                          : ""}
                        {activePopup.centre.wardName || "Bengaluru"}
                        {activePopup.centre.corporation
                          ? ` · ${activePopup.centre.corporation}`
                          : ""}
                      </div>
                    )}
                  </div>
                  <div className="gmp-iw-actions">
                    <a
                      href={buildGoogleMapsDirectionsUrl(
                        activePopup.lat,
                        activePopup.lng,
                        originForDirections
                      )}
                      target="_blank"
                      rel="noreferrer"
                      className="gmp-iw-btn primary"
                    >
                      <Navigation size={12} />
                      <span>Directions</span>
                      <ExternalLink size={11} />
                    </a>
                    {originForDirections && (
                      <button
                        type="button"
                        className="gmp-iw-btn"
                        disabled={routeBusy}
                        onClick={() =>
                          void handleComputeRoutePreview(
                            activePopup.lat,
                            activePopup.lng,
                            activePopup.centre.name
                          )
                        }
                      >
                        <RouteIcon size={12} />
                        <span>{routeBusy ? "Routing…" : "Route Preview"}</span>
                      </button>
                    )}
                  </div>
                </>
              )}

              {activePopup.kind === "recycler" && (
                <>
                  <div className="gmp-iw-kicker sky">
                    <ShieldCheck size={12} /> CPCB Registered Recycler
                  </div>
                  <div className="gmp-iw-title">
                    {activePopup.recycler.recyclerName}
                  </div>
                  <div className="gmp-iw-addr">
                    {activePopup.recycler.registeredAddress}
                  </div>
                  <div className="gmp-iw-meta">
                    <div>
                      <strong>Category:</strong> Authorized Recycling Facility
                    </div>
                    <div>
                      <strong>Verification:</strong>{" "}
                      {activePopup.recycler.registrationStatus}
                    </div>
                    {activePopup.recycler.contactNumber && (
                      <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
                        <Phone size={11} />
                        <span>{activePopup.recycler.contactNumber}</span>
                      </div>
                    )}
                    {activePopup.recycler.installedCapacityMta != null && (
                      <div>
                        <strong>Capacity:</strong>{" "}
                        {activePopup.recycler.installedCapacityMta} MTA
                      </div>
                    )}
                    <div>
                      <strong>GBA Ward:</strong>{" "}
                      {activePopup.recycler.wardName
                        ? `#${activePopup.recycler.wardNumber ?? ""} ${activePopup.recycler.wardName}${
                            activePopup.recycler.corporation
                              ? ` · ${activePopup.recycler.corporation}`
                              : ""
                          }`
                        : activePopup.recycler.district || "Karnataka (Outside GBA)"}
                    </div>
                  </div>
                  <div className="gmp-iw-actions">
                    <a
                      href={buildGoogleMapsDirectionsUrl(
                        activePopup.lat,
                        activePopup.lng,
                        originForDirections
                      )}
                      target="_blank"
                      rel="noreferrer"
                      className="gmp-iw-btn primary"
                    >
                      <Navigation size={12} />
                      <span>Directions</span>
                      <ExternalLink size={11} />
                    </a>
                    {originForDirections && (
                      <button
                        type="button"
                        className="gmp-iw-btn"
                        disabled={routeBusy}
                        onClick={() =>
                          void handleComputeRoutePreview(
                            activePopup.lat,
                            activePopup.lng,
                            activePopup.recycler.recyclerName
                          )
                        }
                      >
                        <RouteIcon size={12} />
                        <span>{routeBusy ? "Routing…" : "Route Preview"}</span>
                      </button>
                    )}
                  </div>
                </>
              )}

              {activePopup.kind === "dwcc" && (
                <>
                  <div className="gmp-iw-kicker orange" style={{ color: "#ea580c" }}>
                    BBMP Dry Waste Collection Centre (DWCC)
                  </div>
                  <div className="gmp-iw-title">{activePopup.dwcc.name}</div>
                  <div className="gmp-iw-addr">{activePopup.dwcc.address}</div>
                  <div className="gmp-iw-meta">
                    <div>
                      <strong>Acceptance:</strong>{" "}
                      <span className={`tag ${activePopup.dwcc.acceptsEwaste ? "emerald" : "yellow"}`}>
                        {activePopup.dwcc.acceptsEwaste ? "Accepts E-Waste" : "Primary Dry Waste"}
                      </span>
                    </div>
                    {activePopup.dwcc.ewasteRoutingNote && (
                      <div className="small" style={{ color: "#fb923c" }}>
                        <strong>Routing:</strong> {activePopup.dwcc.ewasteRoutingNote}
                      </div>
                    )}
                    {(activePopup.dwcc.wardName || activePopup.dwcc.corporation) && (
                      <div>
                        <strong>GBA Ward:</strong>{" "}
                        {activePopup.dwcc.wardNumber ? `#${activePopup.dwcc.wardNumber} ` : ""}
                        {activePopup.dwcc.wardName || "Bengaluru"}
                        {activePopup.dwcc.corporation ? ` · ${activePopup.dwcc.corporation}` : ""}
                      </div>
                    )}
                    {activePopup.dwcc.operatorName && (
                      <div>
                        <strong>Operator:</strong> {activePopup.dwcc.operatorName}
                      </div>
                    )}
                    {activePopup.dwcc.contactNumber && (
                      <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
                        <Phone size={11} />
                        <span>{activePopup.dwcc.contactNumber}</span>
                      </div>
                    )}
                    <div className="small">
                      <strong>Source:</strong> {activePopup.dwcc.dataSource}
                    </div>
                  </div>
                  <div className="gmp-iw-actions">
                    <a
                      href={buildGoogleMapsDirectionsUrl(
                        activePopup.lat,
                        activePopup.lng,
                        originForDirections
                      )}
                      target="_blank"
                      rel="noreferrer"
                      className="gmp-iw-btn primary"
                    >
                      <Navigation size={12} />
                      <span>Directions</span>
                      <ExternalLink size={11} />
                    </a>
                    {originForDirections && (
                      <button
                        type="button"
                        className="gmp-iw-btn"
                        disabled={routeBusy}
                        onClick={() =>
                          void handleComputeRoutePreview(
                            activePopup.lat,
                            activePopup.lng,
                            activePopup.dwcc.name
                          )
                        }
                      >
                        <RouteIcon size={12} />
                        <span>{routeBusy ? "Routing…" : "Route Preview"}</span>
                      </button>
                    )}
                  </div>
                </>
              )}

              {activePopup.kind === "bin" && (
                <>
                  <div
                    className={`gmp-iw-kicker ${
                      activePopup.bin.operationalStatus === "inactive"
                        ? "red"
                        : activePopup.bin.verificationStatus === "HISTORICAL" ||
                          activePopup.bin.verificationStatus === "PENDING_VERIFICATION"
                          ? "grey"
                          : "emerald"
                    }`}
                  >
                    {activePopup.bin.operationalStatus === "inactive"
                      ? "Inactive Bin (Maintenance)"
                      : activePopup.bin.verificationStatus === "HISTORICAL"
                        ? "Historical Civic Archive Bin"
                        : activePopup.bin.verificationStatus === "PENDING_VERIFICATION"
                          ? "Pending Physical Verification"
                          : "Verified Smart E-Waste Bin"}
                  </div>
                  <div className="gmp-iw-title">{activePopup.bin.name}</div>
                  <div className="gmp-iw-addr">
                    {activePopup.bin.address}
                  </div>
                  <div className="gmp-iw-meta">
                    <div>
                      <strong>GBA Ward:</strong>{" "}
                      {activePopup.bin.wardNumber ? `#${activePopup.bin.wardNumber} ` : ""}
                      {activePopup.bin.wardName}
                      {activePopup.bin.corporation ? ` · ${activePopup.bin.corporation}` : ""}
                    </div>
                    <div>
                      <strong>Fill Level:</strong> {formatFillLabel(activePopup.bin.fill)} (
                      {formatBinStatus(activePopup.bin)})
                    </div>
                    <div>
                      <strong>Status:</strong> {activePopup.bin.operationalStatus} · {activePopup.bin.verificationStatus}
                    </div>
                    <div>
                      <strong>Waste Types:</strong> {activePopup.bin.wasteTypes}
                    </div>
                    <div>
                      <strong>Source:</strong> {activePopup.bin.dataSource}
                    </div>
                    {activePopup.bin.lastVerified && (
                      <div className="small">
                        <strong>Verified:</strong> {new Date(activePopup.bin.lastVerified).toLocaleDateString("en-IN")}
                      </div>
                    )}
                  </div>
                  <div className="gmp-iw-actions">
                    <a
                      href={buildGoogleMapsDirectionsUrl(
                        activePopup.lat,
                        activePopup.lng,
                        originForDirections
                      )}
                      target="_blank"
                      rel="noreferrer"
                      className="gmp-iw-btn primary"
                    >
                      <Navigation size={12} />
                      <span>Directions</span>
                      <ExternalLink size={11} />
                    </a>
                    {originForDirections && (
                      <button
                        type="button"
                        className="gmp-iw-btn"
                        disabled={routeBusy}
                        onClick={() =>
                          void handleComputeRoutePreview(
                            activePopup.lat,
                            activePopup.lng,
                            activePopup.bin.name
                          )
                        }
                      >
                        <RouteIcon size={12} />
                        <span>{routeBusy ? "Routing…" : "Route Preview"}</span>
                      </button>
                    )}
                    <Link
                      to={`/report?binId=${activePopup.bin.id}`}
                      className="gmp-iw-btn"
                    >
                      Report Fill
                    </Link>
                    <Link
                      to={`/pickup?ward=${encodeURIComponent(
                        activePopup.bin.wardName
                      )}`}
                      className="gmp-iw-btn"
                    >
                      Book Pickup
                    </Link>
                  </div>
                </>
              )}

              {activePopup.kind === "pickup" && (
                <>
                  <div className="gmp-iw-kicker lime">Resident Pickup Request</div>
                  <div className="gmp-iw-title">
                    {activePopup.booking.residentName}
                  </div>
                  <div className="gmp-iw-addr">{activePopup.booking.address}</div>
                  <div className="gmp-iw-meta">
                    <div>
                      <strong>Ward:</strong> {activePopup.booking.wardName}
                      {activePopup.booking.corporation
                        ? ` · ${activePopup.booking.corporation}`
                        : ""}
                    </div>
                    <div>
                      <strong>Category:</strong>{" "}
                      {activePopup.booking.wasteCategory}
                    </div>
                    <div>
                      <strong>Schedule:</strong> {activePopup.booking.preferredDate}
                      {activePopup.booking.preferredTimeSlot
                        ? ` · ${activePopup.booking.preferredTimeSlot}`
                        : ""}
                    </div>
                    <div>
                      <strong>Status:</strong> {activePopup.booking.status}
                    </div>
                  </div>
                </>
              )}

              {activePopup.kind === "user_pickup" && (
                <>
                  <div className="gmp-iw-kicker lime">Selected Pickup Point</div>
                  <div className="gmp-iw-title">Doorstep E-Waste Pickup</div>
                  <div className="gmp-iw-addr">
                    {(pickupLocation?.address ?? activePopup.address) ||
                      "Drag marker to fine-tune exact building entrance"}
                  </div>
                  <div className="gmp-iw-meta">
                    {(pickupLocation?.wardLabel ?? activePopup.wardLabel) && (
                      <div>
                        <strong>GBA Ward:</strong>{" "}
                        {pickupLocation?.wardLabel ?? activePopup.wardLabel}
                      </div>
                    )}
                    <div className="mono-num">
                      {(pickupLocation?.lat ?? activePopup.lat).toFixed(5)},{" "}
                      {(pickupLocation?.lng ?? activePopup.lng).toFixed(5)}
                    </div>
                  </div>
                </>
              )}

              {activePopup.kind === "user_ref" && (
                <>
                  <div className="gmp-iw-kicker lime">Reference Location</div>
                  <div className="gmp-iw-title">Your Selected Origin</div>
                  <div className="gmp-iw-meta mono-num">
                    {activePopup.lat.toFixed(5)}, {activePopup.lng.toFixed(5)}
                  </div>
                </>
              )}

              {activePopup.kind === "draft" && (
                <>
                  <div className="gmp-iw-kicker emerald">Admin Draft Bin Pin</div>
                  <div className="gmp-iw-title">New E-Waste Bin Coordinates</div>
                  <div className="gmp-iw-meta mono-num">
                    {activePopup.lat.toFixed(5)}, {activePopup.lng.toFixed(5)}
                  </div>
                </>
              )}
            </div>
          </InfoWindow>
        )}
      </GoogleMap>

      {hoveredWardLabel && (
        <div className="gmp-ward-hover-pill" aria-live="polite">
          <Layers size={12} color="#34d399" />
          <span>{hoveredWardLabel}</span>
        </div>
      )}

      {(routeInfo || routeError) && (
        <div className="gmp-route-toast">
          {routeInfo ? (
            <>
              <RouteIcon size={14} color="#a3e635" />
              <span>
                Route to <strong>{routeInfo.destinationName}</strong>:{" "}
                <strong className="mono-num">{routeInfo.distanceKm} km</strong> ·{" "}
                {routeInfo.durationText}
              </span>
            </>
          ) : (
            <span style={{ color: "#fde68a" }}>{routeError}</span>
          )}
          <button
            type="button"
            aria-label="Clear route preview"
            className="gmp-route-close"
            onClick={clearRoutePreview}
          >
            <X size={13} />
          </button>
        </div>
      )}
    </div>
  );
}
