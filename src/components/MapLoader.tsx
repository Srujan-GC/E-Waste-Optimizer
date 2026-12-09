import { Suspense, lazy } from "react";
import type { MapViewProps } from "@/components/MapView";
import { EcosystemLoader } from "@/components/MotionPrimitives";

const MapView = lazy(() => import("@/components/MapView"));

export default function MapLoader(props: MapViewProps) {
  const heightStyle =
    props.height != null
      ? {
          height: typeof props.height === "number" ? `${props.height}px` : props.height,
        }
      : undefined;

  return (
    <div className="map-shell" style={heightStyle}>
      <Suspense
        fallback={
          <div
            className="map-shell"
            style={{
              ...(heightStyle ?? {}),
              display: "grid",
              placeItems: "center",
              border: 0,
            }}
          >
            <EcosystemLoader label="Initializing Google Maps · E-Waste Finder…" />
          </div>
        }
      >
        <MapView {...props} />
      </Suspense>
    </div>
  );
}
