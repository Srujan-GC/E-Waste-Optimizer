import { Suspense, lazy } from "react";
import type { Centre } from "@/lib/data";

const MapView = lazy(() => import("@/components/MapView"));

export default function MapLoader({ centres }: { centres?: Centre[] }) {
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
        <MapView centres={centres} />
      </Suspense>
    </div>
  );
}
