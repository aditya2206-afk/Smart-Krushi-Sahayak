import assert from "node:assert/strict";
import test from "node:test";
import {
  parseArrivalDate,
  parseMandiFile,
  parseSourceReportingDate,
  mandiCanonicalSourceRecordId,
  mandiPricesChanged,
  mandiSyncStatus,
} from "../src/services/mandiService.js";

test("parses supported mandi reporting date formats", () => {
  assert.equal(parseArrivalDate("26/12/2026")?.toISOString(), "2026-12-26T00:00:00.000Z");
  assert.equal(parseArrivalDate("2026-12-26")?.toISOString(), "2026-12-26T00:00:00.000Z");
  assert.equal(parseArrivalDate("31/02/2026"), null);
});

test("preserves the source timestamp reporting day", () => {
  assert.equal(
    parseSourceReportingDate("2026-12-26T04:00:44Z")?.toISOString(),
    "2026-12-26T00:00:00.000Z",
  );
});

test("parses CSV mandi records without inventing units", () => {
  const csv = [
    "State,District,Market,Commodity,Variety,Grade,Arrival_Date,Min_Price,Max_Price,Modal_Price",
    "Maharashtra,Pune,Pune(Moshi),Beans,Other,Local,26/12/2026,4000,6000,5000",
  ].join("\n");
  const rows = parseMandiFile(Buffer.from(csv), "prices.csv");
  assert.equal(rows.length, 1);
  assert.equal(rows[0].state, "Maharashtra");
  assert.equal(rows[0].arrivalDate, "26/12/2026");
  assert.equal(rows[0].modalPrice, "5000");
});

test("canonical source IDs include all identity fields and reporting date", () => {
  const base = {
    state: "Maharashtra",
    district: "Pune",
    market: "Pune(Moshi)",
    commodity: "Beans",
    variety: "Other",
    grade: "Local",
    arrivalDate: new Date("2026-12-26T00:00:00.000Z"),
  };
  const first = mandiCanonicalSourceRecordId(base);
  assert.equal(first, mandiCanonicalSourceRecordId(base));
  assert.notEqual(first, mandiCanonicalSourceRecordId({ ...base, market: "Pune(Pimpri)" }));
  assert.notEqual(first, mandiCanonicalSourceRecordId({ ...base, arrivalDate: new Date("2026-12-25T00:00:00.000Z") }));
});

test("duplicate source rows share a canonical ID and different markets do not", () => {
  const fields = {
    state: "Maharashtra",
    district: "Pune",
    market: "Pune(Moshi)",
    commodity: "Beans",
    variety: "Other",
    grade: "Local",
    arrivalDate: new Date("2026-12-26T00:00:00.000Z"),
  };
  assert.equal(mandiCanonicalSourceRecordId(fields), mandiCanonicalSourceRecordId({ ...fields }));
  assert.notEqual(mandiCanonicalSourceRecordId(fields), mandiCanonicalSourceRecordId({ ...fields, market: "Pune(Pimpri)" }));
});

test("exact existing prices are not updates and changed prices are updates", () => {
  const source = { minPrice: "4000", maxPrice: "6000", modalPrice: "5000" };
  assert.equal(mandiPricesChanged(source, {
    minPrice: "4000", maxPrice: "6000", modalPrice: "5000",
  }), false);
  assert.equal(mandiPricesChanged(source, {
    minPrice: "4100", maxPrice: "6000", modalPrice: "5000",
  }), true);
});

test("same-date new records return SUCCESS regardless of latest database date", () => {
  assert.equal(mandiSyncStatus(75, 0), "SUCCESS");
});

test("same-date exact matches return NO_NEW_DATA and not updates", () => {
  assert.equal(mandiSyncStatus(0, 0), "NO_NEW_DATA");
});

test("older historical records remain distinct by reporting date", () => {
  const fields = {
    state: "Maharashtra",
    district: "Pune",
    market: "Pune(Moshi)",
    commodity: "Beans",
    variety: "Other",
    grade: "Local",
  };
  assert.notEqual(
    mandiCanonicalSourceRecordId({ ...fields, arrivalDate: new Date("2026-12-26T00:00:00.000Z") }),
    mandiCanonicalSourceRecordId({ ...fields, arrivalDate: new Date("2026-12-25T00:00:00.000Z") }),
  );
});

test("changed prices produce update status and exact prices do not", () => {
  assert.equal(mandiSyncStatus(0, 1), "SUCCESS");
  assert.equal(mandiSyncStatus(0, 0), "NO_NEW_DATA");
});
