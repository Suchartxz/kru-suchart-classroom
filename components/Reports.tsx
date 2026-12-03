"use client";
import { useState } from "react";
import { Download, FileSpreadsheet } from "lucide-react";
import { termData, useWork, roomName, gradeRows } from "@/lib/workspace";
import { excel } from "@/lib/excel";
export function Reports() {
  const w = useWork(),
    { db, term } = w,
    { rooms, enroll, groups } = termData(db, term);
  const [report, setReport] = useState("รายชื่อนักเรียน"),
    [room, setRoom] = useState(""),
    [split, setSplit] = useState(true),
    [saving, setSaving] = useState(false);
  function rows(filter: string) {
    const ok = (id: string) => !filter || id === filter,
      gs = gradeRows(db, term).filter((r) => ok(r.e.room));
    if (report === "รายชื่อนักเรียน")
      return [
        ["รหัสนักเรียน", "ชื่อ-นามสกุล", "เลขที่", "ห้องเรียน", "อีเมล"],
        ...enroll
          .filter((e) => ok(e.room))
          .map((e) => [
            db.students.find((s) => s.id === e.student)?.code,
            e.name,
            e.number,
            roomName(db, e.room),
            e.email,
          ]),
      ];
    if (report === "ความคืบหน้ากลุ่มโครงงาน")
      return [
        [
          "กลุ่ม",
          "โครงงาน",
          "ห้อง",
          "ครูที่ปรึกษา",
          "สมาชิก",
          "ขั้นที่สำเร็จ",
          "ขั้นทั้งหมด",
        ],
        ...groups
          .filter((g) => ok(g.room))
          .map((g) => [
            g.name,
            db.research_projects.find((p) => p.group === g.id)?.title,
            roomName(db, g.room),
            g.advisor,
            db.group_members.filter((m) => m.group === g.id).length,
            db.milestones.filter((m) => m.group === g.id && m.done).length,
            db.milestones.filter((m) => m.group === g.id).length,
          ]),
      ];
    if (report === "ประวัติการส่งงาน")
      return [
        [
          "งาน",
          "นักเรียน",
          "ห้อง",
          "ครั้งที่",
          "เวลาส่ง (กรุงเทพฯ)",
          "ลิงก์",
          "หมายเหตุ",
        ],
        ...gs.flatMap((r) =>
          db.submission_versions
            .filter((v) => v.submission === r.sub?.id)
            .map((v) => [
              r.task.title,
              r.e.name,
              roomName(db, r.e.room),
              v.version,
              new Date(v.at).toLocaleString("th-TH", {
                timeZone: "Asia/Bangkok",
              }),
              v.url,
              v.note,
            ]),
        ),
      ];
    if (report === "คะแนนรวม" || report === "คะแนนรายห้อง")
      return [
        ["ห้อง", "รหัสนักเรียน", "นักเรียน", "คะแนนที่ได้", "คะแนนเต็มทั้งหมด"],
        ...enroll
          .filter((e) => ok(e.room))
          .map((e) => {
            const own = gs.filter((g) => g.e.id === e.id);
            return [
              roomName(db, e.room),
              db.students.find((s) => s.id === e.student)?.code,
              e.name,
              own.reduce(
                (n, r) =>
                  n +
                  (r.state === "ตรวจแล้ว" ? Number(r.grade?.score || 0) : 0),
                0,
              ),
              own.reduce((n, r) => n + Number(r.task.max), 0),
            ];
          }),
      ];
    return [
      ["งาน", "ห้อง", "นักเรียน", "สถานะ", "คะแนน", "คะแนนเต็ม", "ความคิดเห็น"],
      ...gs
        .filter((r) => report !== "รายชื่อที่ยังไม่ส่งงาน" || !r.sub)
        .map((r) => [
          r.task.title,
          roomName(db, r.e.room),
          r.e.name,
          r.state,
          r.state === "ตรวจแล้ว" ? r.grade?.score : "",
          r.task.max,
          r.grade?.comment || "",
        ]),
    ];
  }
  const counts = rows(room).length - 1;
  return (
    <div className="form-area">
      <div className="report-intro">
        <span className="tile mint">
          <FileSpreadsheet />
        </span>
        <div>
          <h3>ส่งออกรายงาน Excel</h3>
          <p>ใช้ข้อมูลจากภาคเรียนที่เลือก · {counts} รายการ</p>
        </div>
      </div>
      <label>
        ประเภทรายงาน
        <select value={report} onChange={(e) => setReport(e.target.value)}>
          {[
            "รายชื่อนักเรียน",
            "คะแนนรายงาน",
            "คะแนนรวม",
            "คะแนนรายห้อง",
            "รายชื่อที่ยังไม่ส่งงาน",
            "ประวัติการส่งงาน",
            "ความคืบหน้ากลุ่มโครงงาน",
          ].map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
      </label>
      <label>
        ห้องเรียน
        <select value={room} onChange={(e) => setRoom(e.target.value)}>
          <option value="">ทุกห้องเรียน</option>
          {rooms.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>
      </label>
      <label className="check">
        <input
          type="checkbox"
          checked={split}
          onChange={(e) => setSplit(e.target.checked)}
        />
        แยกแผ่นงานตามห้องเรียน
      </label>
      <button
        className="btn primary"
        disabled={saving}
        onClick={async () => {
          setSaving(true);
          try {
            const list = rooms.filter((r) => !room || r.id === room);
            await excel(
              report,
              split && list.length
                ? list.map((r) => ({ name: r.name, rows: rows(r.id) }))
                : [{ name: report, rows: rows(room) }],
            );
            w.notify("ดาวน์โหลดรายงานแล้ว");
          } catch {
            w.notify("สร้างรายงานไม่สำเร็จ", true);
          } finally {
            setSaving(false);
          }
        }}
      >
        <Download size={16} />
        {saving ? "กำลังสร้างไฟล์…" : "ดาวน์โหลด Excel"}
      </button>
    </div>
  );
}
