import type { WorkBook, WorkSheet, CellObject } from "xlsx";

export const fields = [
  [
    "code",
    "รหัสนักเรียน",
    "Student ID",
    "เลขประจำตัว",
    "เลขประจำตัวนักเรียน",
    "รหัสประจำตัวนักเรียน",
  ],
  ["prefix", "คำนำหน้า", "Title", "คำนำหน้าชื่อ"],
  ["name", "ชื่อ-นามสกุล", "Full Name", "ชื่อสกุล"],
  ["first", "ชื่อ", "First Name", "ชื่อตัว"],
  ["last", "นามสกุล", "Last Name", "สกุล", "Surname"],
  ["number", "เลขที่", "No", "เลขที่ในห้อง", "เลขที่นักเรียน"],
  ["level", "ระดับชั้น", "Class", "ชั้น", "ชั้นเรียน", "Grade", "ชั้น/ห้อง"],
  ["room", "ห้องเรียน", "Room", "ห้อง"],
  ["email", "อีเมล", "Email"],
];
export type RosterRow = Record<string, string>;
export type ColumnMap = Record<string, number>;
type Utils = typeof import("xlsx").utils;
const normal = (text: string) => text.toLowerCase().replace(/[\s.\-–—_]/g, "");
const aliases = new Map(
  fields.flatMap(([key, ...names]) =>
    names.map((n) => [normal(n), key] as const),
  ),
);
const display = (cell?: CellObject) =>
  cell?.t === "e" ? "" : String(cell?.w ?? cell?.v ?? "").trim();
const digits = (s: string) =>
  s.replace(/[๐-๙]/g, (c) => String(c.charCodeAt(0) - 0x0e50));
const combinedClass = (s: string) =>
  digits(s).match(
    /^(?:(?:ชั้น)?มัธยมศึกษาปีที่\s*|ม\s*\.?\s*)?([1-6])\s*\/\s*(\d+)$/,
  );

export function preferredSheet(book: WorkBook, filename: string) {
  const visible = book.SheetNames.filter(
    (n) => !book.Workbook?.Sheets?.find((s) => s.name === n)?.Hidden,
  );
  const options = visible.length ? visible : book.SheetNames;
  const named = options.filter(
    (n) => n.includes("รายชื่อ") || /^(students?|roster)$/i.test(n),
  );
  const stem = filename.replace(/\.[^.]+$/, "").toLowerCase();
  const matching = named.filter((n) => n.toLowerCase().startsWith(stem));
  const candidates = matching.length
    ? matching
    : named.length
      ? named
      : options;
  return { name: candidates[0], certain: candidates.length === 1 };
}

export function inspectRoster(ws: WorkSheet, utils: Utils) {
  const range = utils.decode_range(ws["!fullref"] || ws["!ref"] || "A1");
  if (range.e.c >= 150 || range.e.r >= 2060)
    throw Error("รองรับสูงสุด 2,000 แถวข้อมูลและ 150 คอลัมน์");
  const cols = Array.from({ length: range.e.c + 1 }, (_, c) =>
    utils.encode_col(c),
  );
  const cell = (r: number, c: number): CellObject | undefined =>
    ws[cols[c] + (r + 1)];
  let header = range.s.r,
    best = -1;
  for (let r = range.s.r; r <= Math.min(range.e.r, range.s.r + 49); r++) {
    const hits = new Set(
      cols
        .map((_, c) => aliases.get(normal(display(cell(r, c)))))
        .filter(Boolean),
    );
    if (hits.size > best) {
      best = hits.size;
      header = r;
    }
  }
  const merges = ws["!merges"] || [];
  const splitCode = cols.findIndex(
    (_, c) =>
      normal(display(cell(header, c))) === "เลข" &&
      normal(display(cell(header + 1, c))) === "ประจำตัว",
  );
  const endHeader = Math.max(
    header + (splitCode >= 0 ? 1 : 0),
    ...merges.filter((m) => m.s.r === header).map((m) => m.e.r),
  );
  const labels = cols.map((_, c) =>
    Array.from({ length: endHeader - header + 1 }, (_, i) =>
      display(cell(header + i, c)),
    )
      .filter(Boolean)
      .join(""),
  );
  const mapping: ColumnMap = Object.fromEntries(
    fields.map(([key]) => [
      key,
      labels.findIndex((label) => aliases.get(normal(label)) === key),
    ]),
  );
  // A merged Thai name heading can cover three distinct data columns.
  const nameMerge = merges.find(
    (m) => m.s.r === header && m.s.c === mapping.name && m.e.c === m.s.c + 2,
  );
  if (nameMerge) {
    const c = nameMerge.s.c;
    const prefixes =
      /^(นาย|นางสาว|นาง|เด็กชาย|เด็กหญิง|ด\.?ช\.?|ด\.?ญ\.?|น\.?ส\.?)$/;
    if (
      Array.from(
        { length: Math.min(15, Math.max(0, range.e.r - endHeader)) },
        (_, i) => endHeader + 1 + i,
      ).some(
        (r) =>
          prefixes.test(display(cell(r, c))) &&
          display(cell(r, c + 1)) &&
          display(cell(r, c + 2)),
      )
    ) {
      mapping.name = -1;
      mapping.prefix = c;
      mapping.first = c + 1;
      mapping.last = c + 2;
      labels.splice(c, 3, "คำนำหน้า", "ชื่อ", "นามสกุล");
    }
  }
  const start = endHeader + 2,
    last = range.e.r + 1;
  if (last < start) throw Error("ไม่พบแถวข้อมูล");
  if (last - start + 1 > 2000) throw Error("รองรับสูงสุด 2,000 แถวข้อมูล");
  // The register ends at the full-width adviser signature. Keep its appendix available for review.
  const footer = merges.find(
    (m) =>
      m.s.r > endHeader &&
      m.s.c === range.s.c &&
      m.e.c >=
        Math.max(mapping.code, mapping.number, mapping.level, mapping.room) &&
      /^ครูที่ปรึกษา(?:\s|$)/.test(display(cell(m.s.r, m.s.c))),
  );
  return {
    cols,
    labels,
    mapping,
    start,
    last,
    footer: footer ? footer.s.r + 1 : null,
  };
}
export type RosterLayout = ReturnType<typeof inspectRoster>;

