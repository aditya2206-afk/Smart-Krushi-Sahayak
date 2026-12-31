import assert from "node:assert/strict";
import test from "node:test";
import { AuthRequestError, fetchCurrentUser, registerRequest } from "../src/lib/skl/auth.ts";

const originalFetch = globalThis.fetch;

test.afterEach(() => {
  globalThis.fetch = originalFetch;
});

test("restores a valid backend session and maps the authoritative role", async () => {
  globalThis.fetch = async () =>
    new Response(
      JSON.stringify({
        success: true,
        user: { id: 8, name: "Farmer", email: "farmer@example.test", role: "FARMER" },
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    );

  const user = await fetchCurrentUser("valid-token");
  assert.equal(user.role, "FARMER");
  assert.equal(user.email, "farmer@example.test");
});

test("identifies expired sessions by HTTP status without masking the status", async () => {
  globalThis.fetch = async () =>
    new Response(JSON.stringify({ message: "Invalid or expired token" }), {
      status: 401,
      headers: { "content-type": "application/json" },
    });

  await assert.rejects(fetchCurrentUser("expired-token"), (error: unknown) =>
    error instanceof AuthRequestError && error.statusCode === 401,
  );
});

test("reports an unreachable authentication backend as a recoverable connection error", async () => {
  globalThis.fetch = async () => {
    throw new TypeError("fetch failed");
  };

  await assert.rejects(fetchCurrentUser("valid-token"), (error: unknown) =>
    error instanceof AuthRequestError && error.statusCode === null,
  );
});

test("times out unresolved session verification", async () => {
  globalThis.fetch = (_input, init) =>
    new Promise((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => {
        reject(new DOMException("Aborted", "AbortError"));
      });
    });

  await assert.rejects(fetchCurrentUser("valid-token", 5), (error: unknown) =>
    error instanceof AuthRequestError && /timed out/i.test(error.message),
  );
});

test("serializes Buyer and Seller role-specific registration profiles", async () => {
  const bodies: string[] = [];
  globalThis.fetch = async (_input, init) => {
    bodies.push(String(init?.body ?? ""));
    return new Response(
      JSON.stringify({
        success: true,
        user: {
          id: 99,
          name: "Test User",
          email: "test@example.test",
          role: "BUYER",
        },
      }),
      { status: 201, headers: { "content-type": "application/json" } },
    );
  };

  await registerRequest({
    name: "Buyer User",
    email: "buyer@example.test",
    password: "buyer-pass-123",
    role: "BUYER",
    buyerProfile: {
      phone: "9876543210",
      state: "Maharashtra",
      district: "Pune",
      taluka: "Haveli",
      village: "Hadapsar",
      pincode: "411028",
      address: "Market Yard",
    },
  });
  await registerRequest({
    name: "Seller User",
    email: "seller@example.test",
    password: "seller-pass-123",
    role: "SELLER",
    sellerProfile: {
      phone: "9876543211",
      businessName: "Green Shop",
      state: "Maharashtra",
      district: "Pune",
      taluka: "Haveli",
      village: "Hadapsar",
      pincode: "411028",
      address: "Market Yard",
      productCategories: ["VEGETABLE", "FRUIT"],
    },
  });

  const buyer = JSON.parse(bodies[0] ?? "{}") as Record<string, unknown>;
  const seller = JSON.parse(bodies[1] ?? "{}") as Record<string, unknown>;
  assert.equal(buyer["role"], "BUYER");
  assert.equal("buyerProfile" in buyer, true);
  assert.equal("sellerProfile" in buyer, false);
  assert.equal(seller["role"], "SELLER");
  assert.equal("sellerProfile" in seller, true);
  assert.equal("buyerProfile" in seller, false);
});
