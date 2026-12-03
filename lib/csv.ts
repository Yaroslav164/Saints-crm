/**
 * CSV reading. `lib/http.ts` already writes CSV, so the quoting rules live next to
 * each other by convention: this parser accepts exactly what `buildCsv` produces —
 * comma-separated, fields quoted only when they contain a comma, a quote or a line
 * break, quotes doubled inside a quoted field, CRLF line endings, UTF-8 BOM.
 *
 * A spreadsheet file is untrusted input of the worst kind (a whole table at once),
 * so the parser has no delimiters to guess, no auto-typing and no line-count policy:
 * it turns text into records and every decision about what a cell means is made
 * by the caller, where it can be validated and reported per row.
 */

type CsvRecord = { line: number; cells: string[] };

export class CsvSyntaxError extends Error {
  readonly line: number;

  constructor(line: number, problem: string) {
    super(`Line ${line} ${problem}`);
    this.name = "CsvSyntaxError";
    this.line = line;
  }
}

/** Reads quoted fields and tracks physical lines, including inside multiline values. */
export function parseCsv(text: string): CsvRecord[] {
  const source = text.replace(/^\uFEFF/, "");
  const rows: CsvRecord[] = [];
  let cells: string[] = [];
  let field = "";
  let state: "plain" | "quoted" | "closed" = "plain";
  let line = 1;
  let rowLine = 1;
  let quoteLine = 1;

  const endField = () => {
    cells.push(field);
    field = "";
    state = "plain";
  };

  const endRow = () => {
    const hasRecord = cells.length > 0 || state === "closed" || field.trim() !== "";
    endField();
    if (hasRecord) rows.push({ line: rowLine, cells });
    cells = [];
  };

  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];

    if (char === "\r" || char === "\n") {
      const newline = char === "\r" && source[index + 1] === "\n" ? "\r\n" : char;
      index += newline.length - 1;
      if (state === "quoted") {
        field += newline;
        line += 1;
      } else {
        endRow();
        line += 1;
        rowLine = line;
      }
      continue;
    }

    if (state === "quoted") {
      if (char === '"') {
        if (source[index + 1] === '"') {
          field += '"';
          index += 1;
        } else {
          state = "closed";
        }
      } else {
        field += char;
      }
      continue;
    }

    if (char === ",") {
      endField();
      continue;
    }

    if (state === "closed") throw new CsvSyntaxError(line, "has text after a closing quote");

    if (char === '"') {
      if (field !== "") throw new CsvSyntaxError(line, "has an unexpected quote in an unquoted field");
      state = "quoted";
      quoteLine = line;
    } else {
      field += char;
    }
  }

  if (state === "quoted") throw new CsvSyntaxError(quoteLine, "has an unclosed quoted field");
  endRow();
  return rows;
}

/** Header cells are matched case- and punctuation-insensitively, so `offerId` variants collapse. */
export function normaliseHeader(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

/**
 * Multi-value cells. The export writes GEOs and tags space-separated (a comma inside an
 * unquoted cell would break the row), so space is accepted first; comma and semicolon
 * are there for files typed by hand in a spreadsheet.
 */
export function splitMulti(value: string): string[] {
  return value
    .split(/[,;\s]+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

/** Parses the entire numeric cell. A single dot is decimal so exports keep their precision. */
export function parseAmount(value: string): number | null {
  const text = value.trim().replace(/[\u00a0\u202f]/g, " ").replace(/^([+-]?)\$ */, "$1");
  let normalized: string;

  if (/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:e[+-]?\d+)?$/i.test(text)) {
    normalized = text;
  } else if (/^[+-]?\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(text)) {
    normalized = text.replaceAll(",", "");
  } else if (/^[+-]?\d{1,3}(?:\.\d{3})+(?:,\d+)?$/.test(text)) {
    normalized = text.replaceAll(".", "").replace(",", ".");
  } else if (/^[+-]?\d{1,3}(?: \d{3})+(?:[.,]\d+)?$/.test(text)) {
    normalized = text.replaceAll(" ", "").replace(",", ".");
  } else if (/^[+-]?\d+,\d+$/.test(text)) {
    normalized = text.replace(",", ".");
  } else {
    return null;
  }

  const number = Number(normalized);
  return Number.isFinite(number) ? number : null;
}
