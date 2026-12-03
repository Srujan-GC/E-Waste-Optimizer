
"use client";

import dynamic from "next/dynamic";

const MapView = dynamic(
  () => import("@/components/MapView"),
  {
    ssr: false,
    loading: () => (
      <div
        className="map-shell"
        style={{
          display: "grid",
          placeItems: "center"
        }}
      >
        Loading Bengaluru map...
      </div>
    )
  }
);

export default function MapLoader() {
  return (
    <div className="map-shell">
      <MapView />
    </div>
  );
}
