"use client";
import { useState, type ReactNode } from "react";
import { CalendarDays, Check, ExternalLink, Send } from "lucide-react";
import { useWork, termData, type Popup } from "@/lib/workspace";
import {
  academicYear,
  bangkokDate,
  dateText,
  httpUrl,
  members,
  myEnrollments,
  roles,
  status,
  submissionFor,
  targets,
  type Table,
} from "@/lib/model";
import { Dialog } from "./ui/dialog";
import { Button } from "./ui/button";
import { ImportWizard } from "./ImportWizard";
import { Reports } from "./Reports";
const names: Record<string, string> = {
  bulkGrade: "ให้คะแนนหลายรายการ",
  year: "ปีการศึกษา",
  semester: "เพิ่มภาคเรียน",
  classroom: "ห้องเรียน",
  student: "นักเรียน",
  assignment: "งานที่มอบหมาย",
  announcement: "ประกาศ",
  group: "กลุ่มโครงงาน",
  import: "นำเข้านักเรียนจาก Excel",
  report: "ส่งออกรายงาน",
  settings: "ตั้งค่าโรงเรียน",
  trash: "ยืนยันย้ายไปถังขยะ",
  restore: "กู้คืนรายการ",
  purge: "ยืนยันลบถาวร",
  bulkMove: "ย้ายห้องเรียน",
  deleteYear: "ลบปีการศึกษา",
  history: "ประวัติการให้คะแนน",
  role: "กำหนดสิทธิ์",
  invite: "เชิญผู้ใช้งาน",
  linkAccount: "เชื่อมบัญชีเข้ากับรหัสนักเรียน",
  restoreBackup: "กู้คืนข้อมูลจากไฟล์สำรอง",
};
type Option = { id: string; name: string };
export default function Popups({ popup }: { popup: Popup }) {
  const w = useWork(),
    { db, term, actor } = w,
    { rooms, enroll } = termData(db, term),
    p = popup.kind,
    x = popup.item,
    id = x?.id,
    student = actor.role === "student";
  const [chosen, setChosen] = useState(x?.room || rooms[0]?.id || ""),
    [err, setErr] = useState(""),
    [sending, setSending] = useState(false);
  const title =
    p === "detailTask" || p === "detailPost"
      ? x!.title
      : [
            "year",
            "classroom",
            "student",
            "assignment",
            "announcement",
            "group",
          ].includes(p)
        ? (id ? "แก้ไข" : "เพิ่ม") + names[p]
        : names[p] || "รายละเอียด";
  const input = (
    label: string,
    k: string,
    value?: unknown,
    type = "text",
    required = false,
    props: Record<string, unknown> = {},
  ) => (
    <label>
      {label}
      <input
        name={k}
        type={type}
        required={required}
        defaultValue={String(value ?? "")}
        {...props}
      />
    </label>
  );
  const area = (label: string, k: string, value?: string, required = false) => (
    <label>
      {label}
      <textarea
        name={k}
        rows={3}
        defaultValue={value || ""}
        required={required}
      />
    </label>
  );
  const sel = (label: string, k: string, opts: Option[], v?: string) => (
    <label>
      {label}
      <select name={k} defaultValue={v || opts[0]?.id} required>
        {opts.map((o) => (
          <option key={o.id} value={o.id}>
            {o.name}
          </option>
        ))}
      </select>
    </label>
  );
  const check = (label: string, k: string, on = false) => (
    <label className="check">
      <input type="checkbox" name={k} defaultChecked={on} />
      {label}
    </label>
  );
  const opt = (arr: string[]) => arr.map((id) => ({ id, name: id }));
  const rOpts = rooms.map((r) => ({ id: r.id, name: r.name }));
  const roomField = (
    <label>
      ห้องเรียน
      <select
        name="room"
        value={chosen}
        onChange={(e) => setChosen(e.target.value)}
        required
      >
        {rOpts.map((r) => (
          <option key={r.id} value={r.id}>
            {r.name}
          </option>
        ))}
      </select>
    </label>
  );
  const multi = (
    label: string,
    k: string,
    opts: Option[],
    values: string[],
  ) => (
    <fieldset>
      <legend>{label}</legend>
      <div className="checklist">
        {opts.map((o) => (
          <label className="check" key={o.id}>
            <input
              type="checkbox"
              name={k}
              value={o.id}
              defaultChecked={values.includes(o.id)}
            />
            {o.name}
          </label>
        ))}
        {!opts.length && <small>ยังไม่มีรายการให้เลือก</small>}
      </div>
    </fieldset>
  );
  let body: ReactNode = null;
  if (p === "year")
    body = (
      <>
        {input(
          "ปีการศึกษา (พ.ศ.)",
          "year",
          x?.year ??
            Math.max(
              academicYear(),
              ...db.academic_years.map((y) => y.year + 1),
            ),
          "number",
          true,
          { min: 2400, max: 3100 },
        )}
        {!id && (
          <>
            {input("ภาคเรียนแรก", "semester", "ภาคเรียนที่ 1", "text", true)}
            <label>
              คัดลอกห้องเรียนและงานจาก
              <select name="copy">
                <option value="">เริ่มปีการศึกษาใหม่แบบว่าง</option>
                {db.semesters.map((t) => (
                  <option key={t.id} value={t.id}>
                    {db.academic_years.find((y) => y.id === t.year)?.year} ·{" "}
                    {t.name}
                  </option>
                ))}
              </select>
            </label>
            <small>
              งานที่คัดลอกจะเป็นฉบับร่าง คะแนนและประวัติการส่งงานอยู่ในปีเดิม
            </small>
          </>
        )}
        {sel(
          "สถานะ",
          "state",
          [
            { id: "open", name: "เปิดใช้งาน" },
            { id: "closed", name: "ปิดปีการศึกษา" },
            { id: "archived", name: "จัดเก็บเป็นประวัติ" },
          ],
          x?.state,
        )}
        {check(
          "ใช้เป็นปีการศึกษาปัจจุบัน",
          "current",
          x?.current || !db.academic_years.length,
        )}
      </>
    );
  if (p === "bulkGrade")
    body = (
      <>
        <p>
          ใช้คะแนนเดียวกันกับงานที่ส่งแล้ว {x?.rows.length}{" "}
          รายการตามตัวกรองปัจจุบัน การยืนยันจะอัปเดตคะแนนเดิมและเก็บประวัติไว้
        </p>
        {input("คะแนน", "score", "", "number", true, {
          min: 0,
          max: x?.max,
          step: 0.01,
        })}
        {area("ความคิดเห็น", "comment")}
      </>
    );
  if (p === "semester")
    body = (
      <>
        {input(
          "ชื่อภาคเรียน",
          "name",
          "ภาคเรียนที่ " +
            (db.semesters.filter((t) => t.year === id).length + 1),
          "text",
          true,
        )}
      </>
    );
  if (p === "classroom")
    body = (
      <>
        {input("ชื่อห้องเรียน", "name", x?.name, "text", true)}
        {input("ระดับชั้น", "level", x?.level, "text", true)}
        {!student && (
          <label>
            เพิ่มครูผู้รับผิดชอบ
            <select name="teacher">
              <option value="">ใช้ครูผู้รับผิดชอบเดิมหรือผู้สร้าง</option>
              {db.profiles
                .filter((p) => p.role === "teacher")
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
            </select>
          </label>
        )}
        {id && check("จัดเก็บห้องเรียน", "archived", x?.archived)}
      </>
    );
  if (p === "student")
    body = (
      <>
        {input(
          "รหัสนักเรียน",
          "code",
          db.students.find((s) => s.id === x?.student)?.code,
          "text",
          true,
          { readOnly: !!id },
        )}
        <div className="formgrid">
          {input("คำนำหน้า", "prefix", x?.prefix)}
          {input("เลขที่", "number", x?.number, "number", true, { min: 1 })}
        </div>
        {input("ชื่อ-นามสกุล", "name", x?.name, "text", true)}
        {roomField}
        {input("อีเมล (ถ้ามี)", "email", x?.email, "email")}
      </>
    );
  if (p === "bulkMove")
    body = (
      <>
        <p>
          ย้ายนักเรียนที่เลือก {popup.ids?.length} คน
          ระบบจะกำหนดเลขที่ต่อจากคนสุดท้ายในห้องปลายทาง
        </p>
        {roomField}
      </>
    );
  if (p === "assignment")
    body = (
      <>
        {input("ชื่องาน", "title", x?.title, "text", true)}
        {area("คำชี้แจง", "detail", x?.detail)}
        <div className="formgrid">
          {input("คะแนนเต็ม", "max", x?.max ?? 20, "number", true, {
            min: 1,
            max: 10000,
          })}
          {input("วันครบกำหนด", "due", x?.due || bangkokDate(), "date", true)}
        </div>
        {sel(
          "ประเภทงาน",
          "type",
          [
            { id: "individual", name: "งานเดี่ยว" },
            { id: "group", name: "งานกลุ่ม" },
          ],
          x?.type,
        )}
        {multi(
          "ห้องเรียนเป้าหมาย",
          "rooms",
          rOpts,
          id ? targets(db, id) : x?.rooms || rooms.slice(0, 1).map((r) => r.id),
        )}
        {input("ลิงก์ตัวอย่าง", "url", x?.url, "url")}
        {area("เกณฑ์การให้คะแนน (Rubric)", "rubric", x?.rubric)}
        {check("อนุญาตให้ส่งล่าช้า", "late", x?.late ?? true)}
        {check("อนุญาตให้ส่งแก้ไข", "revise", x?.revise ?? true)}
        {check("บันทึกเป็นฉบับร่าง", "draft", x?.draft)}
      </>
    );
  if (p === "announcement")
    body = (
      <>
        {input("หัวข้อประกาศ", "title", x?.title, "text", true)}
        {area("รายละเอียด", "detail", x?.detail, true)}
        {id
          ? roomField
          : multi(
              "ห้องเรียนเป้าหมาย",
              "rooms",
              rOpts,
              rooms.map((r) => r.id),
            )}
        {input("ลิงก์ประกอบ", "url", x?.url, "url")}
        <div className="formgrid">
          {input(
            "วันที่เผยแพร่",
            "publish",
            x?.publish || bangkokDate(),
            "date",
            true,
          )}
          {sel(
            "ความสำคัญ",
            "priority",
            opt(["ทั่วไป", "สำคัญ", "เร่งด่วน"]),
            x?.priority,
          )}
        </div>
        {check("ปักหมุดประกาศ", "pinned", x?.pinned)}
      </>
    );
  if (p === "group") {
    const candidates = enroll
      .filter((e) => e.room === chosen)
      .map((e) => ({ id: e.id, name: e.name }));
    body = (
      <>
        {input("ชื่อกลุ่ม", "name", x?.name, "text", true)}
        {input(
          "ชื่อโครงงาน",
          "title",
          db.research_projects.find((v) => v.group === id)?.title,
          "text",
          true,
        )}
        {roomField}
        {multi("สมาชิกกลุ่ม", "members", candidates, id ? members(db, id) : [])}
        <label>
          หัวหน้ากลุ่ม
          <select name="leader" defaultValue={x?.leader || ""}>
            <option value="">ยังไม่กำหนด</option>
            {candidates.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name}
              </option>
            ))}
          </select>
        </label>
        {input("ครูที่ปรึกษา", "advisor", x?.advisor || actor.name)}
        {area(
          "ขั้นความคืบหน้า (หนึ่งขั้นต่อบรรทัด)",
          "milestones",
          id
            ? db.milestones
                .filter((m) => m.group === id)
                .map((m) => m.name)
                .join("\n")
            : [
                "หัวข้อวิจัย",
                "โครงร่าง",
                "บทที่ 1",
                "บทที่ 2",
                "บทที่ 3",
                "บทที่ 4",
                "บทที่ 5",
                "รายงานฉบับสมบูรณ์",
                "การนำเสนอ",
              ].join("\n"),
        )}
      </>
    );
  }
  if (p === "settings")
    body = (
      <>
        {input("ชื่อเว็บไซต์", "name", x?.name, "text", true)}
        {input("ชื่อโรงเรียน", "school", x?.school, "text", true)}
        {input("ชื่อรายวิชา", "subject", x?.subject, "text", true)}
        {input("รหัสวิชา", "courseCode", x?.courseCode)}
        {input("ลิงก์โลโก้โรงเรียน", "logo", x?.logo, "url")}
        {input("สีประจำโรงเรียน", "color", x?.color || "#2856cc", "color")}
        {input(
          "ระยะเวลากู้คืน (วัน)",
          "retention",
          x?.retention || 30,
          "number",
          true,
          { min: 1, max: 3650 },
        )}
        {sel(
          "รูปแบบคะแนน",
          "scoreStyle",
          opt(["คะแนนดิบ", "ร้อยละ"]),
          x?.scoreStyle,
        )}
        {sel(
          "รูปแบบการเข้าสู่ระบบ",
          "login",
          opt(["ลิงก์ทางอีเมล", "อีเมลและรหัสผ่าน"]),
          x?.login,
        )}
      </>
    );
  if (p === "role")
    body = sel(
      "สิทธิ์บัญชี " + x?.name,
      "role",
      Object.entries(roles).map(([id, name]) => ({ id, name })),
      x?.role,
    );
  if (p === "invite")
    body = (
      <>
        {input("ชื่อผู้ใช้งาน", "name", "", "text", true)}
        {input("อีเมลผู้รับคำเชิญ", "email", "", "email", true)}
        <p>
          บัญชีใหม่เริ่มต้นด้วยสิทธิ์นักเรียน
          ผู้ดูแลระบบเปลี่ยนสิทธิ์ให้ครูได้หลังสร้างบัญชี
        </p>
      </>
    );
  if (p === "linkAccount")
    body = (
      <>
        {sel(
          "บัญชีผู้ใช้งาน",
          "profile",
          db.profiles
            .filter(
              (p) =>
                p.role === "student" &&
                !db.students.some((s) => s.profile === p.id),
            )
            .map((p) => ({
              id: p.id,
              name: p.name + " · " + p.id.slice(0, 8),
            })),
        )}
        {sel(
          "รหัสนักเรียน",
          "student",
          db.students
            .filter((s) => !s.profile)
            .map((s) => ({
              id: s.id,
              name:
                s.code +
                " · " +
                (db.student_enrollments.find((e) => e.student === s.id)?.name ||
                  ""),
            })),
        )}
      </>
    );
  if (p === "restoreBackup")
    body = (
      <>
        <p>
          ข้อมูลรายวิชาและการลงทะเบียนจะถูกแทนที่ด้วยไฟล์สำรอง
          บัญชีและประวัติการใช้งานจะคงอยู่
        </p>
        <label>
          ไฟล์สำรอง JSON
          <input name="backupFile" type="file" accept=".json" required />
        </label>
        {input("พิมพ์ กู้คืน เพื่อยืนยัน", "confirm", "", "text", true)}
      </>
    );
  if (p === "trash") {
    const ids = popup.ids || [id!],
      subs = db.submissions.filter((s) =>
        popup.table === "student_enrollments"
          ? s.participants.some((i: string) => ids.includes(i))
          : popup.table === "assignments"
            ? ids.includes(s.assignment)
            : popup.table === "classrooms"
              ? ids.includes(s.room)
              : ids.includes(s.group),
      );
    body = (
      <div className="notice">
        <p>
          ย้าย {x?.name || x?.title || ids.length + " รายการ"} ไปถังขยะหรือไม่?
        </p>
        <p>
          ประวัติที่เกี่ยวข้อง · ส่งงาน {subs.length} รายการ คะแนน{" "}
          {
            db.grades.filter((g) => subs.some((s) => s.id === g.submission))
              .length
          }{" "}
          รายการ สมาชิกโครงงาน{" "}
          {
            db.group_members.filter(
              (m) => ids.includes(m.enrollment) || ids.includes(m.group),
            ).length
          }{" "}
          รายการ
        </p>
        <p>
          ประวัติเดิมยังเก็บไว้ กู้คืนได้ภายใน{" "}
          {db.school_settings[0]?.retention || 30} วัน
        </p>
      </div>
    );
  }
  if (p === "restore")
    body = <p>นำ “{x?.name || x?.title}” กลับมาใช้งานอีกครั้งหรือไม่?</p>;
  if (p === "purge")
    body = (
      <>
        <p>ระบบจะลบรายการนี้อย่างถาวรเมื่อไม่มีประวัติที่ต้องเก็บไว้</p>
        {input("พิมพ์ ลบถาวร เพื่อยืนยัน", "confirm", "", "text", true)}
      </>
    );
  if (p === "deleteYear")
    body = (
      <p>
        ลบปีการศึกษา {x?.year} และภาคเรียนที่ว่างทั้งหมดหรือไม่?
        ลบได้เฉพาะปีที่สร้างผิดและยังไม่มีข้อมูล
      </p>
    );
  if (p === "detailTask" || p === "detailPost") {
    const a = x!,
      isTask = p === "detailTask",
      e = myEnrollments(db, actor).find((e) =>
        targets(db, a.id).includes(e.room),
      ),
      sub = e && submissionFor(db, a.id, e.id);
    const closedReason =
      !isTask || !student
        ? ""
        : db.academic_years.find((y) => y.id === w.year)?.state !== "open"
          ? "ปีการศึกษานี้ปิดรับการแก้ไขแล้ว"
          : bangkokDate() > a.due && !a.late
            ? "พ้นกำหนดส่งงานแล้ว"
            : a.type === "group" &&
                e &&
                !db.group_members.some(
                  (m) =>
                    m.enrollment === e.id &&
                    db.research_groups.some(
                      (g) =>
                        g.id === m.group && g.room === e.room && !g.deleted_at,
                    ),
                )
              ? "ติดต่อครูเพื่อเข้ากลุ่มก่อนส่งงาน"
              : "";
    const canSubmit =
      !closedReason &&
      isTask &&
      student &&
      !!e &&
      (!sub || (status(db, a, e.id) === "ต้องแก้ไข" && a.revise));
    return (
      <Dialog title={title} onClose={w.close}>
        <div className="dialog-body flow">
          <div className="meta">
            <span className="badge">
              {isTask
                ? a.type === "group"
                  ? "งานกลุ่ม"
                  : "งานเดี่ยว"
                : a.priority}
            </span>
            <CalendarDays size={15} />
            {isTask ? "ครบกำหนด " : "เผยแพร่ "}
            {dateText(isTask ? a.due : a.publish, true)}
          </div>
          <p className="pre">{a.detail}</p>
          {a.url && httpUrl(a.url) && (
            <a className="link" href={a.url} target="_blank" rel="noreferrer">
              เปิดลิงก์ประกอบ <ExternalLink size={15} />
            </a>
          )}
          {isTask && (
            <>
              <b>คะแนนเต็ม {a.max} คะแนน</b>
              {a.rubric && <p className="pre">เกณฑ์การให้คะแนน · {a.rubric}</p>}
              {e && <p>สถานะ · {status(db, a, e.id)}</p>}
            </>
          )}
          {sub && (
            <>
              <h3>ประวัติการส่งงาน</h3>
              {db.submission_versions
                .filter((v) => v.submission === sub.id)
                .map((v) => (
                  <p key={v.id}>
                    ครั้งที่ {v.version} · {dateText(v.at, true)} ·{" "}
                    <a
                      className="link"
                      href={v.url}
                      target="_blank"
                      rel="noreferrer"
                    >
                      เปิดผลงาน
                    </a>
                    <small>{v.note}</small>
                  </p>
                ))}
              {db.feedback
                .filter((g) => g.submission === sub.id)
                .map((g) => (
                  <p key={g.id}>
                    ผลตรวจ · {g.revise ? "กรุณาแก้ไข" : g.score + " / " + a.max}{" "}
                    · {g.comment}
                  </p>
                ))}
            </>
          )}
          {closedReason && <p className="notice">{closedReason}</p>}
          {canSubmit && (
            <form
              className="flow"
              onSubmit={async (ev) => {
                ev.preventDefault();
                const d = Object.fromEntries(new FormData(ev.currentTarget));
                try {
                  await w.run({ op: "submit", id: a.id, data: d });
                  w.close();
                } catch {}
              }}
            >
              {input("ลิงก์ผลงาน", "url", "", "url", true)}
              {area("หมายเหตุ", "note")}
              <p className="notice">ตรวจสอบว่าครูมีสิทธิ์เปิดลิงก์ก่อนส่งงาน</p>
              <Button className="primary" disabled={w.busy}>
                <Send size={16} />
                ส่งงาน{a.type === "group" ? "ในนามกลุ่ม" : ""}
              </Button>
            </form>
          )}
          {!student && (
            <button
              className="btn"
              onClick={() =>
                w.open({
                  kind: isTask ? "assignment" : "announcement",
                  item: a,
                })
              }
            >
              แก้ไข{isTask ? "งาน" : "ประกาศ"}
            </button>
          )}
        </div>
      </Dialog>
    );
  }
  if (p === "history")
    return (
      <Dialog title={title} onClose={w.close}>
        <div className="dialog-body">
          {db.feedback
            .filter((f) => f.submission === id)
            .slice()
            .reverse()
            .map((f) => (
              <div className="record" key={f.id}>
                <div>
                  <b>{f.revise ? "ส่งกลับให้แก้ไข" : f.score + " คะแนน"}</b>
                  <small>
                    {f.comment} ·{" "}
                    {new Date(f.at).toLocaleString("th-TH", {
                      timeZone: "Asia/Bangkok",
                    })}
                  </small>
                </div>
              </div>
            ))}
          {!db.feedback.some((f) => f.submission === id) && (
            <p>ยังไม่มีประวัติการเปลี่ยนคะแนน</p>
          )}
        </div>
      </Dialog>
    );
  if (p === "import" || p === "report")
    return (
      <Dialog title={title} wide={p === "import"} onClose={w.close}>
        <div className="dialog-body">
          {p === "import" ? <ImportWizard /> : <Reports />}
        </div>
      </Dialog>
    );
  async function submit(ev: React.FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    setErr("");
    setSending(true);
    try {
      const f = new FormData(ev.currentTarget),
        d: Record<string, any> = Object.fromEntries(f);
      for (const k of [
        "current",
        "archived",
        "pinned",
        "draft",
        "late",
        "revise",
      ])
        d[k] = f.has(k);
      for (const k of ["rooms", "members"]) d[k] = f.getAll(k);
      if (p === "bulkGrade") d.rows = x?.rows;
      if (p === "semester") d.year = id;
      if (p === "classroom") d.term = term;
      if (popup.ids) d.ids = popup.ids;
      if (p === "restoreBackup") {
        const file = d.backupFile as File;
        if (file.size > 3500000) throw Error("ไฟล์สำรองใหญ่เกินขนาดที่รองรับ");
        d.backup = JSON.parse(await file.text());
        delete d.backupFile;
      }
      if (p === "invite") {
        const res = await fetch("/api/invite", {
          method: "POST",
          headers: {
            Authorization: "Bearer " + (await w.token()),
            "Content-Type": "application/json",
          },
          body: JSON.stringify(d),
        });
        if (!res.ok) throw Error((await res.json()).error);
        await w.refresh();
        w.notify("ส่งคำเชิญแล้ว");
      } else {
        const result = await w.run({
          op: p,
          table: popup.table as Table,
          id: id || undefined,
          data: d,
        });
        if (p === "year" && !id && result) w.setYear(result);
      }
      w.close();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setSending(false);
    }
  }
  return (
    <Dialog title={title} onClose={w.close}>
      <form className="dialog-body flow" onSubmit={submit}>
        {body}
        {err && (
          <p className="alert" role="alert">
            {err}
          </p>
        )}
        <div className="formfoot">
          <Button type="button" onClick={w.close}>
            ยกเลิก
          </Button>
          <Button
            type="submit"
            className={
              ["purge", "trash", "deleteYear"].includes(p)
                ? "danger"
                : "primary"
            }
            disabled={sending || w.busy}
          >
            <Check size={16} />
            {sending
              ? "กำลังบันทึก…"
              : [
                    "purge",
                    "trash",
                    "deleteYear",
                    "restore",
                    "restoreBackup",
                  ].includes(p)
                ? "ยืนยัน"
                : p === "invite"
                  ? "ส่งคำเชิญ"
                  : "บันทึก"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
