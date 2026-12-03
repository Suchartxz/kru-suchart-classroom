const assert = require("node:assert/strict");
const X = require("xlsx");
const {
  inspectRoster,
  preferredSheet,
  rosterRows,
  readyForPreview,
} = require("../lib/roster.ts");
module.exports = function testRoster() {
  const ws = X.utils.aoa_to_sheet([
    ["ทะเบียนนักเรียน"],
    [],
    [
      "ลำดับที่",
      "เลข",
      "ชื่อ - นามสกุล",
      "",
      "",
      "ห้องเดิม",
      "ชั้น",
      "เลขที่",
      "ID",
    ],
    ["", "ประจำตัว"],
    [101, "00007", "นางสาว", "ชื่อสมมติ", "สกุลสมมติ", "4/1", 46027, "๗", ""],
    [],
    ["ครูที่ปรึกษา ตัวอย่าง"],
    [102, "00008", "นาย", "ตัวอย่าง", "สมมติ", "4/1", "4/2", 8],
  ]);
  ws.G5.w = "5/10";
  ws.I5 = { t: "n", f: "1+1", v: 2 };
  ws["!merges"] = ["C3:E4", "G3:G4", "A7:I7"].map(X.utils.decode_range);
  const b = {
    SheetNames: ["old", "m5-2570-1(รายชื่อ)", "กิจกรรม"],
    Workbook: { Sheets: [{ name: "old", Hidden: 1 }] },
  };
  assert.deepEqual(preferredSheet(b, "m5-2570-1.xlsx"), {
    name: "m5-2570-1(รายชื่อ)",
    certain: true,
  });
  const layout = inspectRoster(ws, X.utils);
  assert.equal(readyForPreview(layout.mapping, ws, layout), true);
  const { rows, appendix } = rosterRows(ws, layout, layout.mapping);
  assert.equal(appendix, 1);
  assert.equal(rows.length, 1);
  const r = rows[0];
  assert.deepEqual(
    [r.code, r.number, r.level, r.room, r.prefix, r.name, r.sourceRow],
    ["00007", "7", "ม.5", "ม.5/10", "นางสาว", "ชื่อสมมติ สกุลสมมติ", "5"],
  );
  assert.equal(rosterRows(ws, layout, layout.mapping, true).rows.length, 2);
  ws.B5.f = "1+1";
  assert.throws(() => rosterRows(ws, layout, layout.mapping), /แถว 5/);
  const flat = X.utils.aoa_to_sheet([
    ["Student ID", "Full Name", "No", "Class", "Room"],
    ["00009", "สมมติ", 2, "ม.4", "2"],
  ]);
  const flatLayout = inspectRoster(flat, X.utils);
  assert.equal(
    rosterRows(flat, flatLayout, flatLayout.mapping).rows[0].room,
    "ม.4/2",
  );
  flat.E2.v = "ม.5/2";
  delete flat.E2.w;
  assert.equal(
    rosterRows(flat, flatLayout, flatLayout.mapping).rows[0].room,
    "",
  );
};
