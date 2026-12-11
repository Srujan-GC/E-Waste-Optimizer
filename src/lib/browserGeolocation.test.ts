import test from "node:test";
import assert from "node:assert/strict";
import {
  classifyGeolocationError,
  DEFAULT_GEOLOCATION_OPTIONS,
} from "./browserGeolocation";

test("DEFAULT_GEOLOCATION_OPTIONS configures high accuracy, bounded timeout, and cache age", () => {
  assert.equal(DEFAULT_GEOLOCATION_OPTIONS.enableHighAccuracy, true);
  assert.ok((DEFAULT_GEOLOCATION_OPTIONS.timeout ?? 0) >= 8000);
  assert.ok((DEFAULT_GEOLOCATION_OPTIONS.maximumAge ?? 0) > 0);
});

test("classifyGeolocationError distinguishes PERMISSION_DENIED, POSITION_UNAVAILABLE, and TIMEOUT", () => {
  const denied = classifyGeolocationError(
    { code: 1, message: "User denied Geolocation" },
    { hasGeolocationApi: true, isSecureContext: true, permissionsPolicyAllowsGeo: true, inIframe: false }
  );
  assert.equal(denied.kind, "permission_denied");
  assert.equal(denied.code, 1);
  assert.equal(denied.canRetry, true);
  assert.match(denied.instructions || "", /Chrome/i);
  assert.match(denied.instructions || "", /Location/i);

  const unavailable = classifyGeolocationError(
    { code: 2, message: "Network location provider failed" },
    { hasGeolocationApi: true, isSecureContext: true, permissionsPolicyAllowsGeo: true, inIframe: false }
  );
  assert.equal(unavailable.kind, "position_unavailable");
  assert.equal(unavailable.code, 2);
  assert.equal(unavailable.canRetry, true);
  assert.doesNotMatch(unavailable.message, /permission was denied/i);

  const timeout = classifyGeolocationError(
    { code: 3, message: "Timeout expired" },
    { hasGeolocationApi: true, isSecureContext: true, permissionsPolicyAllowsGeo: true, inIframe: false }
  );
  assert.equal(timeout.kind, "timeout");
  assert.equal(timeout.code, 3);
  assert.equal(timeout.canRetry, true);
  assert.doesNotMatch(timeout.message, /permission was denied/i);
});

test("classifyGeolocationError detects iframe Permissions Policy and insecure HTTP contexts", () => {
  const iframeBlocked = classifyGeolocationError(
    { code: 1, message: "Geolocation has been disabled in this document by permissions policy." },
    { hasGeolocationApi: true, isSecureContext: true, inIframe: true, permissionsPolicyAllowsGeo: false }
  );
  assert.equal(iframeBlocked.kind, "iframe_blocked");
  assert.equal(iframeBlocked.canOpenStandaloneTab, true);

  const insecure = classifyGeolocationError(null, {
    hasGeolocationApi: true,
    isSecureContext: false,
  });
  assert.equal(insecure.kind, "insecure_context");
  assert.match(insecure.message, /HTTPS/i);

  const unsupported = classifyGeolocationError(null, {
    hasGeolocationApi: false,
  });
  assert.equal(unsupported.kind, "unsupported");
  assert.equal(unsupported.canRetry, false);
});