export function rosterRows(
  ws: WorkSheet,
  layout: RosterLayout,
  map: ColumnMap,
  includeAppendix = false,
) {
  const rows: RosterRow[] = [];
  let appendix = 0;
  const { cols, start, last, footer } = layout;
  for (let source = start; source <= last; source++) {
    if (source === footer) continue;
    const cells = fields.map(([k]) =>
      map[k] >= 0
        ? (ws[cols[map[k]] + source] as CellObject | undefined)
        : undefined,
    );
    if (!cells.some((c) => display(c) || c?.f || c?.F)) continue;
    if (footer !== null && source > footer) {
      appendix++;
      if (!includeAppendix) continue;
    }
    const formula = cells.findIndex((c) => c?.f || c?.F);
    if (formula >= 0)
      throw Error(
        "พบสูตรในคอลัมน์" +
          fields[formula][1] +
          " แถว " +
          source +
          " กรุณาเลือกคอลัมน์ที่เป็นค่าหรือวางเป็นค่าก่อนนำเข้า",
      );
    const row = Object.fromEntries(
      fields.map(([k], i) => [k, display(cells[i])]),
    );
    row.name ||= [row.first, row.last].filter(Boolean).join(" ");
    row.number = digits(row.number);
    const gradePattern = /^(?:(?:ชั้น)?มัธยมศึกษาปีที่\s*|ม\s*\.?\s*)?([1-6])$/;
    const levelParts = combinedClass(row.level),
      roomParts = combinedClass(row.room);
    const grade = digits(row.level).match(gradePattern);
    const parts = levelParts || roomParts;
    if (parts) {
      const explicitRoom =
        roomParts?.[2] ||
        (/^\d+$/.test(digits(row.room)) ? digits(row.room) : "");
      const conflict =
        (grade && grade[1] !== parts[1]) ||
        (roomParts && roomParts[1] !== parts[1]) ||
        (explicitRoom && Number(explicitRoom) !== Number(parts[2]));
      row.level = "ม." + (grade?.[1] || parts[1]);
      row.room =
        conflict || Number(parts[2]) < 1
          ? ""
          : row.level + "/" + Number(parts[2]);
    } else if (grade) {
      row.level = "ม." + grade[1];
      if (/^\d+$/.test(digits(row.room)))
        row.room = row.level + "/" + Number(digits(row.room));
    }
    row.sourceRow = String(source);
    rows.push(row);
  }
  return { rows, appendix };
}
export function readyForPreview(
  map: ColumnMap,
  ws: WorkSheet,
  layout: RosterLayout,
) {
  if (map.code < 0 || map.number < 0 || (map.name < 0 && map.first < 0))
    return false;
  if (map.room >= 0 && map.level >= 0) return true;
  const col = layout.cols[map.level >= 0 ? map.level : map.room];
  if (!col) return false;
  for (
    let r = layout.start;
    r <= Math.min(layout.footer ?? layout.last, layout.last);
    r++
  ) {
    if (combinedClass(display(ws[col + r]))) return true;
  }
  return false;
}
