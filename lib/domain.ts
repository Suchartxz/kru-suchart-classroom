import {
  type DB,
  type Actor,
  type Command,
  type Item,
  type Table,
  tables,
  active,
  bangkokDate,
  uid,
  roomIds,
  myEnrollments,
  targets,
  members,
  httpUrl,
  latestGrade,
} from "./model";
export function check(v: unknown, msg: string): asserts v {
  if (!v) throw new Error(msg);
}
const clean = (v: unknown, n = 300) =>
  String(v ?? "")
    .trim()
    .slice(0, n);
function required(v: unknown, label: string, n = 300) {
  const s = clean(v, n);
  check(s, "กรุณาระบุ" + label);
  return s;
}
function num(v: unknown, min: number, max: number) {
  const n = Number(v);
  check(
    v !== "" && Number.isFinite(n) && n >= min && n <= max,
    "ตัวเลขอยู่นอกช่วงที่กำหนด",
  );
  return n;
}
function date(v: unknown) {
  const s = String(v);
  check(
    /^\d{4}-\d{2}-\d{2}$/.test(s) &&
      !isNaN(Date.parse(s)) &&
      new Date(s).toISOString().startsWith(s),
    "วันที่ไม่ถูกต้อง",
  );
  return s;
}
function link(v: unknown) {
  const s = clean(v, 2000);
  check(!s || httpUrl(s), "ลิงก์ต้องขึ้นต้นด้วย http หรือ https");
  return s;
}
const find = (db: DB, t: Table, id: unknown) => {
  const r = db[t].find((x) => x.id === id);
  check(r, "ไม่พบรายการ");
  return r;
};
const unique = (a: unknown[]) => [...new Set(a)];
export function applyCommand(db: DB, user: Actor, c: Command) {
  const d = c.data || {},
    now = new Date().toISOString(),
    staff = user.role !== "student",
    admin = user.role === "admin",
    allowed = roomIds(db, user);
  const staffOnly = () => check(staff, "ต้องใช้สิทธิ์คุณครู");
  const term = (id: unknown) => {
    const t = find(db, "semesters", id),
      y = find(db, "academic_years", t.year);
    check(y.state === "open", "ปีการศึกษานี้ปิดการแก้ไขแล้ว");
    return t;
  };
  const room = (id: unknown, archived = false) => {
    const r = find(db, "classrooms", id);
    check(allowed.has(r.id), "ไม่มีสิทธิ์ในห้องเรียนนี้");
    check(
      archived || (!r.deleted_at && !r.archived),
      "ห้องเรียนถูกจัดเก็บแล้ว",
    );
    term(r.term);
    return r;
  };
  const addRoom = (name: string, level: string, termId: string) => {
    term(termId);
    check(
      !active(db.classrooms).some((r) => r.term === termId && r.name === name),
      "มีชื่อห้องนี้แล้ว",
    );
    const id = uid();
    db.classrooms.push({ id, term: termId, name, level });
    db.classroom_teachers.push({ id: uid(), teacher: user.id, room: id });
    allowed.add(id);
    return id;
  };
  function enroll(
    row: Record<string, any>,
    target: Item,
    mode: string,
    existing?: Item,
  ) {
    const code = required(row.code, "รหัสนักเรียน", 50),
      name = required(row.name, "ชื่อและนามสกุล"),
      number = required(row.number, "เลขที่", 10);
    check(
      /^\d+$/.test(number) && Number(number) > 0,
      "เลขที่ต้องเป็นจำนวนเต็มบวก",
    );
    const normalized = String(Number(number));
    const email = clean(row.email, 254);
    check(
      !email || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),
      "อีเมลไม่ถูกต้อง",
    );
    let identity = db.students.find((s) => s.code === code);
    const old =
      existing ||
      db.student_enrollments.find(
        (e) => e.term === target.term && e.student === identity?.id,
      );
    if (old) {
      check(allowed.has(old.room), "รหัสนี้ลงทะเบียนแล้วในห้องอื่น");
      check(!old.deleted_at, "กรุณากู้คืนรายการจากถังขยะ");
      if (mode === "skip" || mode === "new") return "skipped";
      check(mode === "update", "รหัสนักเรียนซ้ำ");
    }
    check(
      !active(db.student_enrollments).some(
        (e) =>
          e.id !== old?.id && e.room === target.id && e.number === normalized,
      ),
      "เลขที่ซ้ำในห้องเรียน",
    );
    if (!identity) {
      identity = { id: uid(), code };
      db.students.push(identity);
    }
    if (old && old.room !== target.id) {
      db.group_members = db.group_members.filter(
        (m) => m.enrollment !== old.id,
      );
      db.research_groups
        .filter((g) => g.leader === old.id)
        .forEach((g) => (g.leader = ""));
    }
    const vals = {
      student: identity.id,
      term: target.term,
      room: target.id,
      name,
      number: normalized,
      email,
      prefix: clean(row.prefix, 30),
    };
    if (old) {
      Object.assign(old, vals);
      db.group_members
        .filter((m) => m.enrollment === old.id)
        .forEach((m) => (m.name = name));
      return "updated";
    }
    db.student_enrollments.push({ id: uid(), ...vals });
    return "added";
  }
  const add = (t: Table, v: Record<string, any>) => {
    const r = { id: uid(), ...v };
    db[t].push(r);
    return r.id;
  };
  const set = (t: Table, v: Record<string, any>) => {
    if (c.id) {
      Object.assign(find(db, t, c.id), v);
      return c.id;
    }
    return add(t, v);
  };
  let result: any = null;
  switch (c.op) {
    case "year": {
      staffOnly();
      const y = num(d.year, 2400, 3100);
      check(
        Number.isInteger(y) &&
          !db.academic_years.some((x) => x.id !== c.id && x.year === y),
        "ปีการศึกษาซ้ำหรือไม่ถูกต้อง",
      );
      const old = c.id ? find(db, "academic_years", c.id) : null;
      const state = ["open", "closed", "archived"].includes(d.state)
        ? d.state
        : "open";
      const current =
        state === "open" && (!!d.current || !db.academic_years.length);
      if (current) db.academic_years.forEach((x) => (x.current = false));
      const id = set("academic_years", { year: y, current, state });
      if (!old) {
        const t = add("semesters", {
          year: id,
          name: clean(d.semester) || "ภาคเรียนที่ 1",
        });
        if (d.copy) {
          find(db, "semesters", d.copy);
          const m = new Map<string, string>();
          active(db.classrooms)
            .filter((r) => r.term === d.copy && allowed.has(r.id))
            .forEach((r) => m.set(r.id, addRoom(r.name, r.level, t)));
          for (const a of [...active(db.assignments)].filter(
            (a) => a.term === d.copy,
          )) {
            const destinations = targets(db, a.id).filter((k) => m.has(k));
            if (destinations.length) {
              const key = uid();
              db.assignments.push({ ...a, id: key, term: t, draft: true });
              destinations.forEach((k) =>
                add("assignment_classrooms", {
                  room: m.get(k),
                  assignment: key,
                }),
              );
            }
          }
        }
      }
      result = id;
      break;
    }
    case "semester": {
      staffOnly();
      const y = find(db, "academic_years", d.year);
      check(y.state === "open", "ปีการศึกษาปิดแล้ว");
      const name = required(d.name, "ชื่อภาคเรียน");
      check(
        !db.semesters.some((s) => s.year === y.id && s.name === name),
        "ภาคเรียนซ้ำ",
      );
      result = add("semesters", { year: y.id, name });
      break;
    }
    case "deleteYear": {
      staffOnly();
      const y = find(db, "academic_years", c.id),
        terms = db.semesters.filter((s) => s.year === y.id).map((s) => s.id);
      check(
        !y.current &&
          !db.classrooms.some((r) => terms.includes(r.term)) &&
          !db.assignments.some((a) => terms.includes(a.term)) &&
          !db.import_batches.some((b) => terms.includes(b.term)),
        "ลบได้เฉพาะปีที่ไม่มีข้อมูลและไม่ได้เป็นปีปัจจุบัน",
      );
      db.semesters = db.semesters.filter((s) => s.year !== y.id);
      db.academic_years = db.academic_years.filter((s) => s.id !== y.id);
      break;
    }
    case "classroom": {
      staffOnly();
      const name = required(d.name, "ชื่อห้อง"),
        level = required(d.level, "ระดับชั้น");
      let id = c.id;
      if (id) {
        const r = room(id, true);
        check(
          !active(db.classrooms).some(
            (x) => x.term === r.term && x.id !== id && x.name === name,
          ),
          "ชื่อห้องเรียนซ้ำ",
        );
        Object.assign(r, { name, level, archived: !!d.archived });
      } else id = addRoom(name, level, term(d.term).id);
      if (d.teacher) {
        check(
          db.profiles.some((p) => p.id === d.teacher && p.role === "teacher"),
          "บัญชีครูไม่ถูกต้อง",
        );
        if (
          !db.classroom_teachers.some(
            (t) => t.room === id && t.teacher === d.teacher,
          )
        )
          add("classroom_teachers", { room: id, teacher: d.teacher });
      }
      result = id;
      break;
    }
    case "student": {
      staffOnly();
      const dest = room(d.room);
      const old = c.id ? find(db, "student_enrollments", c.id) : undefined;
      if (old) {
        room(old.room);
        check(
          old.term === dest.term &&
            find(db, "students", old.student).code === d.code,
          "แก้ได้เฉพาะข้อมูลการลงทะเบียนในภาคเรียนเดียวกัน",
        );
      }
      result = enroll(d, dest, old ? "update" : "error", old);
      break;
    }
    case "bulkMove": {
      staffOnly();
      const dest = room(d.room);
      check(Array.isArray(d.ids) && d.ids.length, "กรุณาเลือกนักเรียน");
      for (const id of unique(d.ids)) {
        const e = find(db, "student_enrollments", id);
        room(e.room);
        check(e.term === dest.term && !e.deleted_at, "ย้ายข้ามภาคเรียนไม่ได้");
        if (e.room === dest.id) continue;
        const numbers = active(db.student_enrollments)
          .filter((x) => x.room === dest.id)
          .map((x) => Number(x.number));
        enroll(
          {
            ...e,
            code: find(db, "students", e.student).code,
            number: 1 + Math.max(0, ...numbers),
          },
          dest,
          "update",
          e,
        );
      }
      break;
    }
    case "import": {
      staffOnly();
      const t = term(d.term);
      check(
        Array.isArray(d.rows) && d.rows.length > 0 && d.rows.length <= 2000,
        "รองรับครั้งละ 1–2,000 รายการ",
      );
      check(
        ["skip", "new", "update"].includes(d.mode),
        "วิธีจัดการข้อมูลซ้ำไม่ถูกต้อง",
      );
      const batch = uid(),
        report = {
          total: d.rows.length,
          added: 0,
          updated: 0,
          skipped: 0,
          errors: 0,
          batch,
        },
        seen = new Set<string>(),
        numbers = new Set<string>();
      d.rows.forEach((r: Record<string, any>, i: number) => {
        try {
          const code = required(r.code, "รหัสนักเรียน"),
            name = required(r.room, "ห้องเรียน"),
            level = required(r.level, "ระดับชั้น");
          required(r.name, "ชื่อและนามสกุล");
          check(!seen.has(code), "รหัสซ้ำในไฟล์");
          const key = name + "|" + Number(r.number);
          check(!numbers.has(key), "เลขที่ซ้ำในไฟล์");
          seen.add(code);
          numbers.add(key);
          let dest = active(db.classrooms).find(
            (x) => x.term === t.id && x.name === name,
          );
          if (!dest) {
            check(
              /^\d+$/.test(String(r.number).trim()) && Number(r.number) > 0,
              "เลขที่ไม่ถูกต้อง",
            );
            const student = db.students.find((s) => s.code === code),
              prior = db.student_enrollments.find(
                (e) => e.student === student?.id && e.term === t.id,
              );
            if (prior) {
              check(
                allowed.has(prior.room) && !prior.deleted_at,
                "รหัสนี้ลงทะเบียนแล้ว",
              );
              if (d.mode !== "update") {
                report.skipped++;
                return;
              }
            }
            check(
              !r.email || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(r.email),
              "อีเมลไม่ถูกต้อง",
            );
            dest = room(addRoom(name, level, t.id));
          }
          report[enroll(r, room(dest.id), d.mode)]++;
        } catch (err) {
          report.errors++;
          add("import_errors", {
            batch,
            row:
              Number.isSafeInteger(Number(r.sourceRow)) &&
              Number(r.sourceRow) > 0
                ? Number(r.sourceRow)
                : i + 2,
            message: (err as Error).message,
            code: clean(r.code),
          });
        }
      });
      db.import_batches.push({
        id: batch,
        term: t.id,
        actor: user.id,
        at: now,
        ...report,
      });
      result = report;
      break;
    }
    case "announcement": {
      staffOnly();
      if (c.id) room(find(db, "announcements", c.id).room);
      const ids = c.id ? [d.room] : unique(d.rooms || [d.room]);
      check(ids.length, "เลือกห้องเรียน");
      for (const id of ids) {
        const r = room(id);
        set("announcements", {
          room: r.id,
          term: r.term,
          title: required(d.title, "หัวข้อ"),
          detail: required(d.detail, "รายละเอียด", 10000),
          url: link(d.url),
          publish: date(d.publish),
          priority: clean(d.priority) || "ทั่วไป",
          pinned: !!d.pinned,
        });
      }
      break;
    }
    case "assignment": {
      staffOnly();
      if (c.id) {
        find(db, "assignments", c.id);
        targets(db, c.id).forEach((k) => room(k));
      }
      const ids = unique(d.rooms || []);
      check(ids.length, "เลือกห้องเรียน");
      const rs = ids.map((k) => room(k));
      check(
        rs.every((r) => r.term === rs[0].term),
        "ห้องต้องอยู่ภาคเรียนเดียวกัน",
      );
      const max = num(d.max, 1, 10000);
      if (c.id && db.submissions.some((s) => s.assignment === c.id)) {
        const prev = find(db, "assignments", c.id);
        check(
          prev.type === d.type &&
            targets(db, c.id).every((k) => ids.includes(k)) &&
            db.grades
              .filter((g) =>
                db.submissions.some(
                  (s) => s.id === g.submission && s.assignment === c.id,
                ),
              )
              .every((g) => g.score == null || g.score <= max),
          "งานมีการส่งแล้ว กรุณาตรวจสอบห้อง ประเภท และคะแนนเต็ม",
        );
      }
      const id = set("assignments", {
        term: rs[0].term,
        title: required(d.title, "ชื่องาน"),
        detail: clean(d.detail, 10000),
        max,
        due: date(d.due),
        type: d.type === "group" ? "group" : "individual",
        url: link(d.url),
        late: !!d.late,
        revise: !!d.revise,
        draft: !!d.draft,
        rubric: clean(d.rubric, 3000),
      });
      db.assignment_classrooms = db.assignment_classrooms.filter(
        (x) => x.assignment !== id,
      );
      rs.forEach((r) =>
        add("assignment_classrooms", { assignment: id, room: r.id }),
      );
      break;
    }
    case "group": {
      staffOnly();
      const r = room(d.room);
      if (c.id) {
        const old = find(db, "research_groups", c.id);
        check(old.room === r.id, "เปลี่ยนห้องของกลุ่มไม่ได้");
        room(old.room);
      }
      const ids = unique(d.members || []);
      for (const id of ids) {
        const e = find(db, "student_enrollments", id);
        check(
          e.room === r.id &&
            !e.deleted_at &&
            !db.group_members.some(
              (m) =>
                m.enrollment === id &&
                m.group !== c.id &&
                active(db.research_groups).some((g) => g.id === m.group),
            ),
          "สมาชิกต้องอยู่ห้องเดียวกันและยังไม่มีกลุ่ม",
        );
      }
      check(!d.leader || ids.includes(d.leader), "หัวหน้าต้องเป็นสมาชิก");
      const id = set("research_groups", {
        term: r.term,
        room: r.id,
        name: required(d.name, "ชื่อกลุ่ม"),
        leader: clean(d.leader),
        advisor: clean(d.advisor) || user.name,
      });
      db.group_members = db.group_members.filter((m) => m.group !== id);
      ids.forEach((e) =>
        add("group_members", {
          group: id,
          enrollment: e,
          name: find(db, "student_enrollments", e).name,
        }),
      );
      const project = db.research_projects.find((p) => p.group === id);
      const title = required(d.title, "ชื่อโครงงาน");
      if (project) project.title = title;
      else add("research_projects", { group: id, title });
      const ms = String(d.milestones ?? "")
        .split("\n")
        .map((x) => x.trim())
        .filter(Boolean);
      const before = db.milestones.filter((x) => x.group === id);
      db.milestones = db.milestones.filter((x) => x.group !== id);
      ms.forEach((name) => {
        const old = before.find((x) => x.name === name);
        db.milestones.push(old || { id: uid(), group: id, name, done: false });
      });
      break;
    }
    case "milestone": {
      staffOnly();
      const m = find(db, "milestones", c.id);
      room(find(db, "research_groups", m.group).room);
      m.done = !!d.done;
      break;
    }
    case "submit": {
      check(user.role === "student", "เฉพาะนักเรียน");
      const a = find(db, "assignments", c.id);
      check(!a.deleted_at && !a.draft, "งานนี้ไม่เปิดให้ส่ง");
      const e = myEnrollments(db, user).find((e) =>
        targets(db, a.id).includes(e.room),
      );
      check(e, "คุณไม่ได้รับมอบหมายงานนี้");
      room(e.room);
      const late = bangkokDate() > a.due;
      check(!late || a.late, "พ้นกำหนดส่งแล้ว");
      const url = link(required(d.url, "ลิงก์ผลงาน"));
      let participants = [e.id],
        group = null;
      if (a.type === "group") {
        const m = db.group_members.find(
          (m) =>
            m.enrollment === e.id &&
            active(db.research_groups).some(
              (g) => g.id === m.group && g.room === e.room,
            ),
        );
        check(m, "กรุณาให้ครูกำหนดกลุ่มก่อนส่ง");
        group = m.group;
        participants = members(db, group).filter((id) =>
          active(db.student_enrollments).some(
            (x) => x.id === id && x.room === e.room,
          ),
        );
      }
      let s = db.submissions.find(
        (x) =>
          x.assignment === a.id &&
          (group ? x.group === group : x.enrollment === e.id),
      );
      if (s) {
        const previous = latestGrade(db, s.id, e.id);
        check(
          a.revise && previous?.version === s.version && previous.revise,
          "ยังไม่ได้รับอนุญาตให้ส่งแก้ไข",
        );
        s.version++;
        Object.assign(s, { at: now, late });
      } else {
        s = {
          id: uid(),
          room: e.room,
          assignment: a.id,
          enrollment: e.id,
          participants,
          group,
          version: 1,
          at: now,
          late,
        };
        db.submissions.push(s);
      }
      add("submission_versions", {
        submission: s.id,
        version: s.version,
        actor: user.id,
        at: now,
        url,
        note: clean(d.note, 3000),
      });
      break;
    }
    case "bulkGrade": {
      staffOnly();
      check(
        Array.isArray(d.rows) && d.rows.length > 0 && d.rows.length <= 2000,
        "เลือกงานที่ต้องการให้คะแนน",
      );
      for (const row of d.rows)
        applyCommand(db, user, {
          op: "grade",
          id: row.submission,
          data: {
            version: row.version,
            enrollment: row.enrollment,
            score: d.score,
            comment: d.comment,
            revise: false,
          },
        });
      break;
    }
    case "grade": {
      staffOnly();
      const s = find(db, "submissions", c.id),
        a = find(db, "assignments", s.assignment);
      room(s.room);
      check(
        !a.deleted_at && Number(d.version) === s.version,
        "งานเปลี่ยนแปลงแล้ว กรุณาเปิดใหม่",
      );
      const enrollment = d.group ? null : d.enrollment;
      check(
        d.group ? a.type === "group" : s.participants.includes(enrollment),
        "ผู้รับคะแนนไม่ถูกต้อง",
      );
      const score = d.revise ? null : num(d.score, 0, a.max);
      check(!d.revise || a.revise, "งานนี้ไม่อนุญาตให้ส่งแก้ไข");
      const old = db.grades.find(
        (g) => g.submission === s.id && g.enrollment === enrollment,
      );
      const data = {
        submission: s.id,
        enrollment,
        score,
        comment: clean(d.comment, 3000),
        version: s.version,
        revise: !!d.revise,
        at: now,
        actor: user.id,
      };
      if (old) Object.assign(old, data);
      else add("grades", data);
      add("feedback", data);
      break;
    }
    case "trash":
    case "restore":
    case "purge": {
      staffOnly();
      const t = c.table;
      check(
        t &&
          [
            "student_enrollments",
            "assignments",
            "announcements",
            "research_groups",
            "classrooms",
          ].includes(t),
        "ไม่รองรับรายการนี้",
      );
      const ids = unique(d.ids || [c.id]);
      check(ids.length, "กรุณาเลือกรายการ");
      for (const id of ids) {
        const x = find(db, t, id);
        if (t === "assignments")
          targets(db, x.id).forEach((k) => room(k, true));
        else room(t === "classrooms" ? x.id : x.room, true);
        if (c.op === "trash") {
          x.deleted_at = now;
          continue;
        }
        check(x.deleted_at, "รายการยังใช้งานอยู่");
        if (c.op === "restore") {
          check(
            Date.now() - Date.parse(x.deleted_at) <=
              Number(db.school_settings[0]?.retention || 30) * 86400000,
            "พ้นระยะเวลากู้คืน",
          );
          if (t === "student_enrollments")
            check(
              !active(db[t]).some(
                (e) => e.number === x.number && e.room === x.room,
              ),
              "เลขที่นี้ถูกใช้งานแล้ว",
            );
          if (t === "classrooms")
            check(
              !active(db[t]).some(
                (r) => r.term === x.term && r.name === x.name,
              ),
              "ชื่อห้องนี้ถูกใช้งานแล้ว",
            );
          delete x.deleted_at;
          continue;
        }
        check(admin && d.confirm === "ลบถาวร", "กรุณายืนยันการลบถาวร");
        if (t === "assignments") {
          check(
            !db.submissions.some((s) => s.assignment === id),
            "ยังมีประวัติการส่งงาน",
          );
          db.assignment_classrooms = db.assignment_classrooms.filter(
            (r) => r.assignment !== id,
          );
        }
        if (t === "student_enrollments") {
          check(
            !db.submissions.some((s) => s.participants.includes(id)),
            "ยังมีประวัติการส่งงาน",
          );
          db.group_members = db.group_members.filter(
            (m) => m.enrollment !== id,
          );
        }
        if (t === "research_groups") {
          check(
            !db.submissions.some((s) => s.group === id),
            "ยังมีประวัติการส่งงาน",
          );
          for (const table of [
            "research_projects",
            "group_members",
            "milestones",
          ] as const)
            db[table] = db[table].filter((m) => m.group !== id);
        }
        if (t === "classrooms") {
          check(
            ![
              ...db.student_enrollments,
              ...db.assignment_classrooms,
              ...db.announcements,
              ...db.research_groups,
            ].some((r) => r.room === id),
            "ห้องเรียนยังมีข้อมูล",
          );
          db.classroom_teachers = db.classroom_teachers.filter(
            (r) => r.room !== id,
          );
        }
        db[t] = db[t].filter((r) => r.id !== id);
      }
      break;
    }
    case "settings": {
      check(admin, "เฉพาะผู้ดูแลระบบ");
      const vals = {
        name: required(d.name, "ชื่อเว็บไซต์"),
        school: required(d.school, "ชื่อโรงเรียน"),
        subject: required(d.subject, "ชื่อวิชา"),
        courseCode: clean(d.courseCode),
        logo: link(d.logo),
        color: /^#[0-9a-f]{6}$/i.test(d.color) ? d.color : "#2856cc",
        retention: num(d.retention, 1, 3650),
        scoreStyle: clean(d.scoreStyle),
        login: clean(d.login),
      };
      if (db.school_settings[0]) Object.assign(db.school_settings[0], vals);
      else add("school_settings", vals);
      break;
    }
    case "restoreBackup": {
      check(
        admin && d.confirm === "กู้คืน",
        "กรุณายืนยันการกู้คืนโดยผู้ดูแลระบบ",
      );
      const backup = d.backup;
      check(backup?.format === "is-classroom-v1", "ไฟล์สำรองไม่ถูกต้อง");
      for (const t of tables) {
        if (["profiles", "teachers", "audit_logs"].includes(t)) continue;
        check(
          Array.isArray(backup.db[t]) &&
            backup.db[t].every((r: any) => typeof r?.id === "string"),
          "ข้อมูลสำรองไม่ครบ",
        );
        const ids = new Set<string>();
        for (const r of backup.db[t]) {
          check(
            /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
              r.id,
            ) && !ids.has(r.id),
            "รหัสรายการในไฟล์สำรองไม่ถูกต้อง",
          );
          ids.add(r.id);
          if (r.url) check(httpUrl(r.url), "ลิงก์ในข้อมูลสำรองไม่ถูกต้อง");
          if (r.logo) check(httpUrl(r.logo), "ลิงก์โลโก้ไม่ถูกต้อง");
        }
        db[t] = structuredClone(backup.db[t]);
      }
      break;
    }
    case "linkAccount": {
      check(admin, "เฉพาะผู้ดูแลระบบ");
      const s = db.students.find((x) => x.id === d.student),
        p = db.profiles.find((x) => x.id === d.profile && x.role === "student");
      check(
        s && p && !s.profile && !db.students.some((x) => x.profile === p.id),
        "ผูกบัญชีไม่ได้",
      );
      s.profile = p.id;
      p.name =
        db.student_enrollments.find((e) => e.student === s.id)?.name || p.name;
      break;
    }
    case "role": {
      check(admin && c.id !== user.id, "ไม่สามารถเปลี่ยนสิทธิ์บัญชีนี้");
      const p = find(db, "profiles", c.id);
      check(
        ["student", "teacher", "admin"].includes(d.role),
        "สิทธิ์ไม่ถูกต้อง",
      );
      p.role = d.role;
      if (p.role === "teacher" && !db.teachers.some((t) => t.id === p.id))
        db.teachers.push({ id: p.id });
      break;
    }
    default:
      throw new Error("คำสั่งไม่ถูกต้อง");
  }
  add("audit_logs", {
    actor: user.id,
    actor_name: user.name,
    action: c.op,
    entity: c.table || c.op,
    target: c.id || null,
    at: now,
  });
  return result;
}
