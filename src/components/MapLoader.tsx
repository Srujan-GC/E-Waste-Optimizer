import { Suspense, lazy } from "react";
import type { MapViewProps } from "@/components/MapView";

const MapView = lazy(() => import("@/components/MapView"));

export default function MapLoader(props: MapViewProps) {
  return (
    <div className="map-shell">
      <Suspense
        fallback={
          <div
            className="map-shell"
            style={{
              display: "grid",
              placeItems: "center",
            }}
          >
            Loading Bengaluru map...
          </div>
        }
      >
        <MapView {...props} />
      </Suspense>
    </div>
  );
}
