import { useEffect, useMemo } from "react";
import { Link } from "react-router-dom";
import {
  MapContainer,
  Marker,
  Polyline,
  Popup,
  TileLayer,
  useMap,
  useMapEvents,
} from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { Centre, EwasteBin } from "@/lib/data";

function makeCentreIcon() {
  return L.divIcon({
    className: "",
    html: '<div class="map-centre-badge" style="background:linear-gradient(135deg,#065f46,#10b981);color:white;border:2.5px solid #ecfdf5;border-radius:50% 50% 50% 0;width:28px;height:28px;transform:rotate(-45deg);"></div>',
    iconSize: [28, 28],
    iconAnchor: [14, 28],
  });
}

function getBinColor(bin: EwasteBin): string {
  if (bin.status === "maintenance") return "#475569";
  if (bin.status === "needs_pickup" || bin.fill >= 80) return "#f43f5e";
  if (bin.fill >= 50) return "#f59e0b";
  return "#10b981";
}

function makeBinIcon(bin: EwasteBin, selected: boolean) {
  const bg = getBinColor(bin);
  const isCritical = bin.status === "needs_pickup" || bin.fill >= 80;
  const ringClass = selected
    ? "map-pin-badge map-pin-selected"
    : isCritical
      ? "map-pin-badge map-pin-critical"
      : "map-pin-badge";
  return L.divIcon({
    className: "",
    html: `<div class="${ringClass}" style="background:${bg};color:white;border:2px solid #ffffff;border-radius:10px;min-width:36px;height:26px;padding:0 7px;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:800;font-family:'JetBrains Mono',monospace;">${bin.fill}%</div>`,
    iconSize: [38, 26],
    iconAnchor: [19, 13],
  });
}

const draftIcon = L.divIcon({
  className: "",
  html: '<div class="map-pin-badge map-pin-selected" style="background:#0d9488;color:white;border:2.5px dashed #ecfdf5;border-radius:50%;width:30px;height:30px;display:flex;align-items:center;justify-content:center;font-size:16px;font-weight:800;">+</div>',
  iconSize: [30, 30],
  iconAnchor: [15, 15],
});

const centreIcon = makeCentreIcon();

function MapClickListener({
  onMapClick,
}: {
  onMapClick?: (lat: number, lng: number) => void;
}) {
  useMapEvents({
    click(e) {
      if (onMapClick) {
        onMapClick(Number(e.latlng.lat.toFixed(5)), Number(e.latlng.lng.toFixed(5)));
      }
    },
  });
  return null;
}

function MapCameraController({
  focusTarget,
  selectedBin,
}: {
  focusTarget?: { lat: number; lng: number; zoom?: number } | null;
  selectedBin?: EwasteBin | null;
}) {
  const map = useMap();

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (selectedBin) {
      map.flyTo([selectedBin.lat, selectedBin.lng], Math.max(map.getZoom(), 13), {
        animate: !reduced,
        duration: 0.7,
      });
    } else if (focusTarget) {
      map.flyTo([focusTarget.lat, focusTarget.lng], focusTarget.zoom ?? 12, {
        animate: !reduced,
        duration: 0.75,
      });
    }
  }, [map, selectedBin, focusTarget]);

  return null;
}

function formatBinStatus(bin: EwasteBin): string {
  if (bin.status === "maintenance") return "Maintenance";
  if (bin.status === "needs_pickup" || bin.fill >= 80) return "Needs pickup";
  return "Active";
}

export type MapViewProps = {
  centres?: Centre[];
  bins?: EwasteBin[];
  showCentres?: boolean;
  showBins?: boolean;
  draftPin?: { lat: number; lng: number } | null;
  selectedBinId?: number | null;
  focusTarget?: { lat: number; lng: number; zoom?: number } | null;
  onMapClick?: (lat: number, lng: number) => void;
  onSelectBin?: (bin: EwasteBin) => void;
};

export default function MapView({
  centres = [],
  bins = [],
  showCentres = true,
  showBins = true,
  draftPin = null,
  selectedBinId = null,
  focusTarget = null,
  onMapClick,
  onSelectBin,
}: MapViewProps) {
  const selectedBin = useMemo(
    () => bins.find((b) => b.id === selectedBinId) ?? null,
    [bins, selectedBinId]
  );

  // Connect selected bin to its nearest collection centre for route clarity
  const nearestCentre = useMemo(() => {
    if (!selectedBin || centres.length === 0) return null;
    let best = centres[0];
    let bestDist = Number.POSITIVE_INFINITY;
    for (const c of centres) {
      const d = Math.hypot(c.lat - selectedBin.lat, c.lng - selectedBin.lng);
      if (d < bestDist) {
        bestDist = d;
        best = c;
      }
    }
    return best;
  }, [selectedBin, centres]);

  return (
    <MapContainer center={[12.9716, 77.5946]} zoom={11} scrollWheelZoom={true}>
      <TileLayer
        attribution="&copy; OpenStreetMap contributors"
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />

      <MapCameraController focusTarget={focusTarget} selectedBin={selectedBin} />

      {onMapClick && <MapClickListener onMapClick={onMapClick} />}

      {selectedBin && nearestCentre && (
        <Polyline
          positions={[
            [selectedBin.lat, selectedBin.lng],
            [nearestCentre.lat, nearestCentre.lng],
          ]}
          pathOptions={{
            color: "#34d399",
            weight: 3,
            dashArray: "8 8",
            opacity: 0.85,
          }}
        />
      )}

      {showCentres &&
        centres.map((c) => (
          <Marker key={`centre-${c.id}`} position={[c.lat, c.lng]} icon={centreIcon}>
            <Popup>
              <b>{c.name}</b>
              <br />
              {c.address}
              <br />
              <small>
                {c.type} · {c.verified ? "Verified" : "Unverified listing"}
              </small>
            </Popup>
          </Marker>
        ))}

      {showBins &&
        bins.map((bin) => (
          <Marker
            key={`bin-${bin.id}`}
            position={[bin.lat, bin.lng]}
            icon={makeBinIcon(bin, selectedBinId === bin.id)}
            eventHandlers={{
              click: () => {
                onSelectBin?.(bin);
              },
            }}
          >
            <Popup>
              <div style={{ minWidth: 190 }}>
                <b>{bin.name}</b>
                <br />
                <small>
                  {bin.wardName} · {bin.address}
                </small>
                <div style={{ margin: "8px 0", fontSize: 12 }}>
                  <b>Fill level:</b> {bin.fill}% ({formatBinStatus(bin)})
                </div>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", fontSize: 12 }}>
                  <Link
                    to={`/report?binId=${bin.id}`}
                    style={{ color: "#6ee7b7", fontWeight: 700, textDecoration: "underline" }}
                  >
                    Report fill
                  </Link>
                  <span>·</span>
                  <Link
                    to={`/pickup?ward=${encodeURIComponent(bin.wardName)}`}
                    style={{ color: "#6ee7b7", fontWeight: 700, textDecoration: "underline" }}
                  >
                    Book pickup
                  </Link>
                </div>
              </div>
            </Popup>
          </Marker>
        ))}

      {draftPin && (
        <Marker position={[draftPin.lat, draftPin.lng]} icon={draftIcon}>
          <Popup>
            <b>New bin pin location</b>
            <br />
            <small>
              {draftPin.lat.toFixed(5)}, {draftPin.lng.toFixed(5)}
            </small>
          </Popup>
        </Marker>
      )}
    </MapContainer>
  );
}
