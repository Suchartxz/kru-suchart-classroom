"use client";
import { useState } from "react";
import type { WorkBook } from "xlsx";
import { Upload, Download, CheckCircle2 } from "lucide-react";
import { useWork, roomName } from "@/lib/workspace";
import { active } from "@/lib/model";
import { excel } from "@/lib/excel";
import {
  fields,
  inspectRoster,
  preferredSheet,
  readyForPreview,
  rosterRows,
  type ColumnMap,
  type RosterLayout,
  type RosterRow,
} from "@/lib/roster";
export function ImportWizard() {
  const w = useWork();
  const [book, setBook] = useState<WorkBook | null>(null),
    [sheet, setSheet] = useState(""),
    [layout, setLayout] = useState<RosterLayout | null>(null),
    [appendix, setAppendix] = useState(0),
    [includeAppendix, setIncludeAppendix] = useState(false),
    [page, setPage] = useState(0),
    [map, setMap] = useState<Record<string, number>>({}),
    [rows, setRows] = useState<RosterRow[]>([]),
    [step, setStep] = useState(1),
    [mode, setMode] = useState("skip"),
    [err, setErr] = useState(""),
    [busy, setBusy] = useState(false),
    [report, setReport] = useState<any>(null),
    [y, setY] = useState(w.year),
    [term, setTerm] = useState(w.term);
  function showPreview(
    b: WorkBook,
    s: string,
    shape: RosterLayout,
    mapping: ColumnMap,
    extra: boolean,
  ) {
    const prepared = rosterRows(b.Sheets[s], shape, mapping, extra);
    if (!prepared.rows.length)
      throw Error("ไม่พบข้อมูลนักเรียนในคอลัมน์ที่เลือก");
    setRows(prepared.rows);
    setAppendix(prepared.appendix);
    setIncludeAppendix(extra);
    setPage(0);
    setStep(3);
    setErr("");
  }
  async function select(b: WorkBook, s: string, automatic = true) {
    setSheet(s);
    setStep(2);
    setLayout(null);
    setMap({});
    setRows([]);
    setErr("");
    setIncludeAppendix(false);
    const { utils } = await import("xlsx");
    const shape = inspectRoster(b.Sheets[s], utils);
    setLayout(shape);
    setMap(shape.mapping);
    if (automatic && readyForPreview(shape.mapping, b.Sheets[s], shape))
      showPreview(b, s, shape, shape.mapping, false);
  }
  async function read(f?: File) {
    if (!f) return;
    setErr("");
    setBusy(true);
    try {
      if (!/\.(xlsx|xls|csv)$/i.test(f.name) || f.size > 5 * 1024 * 1024)
        throw Error("กรุณาใช้ไฟล์ .xlsx, .xls หรือ .csv ไม่เกิน 5 MB");
      if (!term) throw Error("กรุณาเลือกปีการศึกษาและภาคเรียน");
      const X = await import("xlsx"),
        b = X.read(await f.arrayBuffer(), {
          type: "array",
          raw: true,
          cellFormula: true,
          cellHTML: false,
          bookVBA: false,
          sheetRows: 2061,
          codepage: 65001,
        });
      setBook(b);
      const preferred = preferredSheet(b, f.name);
      await select(b, preferred.name, preferred.certain);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function preview(extra = includeAppendix) {
    if (!book || !layout) return;
    try {
      if (!readyForPreview(map, book.Sheets[sheet], layout))
        throw Error(
          "กรุณาจับคู่รหัส ชื่อ เลขที่ และชั้น/ห้อง หรือเลือกคอลัมน์ระดับชั้นและห้องเรียนแยกกัน",
        );
      showPreview(book, sheet, layout, map, extra);
    } catch (e) {
      setErr((e as Error).message);
    }
  }
  const headers = fields.filter((f) => !["first", "last"].includes(f[0]));
  const codeByStudent = new Map(w.db.students.map((s) => [s.id, s.code]));
  const enrolled = w.db.student_enrollments.filter((e) => e.term === term);
  const byCode = new Map(
    enrolled.map((e) => [codeByStudent.get(e.student), e]),
  );
  const seats = new Map(
    active(enrolled).map((e) => [
      roomName(w.db, e.room) + "|" + Number(e.number),
      e.id,
    ]),
  );
  const seenCodes = new Set<string>(),
    seenSeats = new Set<string>();
  const checks = rows.map((r) => {
    const existing = byCode.get(r.code),
      seat = r.room + "|" + Number(r.number);
    if (
      !r.code ||
      !r.name ||
      !r.room ||
      !r.level ||
      !/^\d+$/.test(r.number) ||
      Number(r.number) < 1
    )
      return "ข้อมูลจำเป็นไม่ครบหรือเลขที่ไม่ถูกต้อง";
    if (seenCodes.has(r.code)) return "รหัสซ้ำในไฟล์";
    if (seenSeats.has(seat)) return "เลขที่ซ้ำในไฟล์";
    seenCodes.add(r.code);
    seenSeats.add(seat);
    if (seats.has(seat) && seats.get(seat) !== existing?.id)
      return "เลขที่ซ้ำในห้อง";
    return existing ? "มีรหัสนี้แล้ว" : "พร้อมนำเข้า";
  });
  return (
    <div className="form-area">
      <div className="steps">
        {["เลือกไฟล์", "จับคู่คอลัมน์", "ตรวจสอบ", "สรุปผล"].map((s, i) => (
          <span key={s} className={step === i + 1 ? "now" : ""}>
            {i + 1}. {s}
          </span>
        ))}
      </div>
      {err && (
        <div className="alert" role="alert">
          {err}
        </div>
      )}
      {step === 1 && (
        <>
          <div className="formgrid">
            <label>
              ปีการศึกษา
              <select
                value={y}
                onChange={(e) => {
                  setY(e.target.value);
                  setTerm(
                    w.db.semesters.find((s) => s.year === e.target.value)?.id ||
                      "",
                  );
                }}
              >
                {w.db.academic_years.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.year}
                  </option>
                ))}
              </select>
            </label>
            <label>
              ภาคเรียน
              <select value={term} onChange={(e) => setTerm(e.target.value)}>
                {w.db.semesters
                  .filter((s) => s.year === y)
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
              </select>
            </label>
          </div>
          <label
            className="drop"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              read(e.dataTransfer.files[0]);
            }}
          >
            <Upload size={30} />
            <b>
              {busy ? "กำลังอ่านไฟล์…" : "ลากไฟล์มาวาง หรือเลือกไฟล์ Excel"}
            </b>
            <small>.xlsx, .xls, .csv · ขนาดไม่เกิน 5 MB</small>
            <input
              aria-label="เลือกไฟล์นักเรียน"
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={(e) => read(e.target.files?.[0])}
            />
          </label>
          <button
            className="link"
            onClick={() =>
              excel("แบบฟอร์มนำเข้านักเรียน", [
                {
                  name: "นักเรียน",
                  rows: [
                    headers.map((f) => f[1]),
                    ["00001", "", "นักเรียน ตัวอย่าง", "1", "ม.5", "ม.5/1", ""],
                  ],
                },
              ])
            }
          >
            <Download size={15} />
            ดาวน์โหลด Excel Template
          </button>
        </>
      )}
      {step === 2 && book && (
        <>
          <label>
            แผ่นงาน
            <select
              value={sheet}
              onChange={(e) =>
                select(book, e.target.value).catch((e) => setErr(e.message))
              }
            >
              {book.SheetNames.map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
          <div className="formgrid">
            {fields.map(([k, label]) => (
              <label key={k}>
                {label}
                <select
                  value={map[k] ?? -1}
                  onChange={(e) => setMap({ ...map, [k]: +e.target.value })}
                >
                  <option value={-1}>ไม่ใช้คอลัมน์นี้</option>
                  {(layout?.labels || []).map((h, i) => (
                    <option key={i} value={i}>
                      {h || "คอลัมน์ " + (i + 1)}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          <div>
            {layout?.footer && (
              <label className="check">
                <input
                  type="checkbox"
                  checked={includeAppendix}
                  onChange={(e) => setIncludeAppendix(e.target.checked)}
                />
                รวมรายการหลังบรรทัดครูที่ปรึกษา (แถว {layout.footer})
              </label>
            )}
          </div>
          <div className="formfoot">
            <button className="btn" onClick={() => setStep(1)}>
              ย้อนกลับ
            </button>
            <button
              className="btn primary"
              disabled={!layout}
              onClick={() => preview()}
            >
              ตรวจสอบข้อมูล
            </button>
          </div>
        </>
      )}
      {step === 3 && (
        <>
          <div>
            <b>{sheet}</b> · {rows.length} รายการ ·{" "}
            {new Set(rows.map((r) => r.room).filter(Boolean)).size} ห้องเรียน
          </div>
          <p>
            ตรวจสอบเลขที่ ระดับชั้น และห้องเรียนก่อนยืนยัน
            คลิกเซลล์เพื่อแก้ไขได้
          </p>
          {appendix > 0 && (
            <p>
              มี {appendix} รายการหลังบรรทัดครูที่ปรึกษา (แถว {layout?.footer})
              · {includeAppendix ? "รวมในตัวอย่างแล้ว" : "แยกไว้จากทะเบียนหลัก"}{" "}
              <button
                className="link"
                onClick={() => {
                  setStep(2);
                  setErr("");
                }}
              >
                ตั้งค่ารายการท้ายทะเบียน
              </button>
            </p>
          )}
          <div className="table-wrap import-table">
            <table>
              <thead>
                <tr>
                  {headers.map((f) => (
                    <th key={f[0]}>{f[1]}</th>
                  ))}
                  <th>ผลตรวจสอบ</th>
                </tr>
              </thead>
              <tbody>
                {rows.slice(page * 50, (page + 1) * 50).map((r, i) => (
                  <tr key={i}>
                    {headers.map(([k, label]) => (
                      <td key={k}>
                        <input
                          aria-label={label + " แถว " + r.sourceRow}
                          value={r[k]}
                          onChange={(e) =>
                            setRows(
                              rows.map((x, j) =>
                                page * 50 + i === j
                                  ? { ...x, [k]: e.target.value }
                                  : x,
                              ),
                            )
                          }
                        />
                      </td>
                    ))}
                    <td>{checks[page * 50 + i]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {rows.length > 50 && (
            <div className="formfoot">
              <button
                className="btn"
                disabled={page === 0}
                onClick={() => setPage(page - 1)}
              >
                ก่อนหน้า
              </button>
              <span>
                หน้า {page + 1} / {Math.ceil(rows.length / 50)}
              </span>
              <button
                className="btn"
                disabled={(page + 1) * 50 >= rows.length}
                onClick={() => setPage(page + 1)}
              >
                ถัดไป
              </button>
            </div>
          )}
          <label>
            เมื่อพบรหัสนักเรียนที่มีอยู่แล้ว
            <select value={mode} onChange={(e) => setMode(e.target.value)}>
              <option value="skip">ข้ามข้อมูลที่มีอยู่แล้ว</option>
              <option value="update">อัปเดตข้อมูลเดิม</option>
              <option value="new">เพิ่มเฉพาะข้อมูลใหม่</option>
            </select>
          </label>
          <p>ระบบจะข้ามแถวที่มีข้อผิดพลาดและบันทึกสาเหตุในรายงาน</p>
          <div className="formfoot">
            <button className="btn" onClick={() => setStep(2)}>
              เปลี่ยนแผ่นงานหรือคอลัมน์
            </button>
            <button
              disabled={w.busy}
              className="btn primary"
              onClick={async () => {
                try {
                  const r = await w.run({
                    op: "import",
                    data: { term, rows, mode },
                  });
                  setReport(r);
                  setStep(4);
                } catch (e) {
                  setErr((e as Error).message);
                }
              }}
            >
              {mode === "update"
                ? "ยืนยันนำเข้าและอัปเดตข้อมูลเดิม"
                : "ยืนยันนำเข้าข้อมูล"}
            </button>
          </div>
        </>
      )}
      {step === 4 && report && (
        <>
          <CheckCircle2 className="success-icon" />
          <h3>นำเข้าเสร็จแล้ว</h3>
          <div className="summary-grid">
            {[
              ["ทั้งหมด", report.total],
              ["เพิ่มแล้ว", report.added],
              ["อัปเดต", report.updated],
              ["ข้าม", report.skipped],
              ["ผิดพลาด", report.errors],
            ].map(([l, v]) => (
              <div key={l}>
                <b>{v}</b>
                <small>{l}</small>
              </div>
            ))}
          </div>
          {report.errors > 0 && (
            <button
              className="btn"
              onClick={() =>
                excel("ข้อผิดพลาดการนำเข้า", [
                  {
                    name: "ข้อผิดพลาด",
                    rows: [
                      ["แถว", "รหัสนักเรียน", "สาเหตุ"],
                      ...w.db.import_errors
                        .filter((e) => e.batch === report.batch)
                        .map((e) => [e.row, e.code, e.message]),
                    ],
                  },
                ])
              }
            >
              ดาวน์โหลดรายงานข้อผิดพลาด
            </button>
          )}
          <button className="btn primary" onClick={() => w.go("students")}>
            ดูรายชื่อนักเรียน
          </button>
        </>
      )}
    </div>
  );
}
