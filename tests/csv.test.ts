import { describe, expect, it } from "vitest";
import { normaliseHeader, parseAmount, parseCsv, splitMulti } from "@/lib/csv";
import { buildCsv } from "@/lib/http";

describe("parseCsv", () => {
  it("reads plain comma-separated rows", () => {
    expect(parseCsv("a,b,c\n1,2,3")).toEqual([
      ["a", "b", "c"],
      ["1", "2", "3"],
    ]);
  });

  it("strips a UTF-8 BOM from the first header cell", () => {
    expect(parseCsv("\uFEFFOffer,Angle\nNutra,Quiz")).toEqual([
      ["Offer", "Angle"],
      ["Nutra", "Quiz"],
    ]);
  });

  it("keeps commas, line breaks and doubled quotes inside quoted fields", () => {
    expect(parseCsv('name,notes\n"Acme, Inc","line1\nline2 ""quoted"" end"')).toEqual([
      ["name", "notes"],
      ["Acme, Inc", 'line1\nline2 "quoted" end'],
    ]);
  });

  it("treats CRLF, LF and bare CR as row ends", () => {
    expect(parseCsv("a,b\r\n1,2\n3,4\r5,6")).toEqual([
      ["a", "b"],
      ["1", "2"],
      ["3", "4"],
      ["5", "6"],
    ]);
  });

  it("skips blank lines but keeps a row of empty cells for the validator", () => {
    expect(parseCsv("a,b\n\n,,\n1,2\n")).toEqual([
      ["a", "b"],
      ["", "", ""],
      ["1", "2"],
    ]);
  });

  it("reads a quote mid-field as data, not as an opener", () => {
    expect(parseCsv('a\nsay "hi" now')).toEqual([["a"], ['say "hi" now']]);
  });

  it("accepts exactly what buildCsv writes (round trip)", () => {
    const rows = [
      ["Nutra, FR", 'He said "go"', "line1\nline2"],
      ["plain", "", "0"],
    ];
    expect(parseCsv(buildCsv(["Name", "Notes", "Extra"], rows))).toEqual([
      ["Name", "Notes", "Extra"],
      ...rows,
    ]);
  });
});

describe("normaliseHeader", () => {
  it("collapses case and punctuation", () => {
    expect(normaliseHeader("Budget Spent ($)")).toBe("budgetspent");
    expect(normaliseHeader("offerId")).toBe("offerid");
  });
});

describe("splitMulti", () => {
  it("splits on spaces, commas and semicolons", () => {
    expect(splitMulti("US CA")).toEqual(["US", "CA"]);
    expect(splitMulti("US,CA;FR")).toEqual(["US", "CA", "FR"]);
    expect(splitMulti("  ")).toEqual([]);
  });
});

describe("parseAmount", () => {
  it("reads bare and decimal numbers", () => {
    expect(parseAmount("1200")).toBe(1200);
    expect(parseAmount("1200.5")).toBe(1200.5);
  });

  it("reads spreadsheet money with currency and thousand separators", () => {
    expect(parseAmount("$1,200")).toBe(1200);
    expect(parseAmount("1 200")).toBe(1200);
    expect(parseAmount("1.200")).toBe(1200);
  });

  it("reads the European decimal comma", () => {
    expect(parseAmount("1.200,50")).toBe(1200.5);
    expect(parseAmount("1200,5")).toBe(1200.5);
  });

  it("returns null instead of a silent zero on unreadable cells", () => {
    expect(parseAmount("")).toBeNull();
    expect(parseAmount("n/a")).toBeNull();
    expect(parseAmount("-")).toBeNull();
  });
});