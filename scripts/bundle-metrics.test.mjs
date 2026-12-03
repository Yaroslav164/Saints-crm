import assert from "node:assert/strict";
import { test } from "node:test";
import { applyBundleMetricChange, bundleMetricChange, initialBundleMetric, MAX_BUNDLE_COUNTER } from "../lib/bundle-metrics.ts";

const totals = { budgetSpent: 120, revenue: 150, clicks: 30, conversions: 5 };

test("assigns initial totals only to an explicitly chosen day", () => {
  assert.equal(initialBundleMetric(totals), undefined);
  assert.deepEqual(initialBundleMetric({ ...totals, metricDate: "2026-12-03" }), {
    date: new Date("2026-12-03T00:00:00.000Z"),
    spent: 120,
    revenue: 150,
    clicks: 30,
    conversions: 5,
  });
});

test("assigns only the change in existing totals, including corrections", () => {
  const updated = { ...totals, revenue: 140, clicks: 46 };
  assert.deepEqual(bundleMetricChange(updated, totals), {
    spent: 0,
    revenue: -10,
    clicks: 16,
    conversions: 0,
  });
  assert.equal(bundleMetricChange(updated, updated), undefined);
});

test("keeps empty bundles out of period reporting", () => {
  assert.equal(initialBundleMetric({
    metricDate: "2026-12-03", budgetSpent: 0, revenue: 0, clicks: 0, conversions: 0,
  }), undefined);
});

const emptyDay = { spent: 0, revenue: 0, clicks: 0, conversions: 0 };

test("rejects deductions beyond the amount recorded for the selected day", () => {
  for (const field of Object.keys(emptyDay)) {
    assert.ok("error" in applyBundleMetricChange(null, { ...emptyDay, [field]: -1 }));
  }
});

test("allows same-day reversals, including fractional currency", () => {
  const opened = { spent: 0.3, revenue: 150, clicks: 30, conversions: 5 };
  const reverse = { spent: -(0.1 + 0.2), revenue: -150, clicks: -30, conversions: -5 };
  assert.deepEqual(applyBundleMetricChange(opened, reverse), emptyDay);
});

test("protects both daily counters from database overflow", () => {
  for (const field of ["clicks", "conversions"]) {
    assert.ok("error" in applyBundleMetricChange({ ...emptyDay, [field]: MAX_BUNDLE_COUNTER }, { ...emptyDay, [field]: 1 }));
    assert.equal(applyBundleMetricChange({ ...emptyDay, [field]: MAX_BUNDLE_COUNTER - 1 }, { ...emptyDay, [field]: 1 })[field], MAX_BUNDLE_COUNTER);
  }
});

test("permits repairing a negative legacy metric without permitting a further deduction", () => {
  const legacy = { ...emptyDay, revenue: -5 };
  assert.equal(applyBundleMetricChange(legacy, { ...emptyDay, revenue: 3 }).revenue, -2);
  assert.ok("error" in applyBundleMetricChange(legacy, { ...emptyDay, revenue: -1 }));
});
