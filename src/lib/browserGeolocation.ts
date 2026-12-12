export type GeolocationFailureKind =
  | "unsupported"
  | "insecure_context"
  | "iframe_blocked"
  | "permission_denied"
  | "position_unavailable"
  | "timeout"
  | "unknown";

export type GeolocationFailure = {
  kind: GeolocationFailureKind;
  code: number | null;
  title: string;
  message: string;
  instructions?: string;
  canRetry: boolean;
  canOpenStandaloneTab?: boolean;
};

export type BrowserGeoEnvironment = {
  hasGeolocationApi: boolean;
  isSecureContext: boolean;
  inIframe: boolean;
  permissionsPolicyAllowsGeo: boolean | null;
  permissionState: PermissionState | "unsupported";
};

export const DEFAULT_GEOLOCATION_OPTIONS: PositionOptions = {
  enableHighAccuracy: true,
  timeout: 12000,
  maximumAge: 30000,
};

type DocumentWithPolicy = Document & {
  permissionsPolicy?: { allowsFeature?: (feature: string) => boolean };
  featurePolicy?: { allowsFeature?: (feature: string) => boolean };
};

export function inspectGeolocationEnvironment(): BrowserGeoEnvironment {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return {
      hasGeolocationApi: false,
      isSecureContext: false,
      inIframe: false,
      permissionsPolicyAllowsGeo: null,
      permissionState: "unsupported",
    };
  }

  let inIframe: boolean;
  try {
    inIframe = window.self !== window.top;
  } catch {
    inIframe = true;
  }

  const doc = document as DocumentWithPolicy;
  let permissionsPolicyAllowsGeo: boolean | null;
  try {
    if (typeof doc.permissionsPolicy?.allowsFeature === "function") {
      permissionsPolicyAllowsGeo = doc.permissionsPolicy.allowsFeature("geolocation");
    } else if (typeof doc.featurePolicy?.allowsFeature === "function") {
      permissionsPolicyAllowsGeo = doc.featurePolicy.allowsFeature("geolocation");
    } else {
      permissionsPolicyAllowsGeo = null;
    }
  } catch {
    permissionsPolicyAllowsGeo = null;
  }

  return {
    hasGeolocationApi: "geolocation" in navigator && typeof navigator.geolocation?.getCurrentPosition === "function",
    isSecureContext: Boolean(window.isSecureContext),
    inIframe,
    permissionsPolicyAllowsGeo,
    permissionState: "unsupported",
  };
}

export async function queryGeolocationPermissionState(): Promise<PermissionState | "unsupported"> {
  if (typeof navigator === "undefined" || !navigator.permissions?.query) {
    return "unsupported";
  }
  try {
    const status = await navigator.permissions.query({ name: "geolocation" });
    return status.state;
  } catch {
    return "unsupported";
  }
}

