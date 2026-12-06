import { Suspense, lazy } from "react";
import type { MapViewProps } from "@/components/MapView";
import { EcosystemLoader } from "@/components/MotionPrimitives";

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
              border: 0,
            }}
          >
            <EcosystemLoader label="Initializing Bengaluru spatial grid…" />
          </div>
        }
      >
        <MapView {...props} />
      </Suspense>
    </div>
  );
}
