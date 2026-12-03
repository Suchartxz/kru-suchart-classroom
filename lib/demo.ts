import {
  academicYear,
  empty,
  uid,
  bangkokDate,
  type Actor,
  type DB,
} from "./model";
export const demoTeacher: Actor = {
  id: "00000000-0000-4000-a000-000000000001",
  name: "ครูสุชาติ",
  role: "teacher",
};
export const demoAdmin: Actor = {
  id: "00000000-0000-4000-a000-000000000002",
  name: "ผู้ดูแลห้องเรียนสาธิต",
  role: "admin",
};
export const demoStudent: Actor = {
  id: "00000000-0000-4000-a000-000000000003",
  name: "นักเรียนตัวอย่าง 8",
  role: "student",
};
import { applyCommand } from "./domain";
import { targets } from "./model";
export function studentPreviewDatabase() {
  const db = demoDatabase(),
    e = db.student_enrollments.find((entry) =>
      db.students.some(
        (s) => s.id === entry.student && s.profile === demoStudent.id,
      ),
    )!;
  const task = db.assignments
    .filter((a) => targets(db, a.id).includes(e.room))
    .at(-1)!;
  applyCommand(db, demoStudent, {
    op: "submit",
    id: task.id,
    data: {
      url: "https://example.org/",
      note: "เอกสารตัวอย่างสำหรับเปิดดูผลตรวจ",
    },
  });
  const sub = db.submissions.find(
    (s) => s.assignment === task.id && s.enrollment === e.id,
  )!;
  applyCommand(db, demoTeacher, {
    op: "grade",
    id: sub.id,
    data: {
      version: 1,
      enrollment: e.id,
      score: 17,
      comment: "ตั้งคำถามวิจัยชัดเจน ลองเพิ่มตัวอย่างประกอบในบทถัดไป",
    },
  });
  return db;
}
export const demoActors = [demoTeacher, demoStudent, demoAdmin];
export function demoDatabase(): DB {
  const db = empty(),
    year = uid(),
    term = uid(),
    n = academicYear();
  const today = new Date();
  const offset = (days: number) => {
    const d = new Date(today);
    d.setDate(d.getDate() + days);
    return bangkokDate(d);
  };
  db.academic_years.push({ id: year, year: n, current: true, state: "open" });
  db.semesters.push({
    id: term,
    year,
    name:
      "ภาคเรียนที่ " +
      (Number(bangkokDate().slice(5, 7)) >= 5 &&
      Number(bangkokDate().slice(5, 7)) < 11
        ? 1
        : 2),
  });
  db.profiles.push({ ...demoTeacher });
  db.teachers.push({ id: demoTeacher.id });
  db.school_settings.push({
    id: uid(),
    name: "IS Classroom",
    subject: "Independent Study",
    school: "ห้องเรียนอิสระศึกษา",
    retention: 30,
  });
  for (let i = 0; i < 4; i++) {
    const id = uid();
    db.classrooms.push({ id, term, name: "ม.5/" + (i + 1), level: "ม.5" });
    db.classroom_teachers.push({
      id: uid(),
      room: id,
      teacher: demoTeacher.id,
    });
    for (let j = 1; j <= 8; j++) {
      const student = uid();
      db.students.push({
        id: student,
        code: String(i * 8 + j).padStart(5, "0"),
      });
      db.student_enrollments.push({
        id: uid(),
        student,
        room: id,
        term,
        number: String(j),
        name: "นักเรียนตัวอย่าง " + (i * 8 + j),
      });
    }
  }
  const titles = [
    "โครงร่างงานวิจัย IS",
    "แบบบันทึกการค้นคว้า",
    "นำเสนอหัวข้อโครงงาน",
    "กำหนดคำถามการวิจัย",
    "บทที่ 1 บทนำ",
    "ทบทวนวรรณกรรม",
  ];
  titles.forEach((title, i) => {
    const id = uid(),
      room = db.classrooms[i % 4].id;
    db.assignments.push({
      id,
      term,
      title,
      detail: "จัดทำเอกสารและส่งลิงก์ผลงานในชั้นเรียน",
      due: offset(i < 3 ? i + 2 : i - 14),
      max: 20,
      type: "individual",
      late: true,
      revise: true,
      draft: false,
    });
    db.assignment_classrooms.push({ id: uid(), assignment: id, room });
    db.student_enrollments
      .filter((e) => e.room === room)
      .slice(0, i < 3 ? 5 : 7)
      .forEach((e, j) => {
        const s = uid(),
          at = offset(-((i + j) % 7)) + "T03:00:00Z";
        db.submissions.push({
          id: s,
          assignment: id,
          enrollment: e.id,
          room,
          participants: [e.id],
          at,
          version: 1,
          late: false,
        });
        db.submission_versions.push({
          id: uid(),
          submission: s,
          version: 1,
          at,
          url: "https://example.org",
          note: "งานตัวอย่าง",
        });
        if (j % 3 !== 0)
          db.grades.push({
            id: uid(),
            submission: s,
            enrollment: e.id,
            score: 15 + (j % 5),
            comment: "นำเสนอประเด็นได้ชัดเจน",
            version: 1,
            at,
          });
      });
  });
  [
    "แนวทางการจัดทำโครงงาน IS ประจำภาคเรียน",
    "เตรียมตัวนำเสนอหัวข้อวิจัย",
    "กำหนดการส่งโครงร่างงานวิจัย",
  ].forEach((title, i) =>
    db.announcements.push({
      id: uid(),
      room: db.classrooms[i].id,
      term,
      title,
      detail: "ตรวจสอบรายละเอียดและกำหนดส่งในหน้างานที่ได้รับมอบหมาย",
      publish: offset(-i),
      priority: i === 0 ? "สำคัญ" : "ทั่วไป",
      pinned: i === 0,
    }),
  );
  db.profiles.push({ ...demoAdmin }, { ...demoStudent });
  db.students[7].profile = demoStudent.id;
  return db;
}
