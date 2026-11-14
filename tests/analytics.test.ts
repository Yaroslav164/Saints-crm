import { describe, expect, it } from "vitest";
import { buildFunnel, sliceOf } from "@/lib/analytics";

const row = (overrides: Partial<Parameters<typeof sliceOf>[0][number]> = {}) => ({
  id: "b",
  name: "Bundle",
  status: "TESTING" as const,
  isArchived: false,
  offer: { id: "o", name: "Offer", payoutUSD: 0 },
  buyer: { id: "u", name: "Buyer" },
  spent: 0,
  revenue: 0,
  clicks: 0,
  conversions: 0,
  ...overrides,
});

describe("sliceOf", () => {
  it("computes group ROI from the group's sums, not as an average of member ROIs", () => {
    // A $40 test at +100% and a $4000 test at -10%: the mean of ROIs would be
    // +45%, the honest group ROI is (3680 - 4040) / 4040 ≈ -8.9%.
    const slice = sliceOf([
      row({ spent: 40, revenue: 80 }),
      row({ spent: 4000, revenue: 3600 }),
    ]);
    expect(slice.spent).toBe(4040);
    expect(slice.revenue).toBe(3680);
    expect(slice.roi).toBe(-8.9);
    expect(slice.profit).toBe(-360);
  });

  it("sums counters and computes CR from the sums", () => {
    const slice = sliceOf([
      row({ spent: 10, revenue: 20, clicks: 100, conversions: 2 }),
      row({ spent: 10, revenue: 10, clicks: 300, conversions: 6 }),
    ]);
    expect(slice.clicks).toBe(400);
    expect(slice.conversions).toBe(8);
    expect(slice.cr).toBe(2);
    expect(slice.bundles).toBe(2);
  });

  it("returns neutral values for an empty group", () => {
    const slice = sliceOf([]);
    expect(slice.roi).toBe(0);
    expect(slice.cr).toBe(0);
    expect(slice.bundles).toBe(0);
  });
});

describe("buildFunnel", () => {
  const groups = [
    { status: "IDEA" as const, _count: { _all: 4 } },
    { status: "TESTING" as const, _count: { _all: 3 } },
    { status: "PROFIT" as const, _count: { _all: 2 } },
    { status: "SCALE" as const, _count: { _all: 1 } },
  ];

  it("starts from every active bundle and narrows by status", () => {
    const funnel = buildFunnel(groups);
    expect(funnel.map((stage) => stage.count)).toEqual([10, 6, 3, 1]);
  });

  it("reports shares of the first stage and conversions from the previous one", () => {
    const funnel = buildFunnel(groups);
    expect(funnel[0].share).toBe(100);
    expect(funnel[0].conversion).toBeNull();
    expect(funnel[1].conversion).toBe(60);
    expect(funnel[2].conversion).toBe(50);
  });

  it("does not divide by zero on an empty team", () => {
    const funnel = buildFunnel([]);
    expect(funnel.every((stage) => stage.count === 0 && stage.share === 0)).toBe(true);
    expect(funnel[1].conversion).toBeNull();
  });
});