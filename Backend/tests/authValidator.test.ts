import assert from "node:assert/strict";
import test from "node:test";
import { registerSchema } from "../src/validators/authValidator.js";
import { farmerProfileSchema } from "../src/validators/profileValidator.js";

const validFarmerRegistration = {
  name: "Rutuja Farmer",
  email: "rutuja@example.test",
  password: "farmer-pass-123",
  role: "FARMER",
  farmerProfile: {
    phone: "9876543210",
    village: "Akluj",
    district: "Solapur",
    state: "Maharashtra",
    preferredLanguage: "Marathi",
    farmSize: "2.5 Acres",
    mainCrops: ["Cotton", "Soybean"],
  },
};

test("validates complete farmer registration details", () => {
  const parsed = registerSchema.safeParse(validFarmerRegistration);
  assert.equal(parsed.success, true);
  if (parsed.success) {
    assert.deepEqual(parsed.data.farmerProfile?.mainCrops, ["Cotton", "Soybean"]);
    assert.equal(parsed.data.email, "rutuja@example.test");
  }
});

test("requires farmer information and validates farmer mobile numbers", () => {
  const withoutProfile = registerSchema.safeParse({
    name: "Rutuja Farmer",
    email: "rutuja@example.test",
    password: "farmer-pass-123",
    role: "FARMER",
  });
  assert.equal(withoutProfile.success, false);

  const invalidMobile = registerSchema.safeParse({
    ...validFarmerRegistration,
    farmerProfile: { ...validFarmerRegistration.farmerProfile, phone: "12345" },
  });
  assert.equal(invalidMobile.success, false);

  const invalidFarmSize = registerSchema.safeParse({
    ...validFarmerRegistration,
    farmerProfile: { ...validFarmerRegistration.farmerProfile, farmSize: "100001 Acres" },
  });
  assert.equal(invalidFarmSize.success, false);
});

test("allows seller and buyer registration with their required profiles", () => {
  const seller = registerSchema.safeParse({
    name: "Produce Seller",
    email: "seller@example.test",
    password: "seller-pass-123",
    role: "SELLER",
    sellerProfile: {
      phone: "9876543210",
      businessName: "Green Produce Shop",
      state: "Maharashtra",
      district: "Pune",
      taluka: "Haveli",
      village: "Hadapsar",
      pincode: "411028",
      address: "Market Yard, Hadapsar",
      productCategories: ["VEGETABLE", "FRUIT"],
    },
  });
  const buyer = registerSchema.safeParse({
    name: "Produce Buyer",
    email: "buyer@example.test",
    password: "buyer-pass-123",
    role: "BUYER",
    buyerProfile: {
      phone: "9876543211",
      state: "Maharashtra",
      district: "Pune",
      taluka: "Haveli",
      village: "Hadapsar",
      pincode: "411028",
      address: "Market Yard, Hadapsar",
    },
  });
  assert.equal(seller.success, true);
  assert.equal(buyer.success, true);
});

test("requires seller and buyer role-specific profiles", () => {
  const seller = registerSchema.safeParse({
    name: "Missing Seller Info",
    email: "missing-seller@example.test",
    password: "seller-pass-123",
    role: "SELLER",
  });
  const buyer = registerSchema.safeParse({
    name: "Missing Buyer Info",
    email: "missing-buyer@example.test",
    password: "buyer-pass-123",
    role: "BUYER",
  });
  assert.equal(seller.success, false);
  assert.equal(buyer.success, false);
});

test("keeps profile edits permissive for existing farmers with partial profile data", () => {
  const parsed = farmerProfileSchema.safeParse({
    name: "Existing Farmer",
    phone: "9876543210",
  });
  assert.equal(parsed.success, true);
});
