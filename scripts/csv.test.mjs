import assert from "node:assert/strict";
import test from "node:test";
import { parseAmount, parseCsv } from "../lib/csv.ts";

test("preserves quoted multiline fields, escaped quotes, and physical line numbers", () => {
  assert.deepEqual(parseCsv('\uFEFFName,Notes\r\n\r\nA,"first\r\nsecond ""quote"""\rB,plain\n'), [
    { line: 1, cells: ["Name", "Notes"] },
    { line: 3, cells: ["A", 'first\r\nsecond "quote"'] },
    { line: 5, cells: ["B", "plain"] },
  ]);
});

test("rejects an open quote instead of swallowing later rows", () => {
  assert.throws(() => parseCsv('Name,Notes\r\nA,"first\r\nsecond"\r\n\r\nB,"open\r\nC,plain'), {
    name: "CsvSyntaxError",
    line: 5,
    message: "Line 5 has an unclosed quoted field",
  });
});

test("rejects quotes inside unquoted fields and text after a closing quote", () => {
  for (const cell of ['A,b"ad', 'A,"bad"tail']) {
    assert.throws(() => parseCsv(`Name,Notes\n${cell}`), { name: "CsvSyntaxError", line: 2 });
  }
});

test("keeps rows of empty cells so CSV validation can report them", () => {
  assert.deepEqual(parseCsv('A,B\n,\n""\n   \n'), [
    { line: 1, cells: ["A", "B"] },
    { line: 2, cells: ["", ""] },
    { line: 3, cells: [""] },
  ]);
});

test("rejects malformed or partial numeric cells", () => {
  for (const cell of ["12oops34", "12-34", "1,2,3", "1.2.3", "3%", "--1", "1e", "1e309", "1\n200"]) {
    assert.equal(parseAmount(cell), null, cell);
  }
});

test("preserves numeric values when re-importing the app's export", () => {
  for (const value of [0, 1000, 1.234, 1234.56789, 1e-7]) {
    assert.equal(parseAmount(String(value)), value, String(value));
  }
  assert.equal(parseAmount("1e3"), 1000);
});

test("recognizes grouped and decimal spreadsheet formats", () => {
  for (const cell of ["$1,200.50", "1.200,50", "1 200,50", "1\u202f200.50"]) {
    assert.equal(parseAmount(cell), 1200.5, cell);
  }
  assert.equal(parseAmount("$1,200"), 1200);
  assert.equal(parseAmount("-1,50"), -1.5);
});
