"use client";
import { useState, useEffect } from "react";
import {
  Search,
  Plus,
  Download,
  Trash2,
  Pencil,
  RotateCcw,
  Copy,
  FolderOpen,
  School,
  FileText,
  Check,
  ExternalLink,
  CalendarDays,
  Settings,
  Pin,
  History,
  FileSpreadsheet,
} from "lucide-react";
import { useWork, termData, gradeRows, roomName } from "@/lib/workspace";
import {
  active,
  bangkokDate,
  dateText,
  roles,
  targets,
  type Item,
  type Table,
} from "@/lib/model";
import { excel, download } from "@/lib/excel";
import { Reports } from "./Reports";
const titles: Record<string, string> = {
  classrooms: "ห้องเรียน",
  student_enrollments: "นักเรียน",
  assignments: "งาน",
  announcements: "ประกาศ",
  research_groups: "กลุ่มโครงงาน",
};
export function Blank({
  text = "ยังไม่มีรายการในมุมมองนี้",
}: {
  text?: string;
}) {
  return (
    <div className="empty">
      <FolderOpen size={28} />
      <p>{text}</p>
    </div>
  );
}
export function GradeLine({
  row,
}: {
  row: ReturnType<typeof gradeRows>[number];
}) {
  const w = useWork(),
    { e, task, sub, state, grade, version } = row;
  const [score, setScore] = useState(grade?.score ?? ""),
    [comment, setComment] = useState(grade?.comment || ""),
    [flag, setFlag] = useState(""),
    [group, setGroup] = useState(false);
  useEffect(() => {
    setScore(grade?.score ?? "");
    setComment(grade?.comment || "");
  }, [grade?.at, grade?.score, grade?.comment]);
  async function save(revise = false) {
    if (!sub || (!revise && score === "")) return;
    if (
      !revise &&
      String(score) === String(grade?.score ?? "") &&
      comment === (grade?.comment || "") &&
      !group
    )
      return;
    setFlag("กำลังบันทึก…");
    try {
      await w.run(
        {
          op: "grade",
          id: sub.id,
          data: {
            version: sub.version,
            enrollment: e.id,
            score,
            comment,
            revise,
            group,
          },
        },
        true,
      );
      setFlag("บันทึกแล้ว");
    } catch {
      setFlag("บันทึกไม่สำเร็จ");
    }
  }
  return (
    <tr>
      <td>{e.number}</td>
      <td>
        <b>{e.name}</b>
        <small>
          {roomName(w.db, e.room)} · {task.title}
        </small>
        {task.rubric && <small>เกณฑ์ · {task.rubric}</small>}
      </td>
      <td>
        <span className="badge">{state}</span>
        {sub && <small>{dateText(sub.at, true)}</small>}
      </td>
      <td>
        {version ? (
          <a
            className="link"
            href={version.url}
            target="_blank"
            rel="noreferrer"
          >
            เปิดผลงาน <ExternalLink size={13} />
          </a>
        ) : (
          "—"
        )}
      </td>
      <td>
        {sub && (
          <>
            <input
              aria-label={"คะแนนของ " + e.name}
              className="score"
              type="number"
              min="0"
              max={task.max}
              step=".01"
              value={score}
              onChange={(v) => setScore(v.target.value)}
              onBlur={() => save()}
            />{" "}
            / {task.max}
            {w.db.school_settings[0]?.scoreStyle === "ร้อยละ" &&
              grade?.score != null && (
                <small>{((grade.score / task.max) * 100).toFixed(1)}%</small>
              )}
            {task.type === "group" && (
              <label className="check">
                <input
                  type="checkbox"
                  checked={group}
                  onChange={(e) => setGroup(e.target.checked)}
                />
                ทั้งกลุ่ม
              </label>
            )}
          </>
        )}
      </td>
      <td>
        {sub && (
          <>
            <input
              aria-label="ความคิดเห็น"
              value={comment}
              onChange={(v) => setComment(v.target.value)}
              onBlur={() => save()}
            />
            <small role="status">{flag}</small>
            <div className="rowactions">
              <button className="link" onClick={() => save()}>
                <Check size={13} />
                บันทึก
              </button>
              {task.revise && (
                <button className="link" onClick={() => save(true)}>
                  ส่งกลับแก้ไข
                </button>
              )}
              <button
                className="link"
                onClick={async (ev) => {
                  const next = ev.currentTarget
                    .closest("tr")
                    ?.nextElementSibling?.querySelector<HTMLInputElement>(
                      "input.score",
                    );
                  await save();
                  next?.focus();
                }}
              >
                คนถัดไป
              </button>
              <button
                className="icon-btn"
                aria-label="ประวัติคะแนน"
                onClick={() => w.open({ kind: "history", item: sub })}
              >
                <History size={15} />
              </button>
            </div>
          </>
        )}
      </td>
    </tr>
  );
}
export default function WorkspacePage() {
  const w = useWork(),
    { db, page, term, actor } = w,
    { rooms, enroll, tasks, posts, groups } = termData(db, term);
  const [q, setQ] = useState(""),
    [room, setRoom] = useState(""),
    [level, setLevel] = useState(""),
    [state, setState] = useState(""),
    [task, setTask] = useState(""),
    [selected, setSelected] = useState<string[]>([]);
  const student = actor.role === "student",
    admin = actor.role === "admin";
  const matches = (...s: unknown[]) =>
    s.join(" ").toLowerCase().includes(q.toLowerCase().trim());
  const roomOk = (id: string) => !room || id === room;
  const trash = (t: Table, x: Item) =>
    w.open({ kind: "trash", table: t, item: x });
  const edit = (kind: string, x?: Item) => w.open({ kind, item: x });
  const toggle = (id: string) =>
    setSelected((v) =>
      v.includes(id) ? v.filter((x) => x !== id) : [...v, id],
    );
  const code = (e: Item) =>
    db.students.find((s) => s.id === e.student)?.code || "";
  const students = enroll
    .filter(
      (e) =>
        matches(e.name, code(e)) &&
        roomOk(e.room) &&
        (!level || db.classrooms.find((r) => r.id === e.room)?.level === level),
    )
    .sort(
      (a, b) =>
        roomName(db, a.room).localeCompare(roomName(db, b.room)) ||
        +a.number - +b.number,
    );
  const scores = gradeRows(db, term).filter(
    (r) =>
      roomOk(r.e.room) &&
      (!task || r.task.id === task) &&
      matches(r.e.name, r.task.title) &&
      (!state ||
        (state === "pending"
          ? r.sub && !["ตรวจแล้ว", "ต้องแก้ไข"].includes(r.state)
          : r.state === state)),
  );
  const exportRoster = () =>
    excel("รายชื่อนักเรียน", [
      {
        name: "รายชื่อ",
        rows: [
          ["รหัสนักเรียน", "ชื่อ-นามสกุล", "เลขที่", "ห้องเรียน", "อีเมล"],
          ...students.map((e) => [
            code(e),
            e.name,
            e.number,
            roomName(db, e.room),
            e.email,
          ]),
        ],
      },
    ]).catch(() => w.notify("ส่งออกไม่สำเร็จ", true));
  const addButton = (kind: string, label: string) => (
    <button className="btn primary" onClick={() => edit(kind)}>
      <Plus size={16} />
      {label}
    </button>
  );
  const editTrash = (kind: string, t: Table, x: Item) => (
    <div className="rowactions">
      <button
        className="icon-btn"
        aria-label={"แก้ไข " + (x.title || x.name || "รายการ")}
        onClick={() => edit(kind, x)}
      >
        <Pencil size={16} />
      </button>
      <button
        className="icon-btn"
        aria-label="ย้ายไปถังขยะ"
        onClick={() => trash(t, x)}
      >
        <Trash2 size={16} />
      </button>
    </div>
  );
  const filter = (
    <div className="filters">
      <label className="search">
        <Search size={16} />
        <input
          placeholder="ค้นหา…"
          aria-label="ค้นหารายการ"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </label>
      {[
        "students",
        "assignments",
        "announcements",
        "groups",
        "grading",
      ].includes(page) && (
        <select
          aria-label="กรองห้องเรียน"
          value={room}
          onChange={(e) => setRoom(e.target.value)}
        >
          <option value="">ทุกห้องเรียน</option>
          {rooms.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>
      )}
      {page === "students" && (
        <select
          aria-label="กรองระดับชั้น"
          value={level}
          onChange={(e) => setLevel(e.target.value)}
        >
          <option value="">ทุกระดับชั้น</option>
          {[...new Set(rooms.map((r) => r.level))].map((l) => (
            <option key={l}>{l}</option>
          ))}
        </select>
      )}
      {page === "grading" && (
        <>
          <select
            aria-label="กรองงาน"
            value={task}
            onChange={(e) => setTask(e.target.value)}
          >
            <option value="">ทุกงาน</option>
            {tasks.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title}
              </option>
            ))}
          </select>
          <select
            aria-label="กรองสถานะ"
            value={state}
            onChange={(e) => setState(e.target.value)}
          >
            <option value="">ทุกสถานะ</option>
            <option value="pending">เฉพาะรอตรวจ</option>
            {["ยังไม่ส่ง", "ตรวจแล้ว", "ต้องแก้ไข"].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </>
      )}
    </div>
  );
  if (page === "reports")
    return (
      <section className="panel">
        <Reports />
      </section>
    );
  if (page === "settings")
    return (
      <section className="panel">
        <h3>{db.school_settings[0]?.school}</h3>
        <p>{db.school_settings[0]?.subject}</p>
        <button
          className="btn primary"
          onClick={() => edit("settings", db.school_settings[0])}
        >
          <Settings size={16} />
          แก้ไขการตั้งค่า
        </button>
      </section>
    );
  if (page === "audit")
    return (
      <section className="panel">
        <div className="toolbar">
          <h3>ประวัติการใช้งาน</h3>
          <button
            className="btn"
            onClick={() =>
              download(
                "IS-backup-" + bangkokDate() + ".json",
                new Blob(
                  [
                    JSON.stringify({
                      format: "is-classroom-v1",
                      at: new Date().toISOString(),
                      db,
                    }),
                  ],
                  { type: "application/json" },
                ),
              )
            }
          >
            <Download size={16} />
            สำรองข้อมูล
          </button>
          <button className="btn" onClick={() => edit("restoreBackup")}>
            <RotateCcw size={16} />
            กู้คืนข้อมูล
          </button>
        </div>
        {filter}
        {db.audit_logs
          .filter((x) => matches(x.action, x.actor_name))
          .slice()
          .reverse()
          .map((x) => (
            <div className="listitem" key={x.id}>
              <History size={16} />
              <span>
                {x.action} · {x.actor_name}
                <small>
                  {new Date(x.at).toLocaleString("th-TH", {
                    timeZone: "Asia/Bangkok",
                  })}
                </small>
              </span>
            </div>
          ))}
      </section>
    );
  if (page === "accounts")
    return (
      <section className="panel">
        <div className="toolbar">
          <h3>บัญชีของโรงเรียน</h3>
          {!w.local && addButton("invite", "เชิญผู้ใช้งาน")}
          <button className="btn" onClick={() => edit("linkAccount")}>
            เชื่อมบัญชีนักเรียน
          </button>
        </div>
        {filter}
        {db.profiles
          .filter((p) => matches(p.name))
          .map((p) => (
            <div className="listitem" key={p.id}>
              <span className="avatar">{p.name.slice(0, 1)}</span>
              <b>{p.name}</b>
              <span className="badge">
                {roles[p.role as keyof typeof roles]}
              </span>
              {p.id !== actor.id && (
                <button className="link end" onClick={() => edit("role", p)}>
                  เปลี่ยนสิทธิ์
                </button>
              )}
            </div>
          ))}
      </section>
    );
  if (page === "years")
    return (
      <section className="panel">
        <div className="toolbar">
          <h3>ปีการศึกษาทั้งหมด</h3>
          {addButton("year", "เพิ่มปีการศึกษา")}
        </div>
        {filter}
        {db.academic_years
          .filter((y) => matches(y.year))
          .sort((a, b) => b.year - a.year)
          .map((y) => (
            <div className="record" key={y.id}>
              <span className="tile blue">
                <CalendarDays />
              </span>
              <div className="grow">
                <h3>
                  ปีการศึกษา {y.year}{" "}
                  {y.current && <span className="badge green">ปีปัจจุบัน</span>}
                </h3>
                <p>
                  {db.semesters
                    .filter((s) => s.year === y.id)
                    .map((t) => t.name)
                    .join(" · ")}{" "}
                  ·{" "}
                  {
                    {
                      open: "เปิดใช้งาน",
                      closed: "ปิดปีการศึกษา",
                      archived: "จัดเก็บแล้ว",
                    }[y.state as string]
                  }
                </p>
              </div>
              <div className="rowactions">
                <button className="btn" onClick={() => edit("semester", y)}>
                  เพิ่มภาคเรียน
                </button>
                <button
                  className="icon-btn"
                  aria-label="แก้ไขปีการศึกษา"
                  onClick={() => edit("year", y)}
                >
                  <Pencil size={16} />
                </button>
                <button
                  className="icon-btn"
                  aria-label="ลบปีการศึกษา"
                  onClick={() => edit("deleteYear", y)}
                >
                  <Trash2 size={16} />
                </button>
              </div>
            </div>
          ))}
        {!db.academic_years.length && (
          <Blank text="เริ่มต้นด้วยการเพิ่มปีการศึกษาแรก" />
        )}
      </section>
    );
  if (page === "trash") {
    const items = Object.keys(titles).flatMap((t) =>
      db[t as Table]
        .filter(
          (x) =>
            x.deleted_at &&
            x.term === term &&
            matches(x.name, x.title, titles[t]),
        )
        .map((x) => ({ t, x })),
    );
    return (
      <section className="panel">
        <h3>
          รายการที่ลบ · กู้คืนได้ภายใน {db.school_settings[0]?.retention || 30}{" "}
          วัน
        </h3>
        {filter}
        {items.map(({ t, x }) => (
          <div className="record" key={x.id}>
            <Trash2 size={18} />
            <div className="grow">
              <b>{x.name || x.title}</b>
              <small>
                {titles[t]} · {dateText(x.deleted_at, true)}
              </small>
            </div>
            <button
              className="btn"
              onClick={() => w.open({ kind: "restore", table: t, item: x })}
            >
              <RotateCcw size={15} />
              กู้คืน
            </button>
            {admin && (
              <button
                className="btn danger"
                onClick={() => w.open({ kind: "purge", table: t, item: x })}
              >
                ลบถาวร
              </button>
            )}
          </div>
        ))}
        {!items.length && <Blank text="ถังขยะว่าง" />}
      </section>
    );
  }
  if (page === "grading")
    return (
      <section className="panel">
        <div className="toolbar">
          <h3>ตารางตรวจงาน</h3>
          <button
            className="btn"
            disabled={!scores.some((r) => r.sub)}
            onClick={() =>
              w.open({
                kind: "bulkGrade",
                item: {
                  id: "",
                  rows: scores
                    .filter((r) => r.sub)
                    .map((r) => ({
                      submission: r.sub!.id,
                      version: r.sub!.version,
                      enrollment: r.e.id,
                    })),
                  max: Math.min(
                    ...scores.filter((r) => r.sub).map((r) => r.task.max),
                  ),
                },
              })
            }
          >
            ให้คะแนนตามตัวกรอง
          </button>
          <button
            className="btn"
            onClick={() =>
              excel("ตารางตรวจงาน", [
                {
                  name: "คะแนน",
                  rows: [
                    [
                      "งาน",
                      "เลขที่",
                      "นักเรียน",
                      "ห้อง",
                      "สถานะ",
                      "คะแนน",
                      "ความคิดเห็น",
                    ],
                    ...scores.map((r) => [
                      r.task.title,
                      r.e.number,
                      r.e.name,
                      roomName(db, r.e.room),
                      r.state,
                      r.grade?.score,
                      r.grade?.comment,
                    ]),
                  ],
                },
              ])
            }
          >
            <Download size={16} />
            ส่งออก Excel
          </button>
        </div>
        {filter}
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                {[
                  "เลขที่",
                  "นักเรียน / งาน",
                  "สถานะ",
                  "ผลงาน",
                  "คะแนน",
                  "ความคิดเห็น",
                ].map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {scores.map((r) => (
                <GradeLine key={r.id + String(r.sub?.version)} row={r} />
              ))}
            </tbody>
          </table>
        </div>
        {!scores.length && <Blank />}
      </section>
    );
  if (page === "students")
    return (
      <section className="panel">
        <div className="toolbar">
          <h3>
            รายชื่อนักเรียน <span className="badge">{students.length} คน</span>
          </h3>
          <button className="btn" onClick={exportRoster}>
            <Download size={16} />
            ส่งออก
          </button>
          <button className="btn" onClick={() => edit("import")}>
            <FileSpreadsheet size={16} />
            นำเข้า Excel
          </button>
          {addButton("student", "เพิ่มนักเรียน")}
        </div>
        {filter}
        {selected.length > 0 && (
          <div className="selection">
            เลือก {selected.length} คน{" "}
            <button
              className="link"
              onClick={() => w.open({ kind: "bulkMove", ids: selected })}
            >
              ย้ายห้อง
            </button>
            <button
              className="link"
              onClick={() =>
                w.open({
                  kind: "trash",
                  ids: selected,
                  table: "student_enrollments",
                })
              }
            >
              ย้ายไปถังขยะ
            </button>
            <button className="link" onClick={() => setSelected([])}>
              ยกเลิก
            </button>
          </div>
        )}
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>
                  <input
                    type="checkbox"
                    aria-label="เลือกทุกคนที่แสดง"
                    checked={
                      !!students.length &&
                      students.every((e) => selected.includes(e.id))
                    }
                    onChange={(e) =>
                      setSelected(
                        e.target.checked ? students.map((r) => r.id) : [],
                      )
                    }
                  />
                </th>
                {[
                  "รหัสนักเรียน",
                  "ชื่อ-นามสกุล",
                  "ห้องเรียน",
                  "เลขที่",
                  "จัดการ",
                ].map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {students.map((e) => (
                <tr key={e.id}>
                  <td>
                    <input
                      type="checkbox"
                      aria-label={"เลือก " + e.name}
                      checked={selected.includes(e.id)}
                      onChange={() => toggle(e.id)}
                    />
                  </td>
                  <td>{code(e)}</td>
                  <td>
                    <input
                      className="inline"
                      aria-label="ชื่อ-นามสกุล"
                      key={e.name}
                      defaultValue={e.name}
                      onBlur={(v) => {
                        if (v.target.value !== e.name)
                          w.run({
                            op: "student",
                            id: e.id,
                            data: { ...e, code: code(e), name: v.target.value },
                          }).catch(() => {
                            v.target.value = e.name;
                          });
                      }}
                    />
                  </td>
                  <td>{roomName(db, e.room)}</td>
                  <td>{e.number}</td>
                  <td>{editTrash("student", "student_enrollments", e)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!students.length && <Blank />}
      </section>
    );
  if (page === "rooms") {
    const list = active(db.classrooms).filter(
      (r) => r.term === term && matches(r.name, r.level),
    );
    return (
      <>
        <div className="page-tools">
          {filter}
          {addButton("classroom", "สร้างห้องเรียน")}
        </div>
        <div className="cards">
          {list.map((r) => {
            const rows = gradeRows(db, term).filter((g) => g.e.room === r.id);
            return (
              <section className="panel object-card" key={r.id}>
                <span className="tile blue">
                  <School />
                </span>
                <h3>
                  ห้อง {r.name}{" "}
                  {r.archived && <span className="badge">จัดเก็บแล้ว</span>}
                </h3>
                <p>
                  ครูผู้รับผิดชอบ ·{" "}
                  {db.classroom_teachers
                    .filter((t) => t.room === r.id)
                    .map(
                      (t) =>
                        db.profiles.find((p) => p.id === t.teacher)?.name ||
                        "ครูผู้สอน",
                    )
                    .join(", ")}
                </p>
                <p>
                  นักเรียน{" "}
                  {
                    active(db.student_enrollments).filter(
                      (e) => e.room === r.id,
                    ).length
                  }{" "}
                  คน · ส่งงาน {rows.filter((r) => r.sub).length}/{rows.length}{" "}
                  รายการ
                </p>
                {editTrash("classroom", "classrooms", r)}
              </section>
            );
          })}
        </div>
        {!list.length && <Blank />}
      </>
    );
  }
  if (page === "groups") {
    const list = groups.filter(
      (g) =>
        roomOk(g.room) &&
        matches(
          g.name,
          db.research_projects.find((p) => p.group === g.id)?.title,
        ),
    );
    return (
      <>
        <div className="page-tools">
          {filter}
          {!student && addButton("group", "สร้างกลุ่ม")}
        </div>
        <div className="cards">
          {list.map((g) => {
            const ms = db.milestones.filter((m) => m.group === g.id);
            return (
              <section className="panel object-card" key={g.id}>
                <span className="badge">{roomName(db, g.room)}</span>
                <h3>{g.name}</h3>
                <b>
                  {db.research_projects.find((p) => p.group === g.id)?.title}
                </b>
                <p>ที่ปรึกษา · {g.advisor}</p>
                <p>
                  {db.group_members
                    .filter((m) => m.group === g.id)
                    .map(
                      (m) =>
                        m.name +
                        (m.enrollment === g.leader ? " (หัวหน้า)" : ""),
                    )
                    .join(", ")}
                </p>
                <small>
                  ความคืบหน้า {ms.filter((m) => m.done).length}/{ms.length} ขั้น
                </small>
                <progress
                  value={ms.filter((m) => m.done).length}
                  max={ms.length || 1}
                />
                {ms.map((m) => (
                  <label key={m.id} className="check">
                    <input
                      type="checkbox"
                      checked={m.done}
                      disabled={student || w.busy}
                      onChange={(e) =>
                        w
                          .run({
                            op: "milestone",
                            id: m.id,
                            data: { done: e.target.checked },
                          })
                          .catch(() => {})
                      }
                    />
                    {m.name}
                  </label>
                ))}
                {!student && editTrash("group", "research_groups", g)}
              </section>
            );
          })}
        </div>
        {!list.length && <Blank />}
      </>
    );
  }
  const isTask = page === "assignments",
    kind = isTask ? "assignment" : "announcement",
    list = (isTask ? tasks : posts).filter(
      (x) =>
        matches(x.title, x.detail) &&
        (isTask ? targets(db, x.id).some(roomOk) : roomOk(x.room)),
    );
  return (
    <section className="panel">
      <div className="toolbar">
        <h3>{isTask ? "รายการงาน" : "ประกาศทั้งหมด"}</h3>
        {!student && addButton(kind, isTask ? "สร้างงาน" : "สร้างประกาศ")}
      </div>
      {filter}
      {list.map((x) => (
        <div className="record" key={x.id}>
          <span className={"tile " + (isTask ? "violet" : "blue")}>
            {isTask ? <FileText size={21} /> : <Pin size={20} />}
          </span>
          <button
            className="textbutton grow"
            onClick={() => edit(isTask ? "detailTask" : "detailPost", x)}
          >
            <strong>
              {x.title} {x.draft && <span className="badge">ฉบับร่าง</span>}
              {x.pinned && <span className="badge">ปักหมุด</span>}
            </strong>
            <small>
              {isTask
                ? targets(db, x.id)
                    .map((k) => roomName(db, k))
                    .join(", ")
                : roomName(db, x.room)}{" "}
              · {isTask ? "ครบกำหนด " : "เผยแพร่ "}
              {dateText(isTask ? x.due : x.publish, true)}
            </small>
          </button>
          {!student && (
            <>
              {isTask && (
                <button
                  className="icon-btn"
                  aria-label="คัดลอกงาน"
                  onClick={() =>
                    w.open({
                      kind: "assignment",
                      item: {
                        ...x,
                        id: "",
                        rooms: targets(db, x.id),
                        title: x.title + " (สำเนา)",
                        draft: true,
                      },
                    })
                  }
                >
                  <Copy size={16} />
                </button>
              )}
              {editTrash(kind, isTask ? "assignments" : "announcements", x)}
            </>
          )}
        </div>
      ))}
      {!list.length && <Blank />}
    </section>
  );
}
