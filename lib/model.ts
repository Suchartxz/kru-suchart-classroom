export type Role = "admin" | "teacher" | "student";
export type Item = { id: string; [key: string]: any };
export const tables = [
  "profiles",
  "teachers",
  "students",
  "academic_years",
  "semesters",
  "classrooms",
  "classroom_teachers",
  "student_enrollments",
  "announcements",
  "assignments",
  "assignment_classrooms",
  "submissions",
  "submission_versions",
  "research_groups",
  "group_members",
  "research_projects",
  "milestones",
  "grades",
  "feedback",
  "import_batches",
  "import_errors",
  "notifications",
  "audit_logs",
  "school_settings",
] as const;
export type Table = (typeof tables)[number];
export type DB = Record<Table, Item[]>;
export type Actor = { id: string; name: string; role: Role };
export type Command = {
  op: string;
  table?: Table;
  id?: string;
  data?: Record<string, any>;
};
export const empty = (): DB =>
  Object.fromEntries(tables.map((k) => [k, []])) as unknown as DB;
export function uid() {
  return crypto.randomUUID();
}
export function bangkokDate(d = new Date()) {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Bangkok" }).format(
    d,
  );
}
export function academicYear(d = new Date()) {
  const [y, m] = bangkokDate(d).split("-").map(Number);
  return y + 543 - (m < 5 ? 1 : 0);
}
export const dateText = (d: string, full = false) =>
  new Intl.DateTimeFormat("th-TH", {
    timeZone: "Asia/Bangkok",
    day: "numeric",
    month: full ? "long" : "short",
    ...(full ? { year: "numeric" as const } : {}),
  }).format(new Date(d));
export const active = (a: Item[]) => a.filter((x) => !x.deleted_at);
export const roles: Record<Role, string> = {
  admin: "ผู้ดูแลระบบ",
  teacher: "คุณครู",
  student: "นักเรียน",
};
export function httpUrl(v: unknown) {
  try {
    return ["http:", "https:"].includes(new URL(String(v)).protocol);
  } catch {
    return false;
  }
}
export function roomIds(db: DB, user: Actor) {
  return new Set(
    user.role === "admin"
      ? db.classrooms.map((x) => x.id)
      : user.role === "teacher"
        ? db.classroom_teachers
            .filter((x) => x.teacher === user.id)
            .map((x) => x.room)
        : active(db.student_enrollments)
            .filter((x) =>
              db.students.some(
                (s) => s.id === x.student && s.profile === user.id,
              ),
            )
            .map((x) => x.room),
  );
}
export function myEnrollments(db: DB, user: Actor) {
  return active(db.student_enrollments).filter((e) =>
    db.students.some((s) => s.id === e.student && s.profile === user.id),
  );
}
export function members(db: DB, g: string) {
  return db.group_members
    .filter((m) => m.group === g)
    .map((m) => m.enrollment as string);
}
export function targets(db: DB, task: string) {
  return db.assignment_classrooms
    .filter((c) => c.assignment === task)
    .map((c) => c.room as string);
}
export function submissionFor(db: DB, task: string, e: string) {
  return db.submissions.find(
    (s) =>
      s.assignment === task &&
      (s.enrollment === e || s.participants?.includes(e)),
  );
}
export function latestGrade(db: DB, s: string, e: string) {
  return db.grades
    .filter((g) => g.submission === s && (g.enrollment === e || !g.enrollment))
    .sort(
      (a, b) =>
        b.version - a.version ||
        Number(!!b.enrollment) - Number(!!a.enrollment),
    )[0];
}
export function status(db: DB, t: Item, e: string) {
  const s = submissionFor(db, t.id, e);
  if (!s) return "ยังไม่ส่ง";
  const g = latestGrade(db, s.id, e);
  if (g?.version === s.version) return g?.revise ? "ต้องแก้ไข" : "ตรวจแล้ว";
  return s.version > 1 ? "ส่งแก้ไขแล้ว" : s.late ? "ส่งล่าช้า" : "รอตรวจ";
}
export function scope(db: DB, actor: Actor): DB {
  if (actor.role === "admin") return db;
  const out = empty(),
    rooms = roomIds(db, actor),
    student = actor.role === "student",
    mine = new Set(myEnrollments(db, actor).map((e) => e.id));
  const ownGroup = new Set(
    db.group_members.filter((m) => mine.has(m.enrollment)).map((m) => m.group),
  );
  out.profiles = db.profiles
    .filter((p) => p.id === actor.id || (!student && p.role === "teacher"))
    .map((p) => ({ id: p.id, name: p.name, role: p.role }));
  out.teachers = student ? [] : db.teachers.map((t) => ({ id: t.id }));
  out.school_settings = db.school_settings;
  out.academic_years = db.academic_years;
  out.semesters = db.semesters;
  out.classrooms = db.classrooms.filter(
    (r) => rooms.has(r.id) && (!student || !r.deleted_at),
  );
  out.classroom_teachers = db.classroom_teachers.filter((r) =>
    rooms.has(r.room),
  );
  out.student_enrollments = db.student_enrollments.filter((e) =>
    student ? mine.has(e.id) : rooms.has(e.room),
  );
  const ids = new Set(out.student_enrollments.map((e) => e.student));
  out.students = db.students
    .filter((s) => ids.has(s.id))
    .map((s) => (student ? { id: s.id, code: s.code, profile: s.profile } : s));
  out.research_groups = db.research_groups.filter(
    (g) =>
      rooms.has(g.room) && (!student || (ownGroup.has(g.id) && !g.deleted_at)),
  );
  const groups = new Set(out.research_groups.map((g) => g.id));
  out.group_members = db.group_members.filter((m) => groups.has(m.group));
  out.research_projects = db.research_projects.filter((p) =>
    groups.has(p.group),
  );
  out.milestones = db.milestones.filter((m) => groups.has(m.group));
  out.announcements = db.announcements.filter(
    (a) =>
      rooms.has(a.room) &&
      (!student || (!a.deleted_at && a.publish <= bangkokDate())),
  );
  out.assignment_classrooms = db.assignment_classrooms.filter((c) =>
    rooms.has(c.room),
  );
  const tasks = new Set(out.assignment_classrooms.map((c) => c.assignment));
  out.assignments = db.assignments.filter(
    (a) => tasks.has(a.id) && (!student || (!a.draft && !a.deleted_at)),
  );
  out.submissions = db.submissions.filter(
    (s) =>
      tasks.has(s.assignment) &&
      (student
        ? s.participants.some((x: string) => mine.has(x))
        : rooms.has(s.room)),
  );
  const subs = new Set(out.submissions.map((s) => s.id));
  out.submission_versions = db.submission_versions.filter((v) =>
    subs.has(v.submission),
  );
  out.grades = db.grades.filter(
    (g) =>
      subs.has(g.submission) &&
      (!student || !g.enrollment || mine.has(g.enrollment)),
  );
  out.feedback = db.feedback.filter(
    (g) =>
      subs.has(g.submission) &&
      (!student || !g.enrollment || mine.has(g.enrollment)),
  );
  out.import_batches = db.import_batches.filter((x) => x.actor === actor.id);
  out.import_errors = db.import_errors.filter((x) =>
    out.import_batches.some((b) => b.id === x.batch),
  );
  out.notifications = db.notifications.filter((x) => x.profile === actor.id);
  return out;
}
