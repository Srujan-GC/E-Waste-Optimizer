import { MapContainer, TileLayer, Marker, Popup } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { centres as defaultCentres, type Centre } from "@/lib/data";

const icon = L.divIcon({
  className: "",
  html: '<div style="background:#14532d;color:white;border:3px solid white;border-radius:50% 50% 50% 0;width:27px;height:27px;transform:rotate(-45deg);box-shadow:0 2px 8px #0004"></div>',
  iconSize: [27, 27],
  iconAnchor: [13, 27],
});

export default function MapView({ centres = defaultCentres }: { centres?: Centre[] }) {
  return (
    <MapContainer center={[12.9716, 77.5946]} zoom={11} scrollWheelZoom={true}>
      <TileLayer
        attribution="&copy; OpenStreetMap contributors"
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      {centres.map((c) => (
        <Marker key={c.id} position={[c.lat, c.lng]} icon={icon}>
          <Popup>
            <b>{c.name}</b>
            <br />
            {c.address}
            <br />
            <small>{c.verified ? "Verified" : "Demo listing – verify before visiting"}</small>
          </Popup>
        </Marker>
      ))}
    </MapContainer>
  );
}
