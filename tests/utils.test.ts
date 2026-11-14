import { describe, expect, it } from "vitest";
import {
  calculateCR,
  calculateProfit,
  calculateROI,
  calculateROAS,
  formatDayKey,
  formatDayLabel,
  formatPercent,
  initials,
  roiTone,
  roundTo,
} from "@/lib/utils";

describe("derived metrics", () => {
  it("computes CR as conversions over clicks in percent", () => {
    expect(calculateCR(5, 1000)).toBe(0.5);
  });

  it("computes ROI as profit over spend in percent", () => {
    expect(calculateROI(150, 100)).toBe(50);
    expect(calculateROI(80, 100)).toBe(-20);
  });

  it("computes ROAS as revenue over spend", () => {
    expect(calculateROAS(300, 100)).toBe(3);
  });

  it("computes profit as revenue minus spend", () => {
    expect(calculateProfit(150.5, 100.25)).toBe(50.25);
  });

  it("returns neutral values instead of NaN/Infinity on zero denominators", () => {
    expect(calculateCR(5, 0)).toBe(0);
    expect(calculateROI(150, 0)).toBe(0);
    expect(calculateROAS(150, 0)).toBe(0);
  });
});

describe("formatting", () => {
  it("signs percentages with two decimals", () => {
    expect(formatPercent(12.345)).toBe("+12.35%");
    expect(formatPercent(-8)).toBe("-8.00%");
    expect(formatPercent(0)).toBe("+0.00%");
  });

  it("rounds to two decimals by default", () => {
    expect(roundTo(1.235)).toBe(1.24);
    expect(roundTo(1.234)).toBe(1.23);
    expect(roundTo(57.12345, 1)).toBe(57.1);
  });

  it("tones ROI by sign", () => {
    expect(roiTone(0.01)).toBe("positive");
    expect(roiTone(-0.01)).toBe("negative");
    expect(roiTone(0)).toBe("neutral");
  });

  it("takes up to two capital initials, with a fallback", () => {
    expect(initials("Ivan Ivanov")).toBe("II");
    expect(initials("Cher")).toBe("C");
    expect(initials("   ")).toBe("?");
  });
});

describe("UTC day handling", () => {
  // The machine runs in UTC+4: a local formatter would render UTC midnight as the
  // previous day. These assertions pin the UTC reading the DATE columns rely on.
  it("labels a @db.Date value by its UTC fields, not the local timezone", () => {
    expect(formatDayLabel(new Date("2026-11-14T00:00:00.000Z"))).toBe("14.11");
    expect(formatDayLabel(new Date("2026-01-01T00:00:00.000Z"))).toBe("01.01");
  });

  it("accepts ISO strings the same way", () => {
    expect(formatDayLabel("2026-11-14T00:00:00.000Z")).toBe("14.11");
  });

  it("keys a day by the ISO date part", () => {
    expect(formatDayKey(new Date("2026-11-14T23:59:59.000Z"))).toBe("2026-11-14");
  });
});