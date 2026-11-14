import { describe, expect, it } from "vitest";
import { describeChange, fieldLabel } from "@/lib/timeline";

describe("describeChange", () => {
  it("renders a status move from the enum key with emoji and label", () => {
    const change = describeChange("status", "IDEA", "TESTING");
    expect(change.label).toBe("status");
    expect(change.from).toBe("💡 Idea");
    expect(change.to).toBe("🧪 Testing");
    expect(change.isStatus).toBe(true);
    expect(change.isCreation).toBe(false);
  });

  it("renders money fields as currency", () => {
    const change = describeChange("budgetSpent", "100", "1234.5");
    expect(change.from).toBe("$100.00");
    expect(change.to).toBe("$1,234.50");
  });

  it("renders the archive flag as words", () => {
    expect(describeChange("isArchived", "false", "true").to).toBe("archived");
    expect(describeChange("isArchived", "true", "false").to).toBe("active");
  });

  it("marks bundle and import rows as creation events", () => {
    expect(describeChange("bundle", null, "x").isCreation).toBe(true);
    expect(describeChange("import", null, "x").isCreation).toBe(true);
    expect(describeChange("import", null, "x").to).toBe("imported this bundle");
  });

  it("has no previous value when the old one is null or empty", () => {
    expect(describeChange("name", null, "New").from).toBeNull();
    expect(describeChange("name", "", "New").from).toBeNull();
  });

  it("keeps an unknown field key visible instead of dropping it", () => {
    const change = describeChange("futureField", "old", "new");
    expect(change.label).toBe("futureField");
    expect(change.from).toBe("old");
    expect(change.to).toBe("new");
  });
});

describe("fieldLabel", () => {
  it("labels known keys and passes unknown ones through", () => {
    expect(fieldLabel("budgetPlanned")).toBe("planned budget");
    expect(fieldLabel("somethingNew")).toBe("somethingNew");
  });
});