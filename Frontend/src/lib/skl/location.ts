export interface NearbyLocation {
  label: string;
  latitude: number;
  longitude: number;
  isCurrentLocation: boolean;
  source: "default" | "gps" | "gps-approximate" | "manual" | "previous";
  accuracyMeters: number | null;
}

export interface Coordinates {
  latitude: number;
  longitude: number;
  accuracy: number;
  timestamp: number;
}

export type LocationFailure =
  | "permission-denied"
  | "position-unavailable"
  | "timeout"
  | "invalid-position";

const SAVED_MANUAL_LOCATION_KEY = "sks-nearby-manual-location-v1";

export class LocationDetectionError extends Error {
  readonly failure: LocationFailure;

  constructor(failure: LocationFailure) {
    super(failure);
    this.name = "LocationDetectionError";
    this.failure = failure;
  }
}

export function isValidCoordinates(latitude: number, longitude: number): boolean {
  return (
    Number.isFinite(latitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    Number.isFinite(longitude) &&
    longitude >= -180 &&
    longitude <= 180
  );
}

export function isMaharashtraLocation(
  admin1?: string | null,
  country?: string | null,
): boolean {
  const normalize = (value: string) =>
    value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
  return (
    normalize(admin1 ?? "") === "maharashtra" &&
    ["india", "ind", "republic of india"].includes(normalize(country ?? ""))
  );
}

export function gpsAccuracyThresholdMeters(): number {
  const configured = (import.meta.env?.["VITE_GPS_ACCURACY_THRESHOLD_METERS"] as
    | string
    | undefined)?.trim();
  const value = configured ? Number(configured) : 1000;
  return Number.isFinite(value) && value > 0 ? value : 1000;
}

export function isPoorLocationAccuracy(
  accuracyMeters: number,
  thresholdMeters = gpsAccuracyThresholdMeters(),
): boolean {
  return (
    !Number.isFinite(accuracyMeters) ||
    !Number.isFinite(thresholdMeters) ||
    thresholdMeters <= 0 ||
    accuracyMeters > thresholdMeters
  );
}

export function requestFreshPosition(
  geolocation: Pick<Geolocation, "getCurrentPosition">,
  timeout = 15_000,
): Promise<Coordinates> {
  return new Promise((resolve, reject) => {
    geolocation.getCurrentPosition(
      (position) => {
        const { latitude, longitude, accuracy } = position.coords;
        if (
          !isValidCoordinates(latitude, longitude) ||
          !Number.isFinite(accuracy) ||
          accuracy < 0 ||
          !Number.isFinite(position.timestamp)
        ) {
          reject(new LocationDetectionError("invalid-position"));
          return;
        }
        resolve({ latitude, longitude, accuracy, timestamp: position.timestamp });
      },
      (error) => {
        const failure: LocationFailure =
          error.code === 1
            ? "permission-denied"
            : error.code === 2
              ? "position-unavailable"
              : error.code === 3
                ? "timeout"
                : "position-unavailable";
        reject(new LocationDetectionError(failure));
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout },
    );
  });
}

export function loadManualLocation(): NearbyLocation | null {
  try {
    if (typeof localStorage === "undefined") return null;
    const raw = localStorage.getItem(SAVED_MANUAL_LOCATION_KEY);
    if (!raw) return null;
    const location = JSON.parse(raw) as Partial<NearbyLocation>;
    if (
      typeof location.label !== "string" ||
      !isValidCoordinates(Number(location.latitude), Number(location.longitude))
    ) {
      localStorage.removeItem(SAVED_MANUAL_LOCATION_KEY);
      return null;
    }
    return {
      label: location.label,
      latitude: Number(location.latitude),
      longitude: Number(location.longitude),
      isCurrentLocation: false,
      source: "manual",
      accuracyMeters: null,
    };
  } catch (error) {
    console.warn("[nearby-services] unable to restore saved manual location", error);
    return null;
  }
}

export function saveManualLocation(location: NearbyLocation): boolean {
  try {
    if (typeof localStorage === "undefined") return false;
    localStorage.setItem(
      SAVED_MANUAL_LOCATION_KEY,
      JSON.stringify({
        label: location.label,
        latitude: location.latitude,
        longitude: location.longitude,
      }),
    );
    return true;
  } catch (error) {
    console.warn("[nearby-services] unable to save manual location", error);
    return false;
  }
}

export function clearManualLocation(): void {
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.removeItem(SAVED_MANUAL_LOCATION_KEY);
    }
  } catch (error) {
    console.warn("[nearby-services] unable to clear saved manual location", error);
  }
}
