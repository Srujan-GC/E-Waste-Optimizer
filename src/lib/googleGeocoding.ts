export type ReverseGeocodeResult = {
  ok: boolean;
  formattedAddress: string;
  locality?: string;
  postalCode?: string;
  errorMessage?: string;
  quotaExceeded?: boolean;
};

export function buildGoogleMapsDirectionsUrl(
  lat: number,
  lng: number,
  origin?: { lat: number; lng: number } | null
): string {
  const dest = `${lat.toFixed(6)},${lng.toFixed(6)}`;
  const orig = origin
    ? `&origin=${origin.lat.toFixed(6)},${origin.lng.toFixed(6)}`
    : "";
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(dest)}${orig}&travelmode=driving`;
}

export function isQuotaExceededError(err: unknown): boolean {
  const text =
    err instanceof Error
      ? `${err.name} ${err.message}`
      : typeof err === "object" && err !== null
        ? JSON.stringify(err)
        : String(err ?? "");
  return (
    text.includes("OVER_QUERY_LIMIT") ||
    text.includes("RESOURCE_EXHAUSTED") ||
    text.includes("OverQuotaMapError") ||
    text.includes("QuotaExceededError") ||
    text.includes("429")
  );
}

export function dispatchQuotaExceededIfMatched(err: unknown): boolean {
  if (isQuotaExceededError(err)) {
    window.dispatchEvent(new CustomEvent("gmp-quota-exceeded"));
    return true;
  }
  return false;
}

export async function reverseGeocodeCoordinates(
  geocodingLib: google.maps.GeocodingLibrary | null,
  lat: number,
  lng: number
): Promise<ReverseGeocodeResult> {
  if (!geocodingLib) {
    return {
      ok: false,
      formattedAddress: "",
      errorMessage:
        "Google Geocoding service is still loading or unavailable. You can still type your street address manually while keeping the map pin.",
    };
  }

  try {
    const geocoder = new geocodingLib.Geocoder();
    const response = await geocoder.geocode({
      location: { lat, lng },
    });
    const first = response?.results?.[0];
    if (!first || !first.formatted_address) {
      return {
        ok: false,
        formattedAddress: "",
        errorMessage:
          "No street address was found for these exact coordinates. Please enter or refine your address below.",
      };
    }

    let locality = "";
    let postalCode = "";
    for (const comp of first.address_components || []) {
      if (
        !locality &&
        (comp.types.includes("sublocality_level_1") ||
          comp.types.includes("sublocality") ||
          comp.types.includes("locality"))
      ) {
        locality = comp.long_name;
      }
      if (!postalCode && comp.types.includes("postal_code")) {
        postalCode = comp.long_name;
      }
    }

    return {
      ok: true,
      formattedAddress: first.formatted_address,
      locality: locality || undefined,
      postalCode: postalCode || undefined,
    };
  } catch (err) {
    const isQuota = dispatchQuotaExceededIfMatched(err);
    const errText =
      err instanceof Error ? `${err.name} ${err.message}` : String(err ?? "");
    const lower = errText.toLowerCase();
    const isLegacyOrDenied =
      lower.includes("legacyapinotactivated") ||
      lower.includes("request_denied") ||
      lower.includes("not authorized");

    return {
      ok: false,
      formattedAddress: "",
      quotaExceeded: isQuota,
      errorMessage: isQuota
        ? "Reverse geocoding quota was reached. Your exact pin coordinates are still captured — enter your street address manually."
        : isLegacyOrDenied
          ? "Automatic address lookup is unavailable for this API key configuration, but your exact map coordinates are saved. Enter your street address below."
          : "Could not look up a street address for these coordinates right now. Your exact pin coordinates and ward remain saved — enter your street address below.",
    };
  }
}

