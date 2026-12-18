import assert from "node:assert/strict";
import test from "node:test";
import { isWithinMaharashtraBoundary } from "../src/services/maharashtraLocation.js";
import {
  clearNearbyServicesCacheForTests,
  getNearbyServices,
} from "../src/services/nearbyServicesService.js";

const originalEndpoints = process.env["OVERPASS_ENDPOINTS"];
const input = {
  lat: 17.08813,
  lon: 74.45712,
  radiusKm: 5,
  category: "all" as const,
};

function providerResponse(
  status: number,
  body: unknown,
  headers: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...headers },
  });
}

test.beforeEach(() => {
  process.env["OVERPASS_ENDPOINTS"] =
    "https://primary.overpass.test/api,https://secondary.overpass.test/api";
  clearNearbyServicesCacheForTests();
});

test.after(() => {
  if (originalEndpoints === undefined) delete process.env["OVERPASS_ENDPOINTS"];
  else process.env["OVERPASS_ENDPOINTS"] = originalEndpoints;
  clearNearbyServicesCacheForTests();
});

test("returns successful empty results and identifies cached responses with age", async () => {
  const originalFetch = globalThis.fetch;
  let requests = 0;
  globalThis.fetch = async () => {
    requests += 1;
    return providerResponse(200, {
      elements: [],
      osm3s: { timestamp_osm_base: "2026-12-18T00:00:00Z" },
    });
  };
  try {
    const first = await getNearbyServices(input);
    const second = await getNearbyServices(input);
    assert.deepEqual(first.data, []);
    assert.equal(first.cached, false);
    assert.equal(second.cached, true);
    assert.ok(second.cacheAgeSeconds >= 0);
    assert.equal(requests, 1);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("does not immediately retry a rate-limited provider and preserves Retry-After", async () => {
  const originalFetch = globalThis.fetch;
  let requests = 0;
  globalThis.fetch = async () => {
    requests += 1;
    return providerResponse(429, { remark: "rate limited" }, { "retry-after": "37" });
  };
  try {
    await assert.rejects(getNearbyServices(input), (error: unknown) => {
      const serviceError = error as Error & { statusCode?: number; retryAfterSeconds?: number };
      return serviceError.statusCode === 429 && serviceError.retryAfterSeconds === 37;
    });
    assert.equal(requests, 1);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("uses one configured fallback after an HTTP 504", async () => {
  const originalFetch = globalThis.fetch;
  const endpoints: string[] = [];
  globalThis.fetch = async (inputUrl) => {
    const url = String(inputUrl);
    endpoints.push(url);
    return url.includes("primary")
      ? providerResponse(504, { remark: "timeout" })
      : providerResponse(200, { elements: [] });
  };
  try {
    const result = await getNearbyServices(input);
    assert.equal(result.data.length, 0);
    assert.deepEqual(endpoints, [
      "https://primary.overpass.test/api",
      "https://secondary.overpass.test/api",
    ]);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("tries the configured fallback once after a network error", async () => {
  const originalFetch = globalThis.fetch;
  let requests = 0;
  globalThis.fetch = async () => {
    requests += 1;
    if (requests === 1) throw new TypeError("network disconnected");
    return providerResponse(200, { elements: [] });
  };
  try {
    const result = await getNearbyServices(input);
    assert.equal(result.data.length, 0);
    assert.equal(requests, 2);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("tries one fallback after a provider request timeout", async () => {
  const originalFetch = globalThis.fetch;
  let requests = 0;
  globalThis.fetch = async () => {
    requests += 1;
    if (requests === 1) throw new DOMException("request timed out", "AbortError");
    return providerResponse(200, { elements: [] });
  };
  try {
    const result = await getNearbyServices(input);
    assert.equal(result.data.length, 0);
    assert.equal(requests, 2);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("honors timeout cooldown instead of repeatedly calling failed endpoints", async () => {
  const originalFetch = globalThis.fetch;
  let requests = 0;
  globalThis.fetch = async () => {
    requests += 1;
    return providerResponse(504, { remark: "timeout" });
  };
  try {
    await assert.rejects(getNearbyServices(input));
    const firstRequestCount = requests;
    await assert.rejects(getNearbyServices(input), (error: unknown) =>
      (error as { statusCode?: number }).statusCode === 504,
    );
    assert.equal(requests, firstRequestCount);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("uses the current coordinates, radius, and category in each provider query", async () => {
  const originalFetch = globalThis.fetch;
  const queries: string[] = [];
  globalThis.fetch = async (_url, init) => {
    queries.push(new URLSearchParams(String(init?.body)).get("data") ?? "");
    return providerResponse(200, { elements: [] });
  };
  try {
    await getNearbyServices({ ...input, lat: 18.51957, lon: 73.85535, radiusKm: 10, category: "fuel" });
    assert.match(queries[0] ?? "", /around:10000,18\.51957,73\.85535/);
    assert.match(queries[0] ?? "", /amenity.*fuel/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("accepts Maharashtra coordinates and rejects Karnataka and Telangana coordinates", () => {
  assert.equal(isWithinMaharashtraBoundary(17.6599, 75.9064), true);
  assert.equal(isWithinMaharashtraBoundary(17.08813, 74.45712), true);
  assert.equal(isWithinMaharashtraBoundary(18.51957, 73.85535), true);
  assert.equal(isWithinMaharashtraBoundary(19.076, 72.8777), true);
  assert.equal(isWithinMaharashtraBoundary(12.9716, 77.5946), false);
  assert.equal(isWithinMaharashtraBoundary(17.385, 78.4867), false);
});
