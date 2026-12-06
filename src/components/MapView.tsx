import { Link } from "react-router-dom";
import { MapContainer, Marker, Popup, TileLayer, useMapEvents } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { Centre, EwasteBin } from "@/lib/data";

function makeCentreIcon() {
  return L.divIcon({
    className: "",
    html: '<div style="background:#14532d;color:white;border:3px solid white;border-radius:50% 50% 50% 0;width:27px;height:27px;transform:rotate(-45deg);box-shadow:0 2px 8px #0004"></div>',
    iconSize: [27, 27],
    iconAnchor: [13, 27],
  });
}

function getBinColor(bin: EwasteBin): string {
  if (bin.status === "maintenance") return "#475569";
  if (bin.status === "needs_pickup" || bin.fill >= 80) return "#dc2626";
  if (bin.fill >= 50) return "#d97706";
  return "#16a34a";
}

function makeBinIcon(bin: EwasteBin, selected: boolean) {
  const bg = getBinColor(bin);
  const ring = selected ? "0 0 0 4px rgba(20,83,45,0.35), 0 3px 10px #0005" : "0 2px 8px #0004";
  return L.divIcon({
    className: "",
    html: `<div style="background:${bg};color:white;border:2.5px solid white;border-radius:10px;min-width:34px;height:26px;padding:0 6px;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:800;box-shadow:${ring}">${bin.fill}%</div>`,
    iconSize: [36, 26],
    iconAnchor: [18, 13],
  });
}

const draftIcon = L.divIcon({
  className: "",
  html: '<div style="background:#0f766e;color:white;border:3px dashed white;border-radius:50%;width:28px;height:28px;display:flex;align-items:center;justify-content:center;font-size:16px;font-weight:800;box-shadow:0 3px 10px #0005">+</div>',
  iconSize: [28, 28],
  iconAnchor: [14, 14],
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
  onMapClick,
  onSelectBin,
}: MapViewProps) {
  return (
    <MapContainer center={[12.9716, 77.5946]} zoom={11} scrollWheelZoom={true}>
      <TileLayer
        attribution="&copy; OpenStreetMap contributors"
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />

      {onMapClick && <MapClickListener onMapClick={onMapClick} />}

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
                    style={{ color: "#14532d", fontWeight: 700, textDecoration: "underline" }}
                  >
                    Report fill
                  </Link>
                  <span>·</span>
                  <Link
                    to={`/pickup?ward=${encodeURIComponent(bin.wardName)}`}
                    style={{ color: "#14532d", fontWeight: 700, textDecoration: "underline" }}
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
