import assert from "node:assert/strict";
import test from "node:test";
import {
  clearManualLocation,
  isPoorLocationAccuracy,
  isValidCoordinates,
  loadManualLocation,
  LocationDetectionError,
  requestFreshPosition,
  saveManualLocation,
} from "../src/lib/skl/location.ts";

type GeolocationSuccess = Parameters<PositionCallback>[0];
type GeolocationFailure = Parameters<PositionErrorCallback>[0];

function fakeGeolocation(
  position: GeolocationSuccess | GeolocationFailure,
  failed = false,
) {
  let actualOptions: PositionOptions | undefined;
  const geolocation = {
    getCurrentPosition(
      success: PositionCallback,
      error?: PositionErrorCallback | null,
      options?: PositionOptions,
    ) {
      actualOptions = options;
      if (failed) error?.(position as GeolocationFailure);
      else success(position as GeolocationSuccess);
    },
  };
  return { geolocation, get options() { return actualOptions; } };
}

function position(
  latitude: number,
  longitude: number,
  accuracy = 25,
  timestamp = Date.now(),
): GeolocationSuccess {
  return {
    coords: {
      latitude,
      longitude,
      accuracy,
      altitude: null,
      altitudeAccuracy: null,
      heading: null,
      speed: null,
      toJSON: () => ({}),
    },
    timestamp,
    toJSON: () => ({}),
  } as GeolocationSuccess;
}

test("requests a fresh high-accuracy GPS fix and returns coordinates with metadata", async () => {
  const fake = fakeGeolocation(position(17.08813, 74.45712));
  const result = await requestFreshPosition(fake.geolocation);

  assert.deepEqual(result, {
    latitude: 17.08813,
    longitude: 74.45712,
    accuracy: 25,
    timestamp: result.timestamp,
  });
  assert.equal(fake.options?.enableHighAccuracy, true);
  assert.equal(fake.options?.maximumAge, 0);
  assert.equal(fake.options?.timeout, 15_000);
});

for (const [label, code, failure] of [
  ["permission denied", 1, "permission-denied"],
  ["position unavailable", 2, "position-unavailable"],
  ["request timeout", 3, "timeout"],
] as const) {
  test(`classifies ${label} separately`, async () => {
    const error = { code, message: label } as GeolocationFailure;
    const fake = fakeGeolocation(error, true);
    await assert.rejects(requestFreshPosition(fake.geolocation), (caught: unknown) =>
      caught instanceof LocationDetectionError && caught.failure === failure,
    );
  });
}

test("rejects coordinates outside legal ranges", async () => {
  const fake = fakeGeolocation(position(91, 74));
  await assert.rejects(requestFreshPosition(fake.geolocation), (caught: unknown) =>
    caught instanceof LocationDetectionError && caught.failure === "invalid-position",
  );
  assert.equal(isValidCoordinates(17.08813, 74.45712), true);
  assert.equal(isValidCoordinates(Number.NaN, 74), false);
});

test("flags inaccurate fixes and stores manual locations only", () => {
  assert.equal(isPoorLocationAccuracy(1000), false);
  assert.equal(isPoorLocationAccuracy(1001), true);
  assert.equal(isPoorLocationAccuracy(Number.NaN), true);

  const store = new Map<string, string>();
  const originalStorage = globalThis.localStorage;
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
      removeItem: (key: string) => store.delete(key),
    },
  });
  try {
    const palus = {
      label: "Pālus, Sangli, Maharashtra, India",
      latitude: 17.08813,
      longitude: 74.45712,
      isCurrentLocation: false,
      source: "manual" as const,
      accuracyMeters: null,
    };
    assert.equal(saveManualLocation(palus), true);
    assert.deepEqual(loadManualLocation(), palus);
    clearManualLocation();
    assert.equal(loadManualLocation(), null);
  } finally {
    if (originalStorage === undefined) delete (globalThis as { localStorage?: Storage }).localStorage;
    else Object.defineProperty(globalThis, "localStorage", { configurable: true, value: originalStorage });
  }
});
