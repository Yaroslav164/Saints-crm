import { describe, expect, it } from "vitest";
import {
  bundleSchema,
  bundleUpdateSchema,
  passwordChangeSchema,
  passwordResetSchema,
} from "@/lib/validations";

const validBundle = {
  name: "Test bundle",
  offerId: "offer-1",
  angle: "Quiz landing",
  geoIds: ["geo-1"],
  status: "IDEA",
  budgetPlanned: 100,
  budgetSpent: 50,
  revenue: 80,
  clicks: 1000,
  conversions: 20,
  tagIds: [],
};

describe("bundleUpdateSchema (the zod 4 partial trap)", () => {
  it("rejects an empty patch", () => {
    expect(bundleUpdateSchema.safeParse({}).success).toBe(false);
  });

  it("accepts a single field without filling defaults into the rest", () => {
    const parsed = bundleUpdateSchema.safeParse({ status: "PROFIT" });
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(Object.keys(parsed.data)).toEqual(["status"]);
  });

  it("still enforces field rules on a partial patch", () => {
    expect(bundleUpdateSchema.safeParse({ name: "x" }).success).toBe(false);
  });
});

describe("bundleSchema", () => {
  it("rejects conversions above clicks", () => {
    const parsed = bundleSchema.safeParse({ ...validBundle, conversions: 2000 });
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      expect(parsed.error.issues.some((issue) => issue.path.includes("conversions"))).toBe(true);
    }
  });

  it("applies create-time defaults only on the create schema", () => {
    const parsed = bundleSchema.safeParse({
      name: "Test bundle",
      offerId: "offer-1",
      angle: "Quiz landing",
      geoIds: ["geo-1"],
      budgetSpent: 50,
      revenue: 80,
      clicks: 1000,
      conversions: 20,
      tagIds: [],
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.status).toBe("IDEA");
      expect(parsed.data.budgetPlanned).toBe(0);
    }
  });
});

describe("password schemas", () => {
  it("requires the new password to differ from the current one", () => {
    expect(passwordChangeSchema.safeParse({ currentPassword: "saints2026", newPassword: "saints2026" }).success).toBe(false);
    expect(passwordChangeSchema.safeParse({ currentPassword: "saints2026", newPassword: "newSecret2026" }).success).toBe(true);
  });

  it("keeps the bcrypt 72-byte ceiling and the 8-char floor", () => {
    expect(passwordResetSchema.safeParse({ newPassword: "short" }).success).toBe(false);
    expect(passwordResetSchema.safeParse({ newPassword: "a".repeat(73) }).success).toBe(false);
    expect(passwordResetSchema.safeParse({ newPassword: "a".repeat(72) }).success).toBe(true);
  });
});