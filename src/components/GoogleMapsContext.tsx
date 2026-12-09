import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { APIProvider } from "@vis.gl/react-google-maps";

export const GOOGLE_MAPS_ATTRIBUTION_IDS = ["gmp_mcp_codeassist_v1_aistudio"];

type GoogleMapsStatusValue = {
  hasApiKey: boolean;
  mapsLoaded: boolean;
  mapsLoadError: string | null;
  quotaExceeded: boolean;
  reportQuotaExceeded: () => void;
};

const GoogleMapsStatusContext = createContext<GoogleMapsStatusValue>({
  hasApiKey: false,
  mapsLoaded: false,
  mapsLoadError: null,
  quotaExceeded: false,
  reportQuotaExceeded: () => {},
});

export function useGoogleMapsStatus(): GoogleMapsStatusValue {
  return useContext(GoogleMapsStatusContext);
}

const MAPS_API_KEY =
  (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim() ||
  (import.meta.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY as string | undefined)?.trim() ||
  "";

export function GoogleMapsProvider({ children }: { children: ReactNode }) {
  const [mapsLoaded, setMapsLoaded] = useState(false);
  const [mapsLoadError, setMapsLoadError] = useState<string | null>(null);
  const [quotaExceeded, setQuotaExceeded] = useState(false);

  const reportQuotaExceeded = useCallback(() => {
    setQuotaExceeded(true);
  }, []);

  useEffect(() => {
    const handleQuota = () => setQuotaExceeded(true);
    window.addEventListener("gmp-quota-exceeded", handleQuota);
    return () => window.removeEventListener("gmp-quota-exceeded", handleQuota);
  }, []);

  const contextValue = useMemo<GoogleMapsStatusValue>(
    () => ({
      hasApiKey: Boolean(MAPS_API_KEY),
      mapsLoaded,
      mapsLoadError,
      quotaExceeded,
      reportQuotaExceeded,
    }),
    [mapsLoaded, mapsLoadError, quotaExceeded, reportQuotaExceeded]
  );

  if (!MAPS_API_KEY) {
    return (
      <GoogleMapsStatusContext.Provider value={contextValue}>
        {children}
      </GoogleMapsStatusContext.Provider>
    );
  }

  return (
    <GoogleMapsStatusContext.Provider value={contextValue}>
      <APIProvider
        apiKey={MAPS_API_KEY}
        language="en"
        region="IN"
        libraries={["places", "marker", "routes", "geocoding"]}
        onLoad={() => {
          setMapsLoaded(true);
          setMapsLoadError(null);
        }}
        onError={(err) => {
          setMapsLoadError(
            err instanceof Error
              ? err.message
              : "Google Maps failed to initialize. Manual address entry remains available."
          );
        }}
      >
        {children}
      </APIProvider>
    </GoogleMapsStatusContext.Provider>
  );
}
