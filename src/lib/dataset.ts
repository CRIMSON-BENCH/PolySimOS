// Client-side dataset import: parse CSV/TSV entirely in the browser (your data
// never leaves your device), infer column types, compute quick stats, and hand
// the data off to the in-browser Python console as a pandas DataFrame. Zero deps.

export type ColType = "number" | "string";

export interface Dataset {
  columns: string[];
  rows: (string | number)[][];
  types: ColType[];
  rawDelimited: string; // the original text, for a faithful pandas round-trip
}

export interface ColumnStats {
  name: string;
  type: ColType;
  count: number;
  missing: number;
  min?: number;
  max?: number;
  mean?: number;
}

// Pick the delimiter that appears most on the first non-empty line.
export function detectDelimiter(text: string): string {
  const line = text.split(/\r?\n/).find((l) => l.trim() !== "") ?? "";
  const candidates: [string, RegExp][] = [
    [",", /,/g],
    ["\t", /\t/g],
    [";", /;/g],
    ["|", /\|/g],
  ];
  let best = ",";
  let bestN = -1;
  for (const [d, re] of candidates) {
    const n = (line.match(re) || []).length;
    if (n > bestN) { bestN = n; best = d; }
  }
  return best;
}

// RFC 4180-ish parser: handles quoted fields, escaped quotes (""), and newlines
// inside quotes.
function parseGrid(text: string, delim: string): string[][] {
  const s = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (inQuotes) {
      if (c === '"') {
        if (s[i + 1] === '"') { field += '"'; i++; } else { inQuotes = false; }
      } else {
        field += c;
      }
      continue;
    }
    if (c === '"') { inQuotes = true; }
    else if (c === delim) { row.push(field); field = ""; }
    else if (c === "\n") { row.push(field); rows.push(row); row = []; field = ""; }
    else { field += c; }
  }
  if (field.length > 0 || row.length > 0) { row.push(field); rows.push(row); }
  // Drop fully blank rows.
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

const NUM_RE = /^-?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?$/;

function looksNumeric(v: string): boolean {
  const t = v.trim();
  return t !== "" && NUM_RE.test(t);
}

export function parseDataset(text: string, delimiter?: string): Dataset {
  const delim = delimiter ?? detectDelimiter(text);
  const grid = parseGrid(text, delim);
  if (grid.length === 0) return { columns: [], rows: [], types: [], rawDelimited: text };

  const width = Math.max(...grid.map((r) => r.length));
  // Treat the first row as a header when it is not all-numeric.
  const first = grid[0];
  const headerLike = first.some((c) => c.trim() !== "" && !looksNumeric(c));
  const columns = headerLike
    ? Array.from({ length: width }, (_, i) => (first[i]?.trim() || `col${i + 1}`))
    : Array.from({ length: width }, (_, i) => `col${i + 1}`);
  const body = headerLike ? grid.slice(1) : grid;

  // Infer per-column type: number if every non-empty cell is numeric.
  const types: ColType[] = Array.from({ length: width }, (_, c) => {
    let any = false;
    for (const r of body) {
      const v = r[c];
      if (v == null || v.trim() === "") continue;
      any = true;
      if (!looksNumeric(v)) return "string";
    }
    return any ? "number" : "string";
  });

  const rows: (string | number)[][] = body.map((r) =>
    Array.from({ length: width }, (_, c) => {
      const v = r[c] ?? "";
      return types[c] === "number" && looksNumeric(v) ? parseFloat(v) : v;
    }),
  );

  return { columns, rows, types, rawDelimited: text };
}

export function columnStats(ds: Dataset): ColumnStats[] {
  return ds.columns.map((name, c) => {
    const type = ds.types[c];
    let count = 0;
    let missing = 0;
    let sum = 0;
    let min = Infinity;
    let max = -Infinity;
    for (const r of ds.rows) {
      const v = r[c];
      if (v === "" || v == null) { missing++; continue; }
      count++;
      if (type === "number" && typeof v === "number") {
        sum += v;
        if (v < min) min = v;
        if (v > max) max = v;
      }
    }
    const stat: ColumnStats = { name, type, count, missing };
    if (type === "number" && count > 0) {
      stat.min = min;
      stat.max = max;
      stat.mean = sum / count;
    }
    return stat;
  });
}

// UTF-8-safe base64 so the generated Python round-trips any characters without
// quote-escaping headaches.
function b64utf8(text: string): string {
  if (typeof btoa === "function") {
    return btoa(unescape(encodeURIComponent(text)));
  }
  // SSR fallback (not used in practice — this runs in the browser).
  return Buffer.from(text, "utf-8").toString("base64");
}

// Generate runnable pandas code that reconstructs the DataFrame in the in-browser
// Python console. The data is embedded as base64 so there is nothing to escape.
export function toPandasCode(ds: Dataset, varName = "df"): string {
  const b64 = b64utf8(ds.rawDelimited);
  return [
    "import base64, pandas as pd",
    "from io import StringIO",
    "",
    `_data = base64.b64decode("${b64}").decode("utf-8")`,
    `${varName} = pd.read_csv(StringIO(_data))`,
    `print(${varName}.shape, "rows x cols")`,
    `print(${varName}.head())`,
    `print(${varName}.describe(include="all"))`,
  ].join("\n");
}