export function classifyGeolocationError(
  err: { code?: number; message?: string } | null | undefined,
  env: Partial<BrowserGeoEnvironment> = {}
): GeolocationFailure {
  if (env.hasGeolocationApi === false) {
    return {
      kind: "unsupported",
      code: null,
      title: "Browser geolocation unavailable",
      message:
        "This browser or device does not support geolocation. Search your street in the map search box, click directly on the map, or enter your address manually.",
      canRetry: false,
    };
  }

  if (env.isSecureContext === false) {
    return {
      kind: "insecure_context",
      code: err?.code ?? null,
      title: "HTTPS connection required for GPS",
      message:
        "Browser geolocation requires a secure HTTPS connection (or localhost). Open this page over HTTPS, or search/click your location on the map.",
      canRetry: false,
    };
  }

  const rawMessage = String(err?.message || "").trim();
  const lowerMsg = rawMessage.toLowerCase();
  const isPolicyMessage =
    lowerMsg.includes("permissions policy") ||
    lowerMsg.includes("feature policy") ||
    lowerMsg.includes("has been disabled in this document") ||
    lowerMsg.includes("not allowed in this document");

  if (env.permissionsPolicyAllowsGeo === false || (err?.code === 1 && isPolicyMessage)) {
    return {
      kind: "iframe_blocked",
      code: err?.code ?? 1,
      title: "Location blocked inside embedded preview frame",
      message:
        "This embedded preview frame restricts browser geolocation via Permissions Policy. Open E-Waste Optimizer in a full browser tab to use GPS location, or search/click directly on the map below.",
      canRetry: true,
      canOpenStandaloneTab: true,
    };
  }

  const code = typeof err?.code === "number" ? err.code : null;

  // GeolocationPositionError.PERMISSION_DENIED === 1
  if (code === 1) {
    return {
      kind: "permission_denied",
      code: 1,
      title: "Location permission is blocked",
      message:
        "Your browser blocked location access for this site. You can enable location access in Chrome site settings and click Try Again, or search/click on the map.",
      instructions:
        "Chrome: Click the tune/lock icon to the left of the address bar → Site settings (or Permissions) → set Location to Allow, then click Try Again.",
      canRetry: true,
      canOpenStandaloneTab: Boolean(env.inIframe),
    };
  }

  // GeolocationPositionError.POSITION_UNAVAILABLE === 2
  if (code === 2) {
    return {
      kind: "position_unavailable",
      code: 2,
      title: "GPS / device position unavailable",
      message:
        "Your browser could not determine a location fix right now (device Location Services may be turned off or GPS signal is weak). Check device location settings and click Try Again, or drop the pin manually.",
      canRetry: true,
    };
  }

  // GeolocationPositionError.TIMEOUT === 3
  if (code === 3) {
    return {
      kind: "timeout",
      code: 3,
      title: "Location request timed out",
      message:
        "High-accuracy GPS did not respond within 12 seconds. Click Try Again, or search your street or click directly on the map.",
      canRetry: true,
    };
  }

  return {
    kind: "unknown",
    code,
    title: "Could not detect current location",
    message:
      rawMessage ||
      "Unable to read your current coordinates right now. Click Try Again or select your spot on the map.",
    canRetry: true,
  };
}

export type BrowserPositionSuccess = {
  ok: true;
  lat: number;
  lng: number;
  accuracyMeters: number | null;
};

export type BrowserPositionFailure = {
  ok: false;
  failure: GeolocationFailure;
};

export type BrowserPositionResult = BrowserPositionSuccess | BrowserPositionFailure;

export async function requestCurrentBrowserPosition(
  options: PositionOptions = DEFAULT_GEOLOCATION_OPTIONS
): Promise<BrowserPositionResult> {
  const env = inspectGeolocationEnvironment();
  if (!env.hasGeolocationApi) {
    return {
      ok: false,
      failure: classifyGeolocationError(null, env),
    };
  }
  if (!env.isSecureContext) {
    return {
      ok: false,
      failure: classifyGeolocationError(null, env),
    };
  }
  if (env.permissionsPolicyAllowsGeo === false) {
    return {
      ok: false,
      failure: classifyGeolocationError({ code: 1, message: "Blocked by permissions policy" }, env),
    };
  }

  const permissionState = await queryGeolocationPermissionState();
  const enrichedEnv: BrowserGeoEnvironment = { ...env, permissionState };

  return new Promise<BrowserPositionResult>((resolve) => {
    try {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const lat = pos?.coords?.latitude;
          const lng = pos?.coords?.longitude;
          if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
            resolve({
              ok: false,
              failure: classifyGeolocationError({ code: 2, message: "Invalid coordinates received." }, enrichedEnv),
            });
            return;
          }
          resolve({
            ok: true,
            lat: Number(lat.toFixed(6)),
            lng: Number(lng.toFixed(6)),
            accuracyMeters: Number.isFinite(pos.coords.accuracy) ? Math.round(pos.coords.accuracy) : null,
          });
        },
        (err) => {
          resolve({
            ok: false,
            failure: classifyGeolocationError(err, enrichedEnv),
          });
        },
        options
      );
    } catch (err) {
      resolve({
        ok: false,
        failure: classifyGeolocationError(
          err instanceof Error ? { message: err.message } : undefined,
          enrichedEnv
        ),
      });
    }
  });
}
