const fs = require("node:fs"),
  assert = require("node:assert/strict"),
  ts = require("typescript");
require.extensions[".ts"] = (mod, file) =>
  mod._compile(
    ts.transpileModule(fs.readFileSync(file, "utf8"), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
      },
    }).outputText,
    file,
  );
require("./roster.cjs")();
const { PGlite } = require("@electric-sql/pglite");
const { demoDatabase, demoTeacher } = require("../lib/demo.ts");
const { applyCommand } = require("../lib/domain.ts"),
  { empty, uid, tables, scope, bangkokDate } = require("../lib/model.ts");
(async () => {
  const pg = new PGlite();
  await pg.exec(
    "create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key,raw_user_meta_data jsonb);",
  );
  await pg.exec(fs.readFileSync("supabase/001_classroom.sql", "utf8"));
  const snapshot = async () =>
    (await pg.query("select public.classroom_snapshot() as s")).rows[0].s;
  const changes = (before, after) =>
    Object.fromEntries(
      tables.map((t) => [
        t,
        {
          remove: before[t]
            .filter((x) => !after[t].some((y) => y.id === x.id))
            .map((x) => x.id),
          save: after[t].filter(
            (x) =>
              !before[t].some(
                (y) => y.id === x.id && JSON.stringify(x) === JSON.stringify(y),
              ),
          ),
        },
      ]),
    );
  const commit = async (rev, diff) =>
    (
      await pg.query("select public.classroom_commit($1,$2::jsonb) as ok", [
        rev,
        JSON.stringify(diff),
      ])
    ).rows[0].ok;
  const initial = await snapshot(),
    db = demoDatabase(),
    actor = demoTeacher,
    term = db.semesters[0].id,
    room = db.classrooms[0].id;
  assert.equal(await commit(initial.revision, changes(initial.db, db)), true);
  assert.equal(await commit(initial.revision, {}), false);
  const saved = await snapshot();
  assert.equal(saved.db.student_enrollments.length, 32);
  for (const role of ["anon", "authenticated"]) {
    await pg.exec("set role " + role);
    await assert.rejects(pg.query("select * from public.students"));
    await assert.rejects(snapshot());
    await assert.rejects(commit(saved.revision, {}));
    await pg.exec("reset role");
  }
  const evil = { id: uid(), role: "student", name: "student" },
    other = { id: uid(), role: "teacher", name: "other" };
  assert.throws(() =>
    applyCommand(db, evil, {
      op: "role",
      id: evil.id,
      data: { role: "admin" },
    }),
  );
  assert.throws(() =>
    applyCommand(db, other, {
      op: "student",
      data: { room, name: "x", code: "x", number: "1" },
    }),
  );
  assert.equal(scope(db, other).students.length, 0);
  const identity = db.students[0];
  identity.profile = evil.id;
  db.profiles.push(evil);
  assert.equal(scope(db, evil).students.length, 1);
  assert.equal(scope(db, evil).student_enrollments.length, 1);
  assert.equal(
    scope(db, evil).grades.some(
      (g) => g.enrollment && g.enrollment !== db.student_enrollments[0].id,
    ),
    false,
  );
  const importRows = [
    {
      code: "00099",
      name: "Test",
      number: "33",
      room: db.classrooms[0].name,
      level: "M5",
    },
    {
      code: "00099",
      name: "twice",
      number: "34",
      room: db.classrooms[0].name,
      level: "M5",
    },
  ];
  const imp = applyCommand(db, actor, {
    op: "import",
    data: { term, rows: importRows, mode: "skip" },
  });
  assert.deepEqual([imp.added, imp.errors], [1, 1]);
  assert.equal(db.students.at(-1).code, "00099");
  const term2 = applyCommand(db, actor, {
    op: "year",
    data: { year: db.academic_years[0].year + 1, current: true, copy: term },
  });
  assert.ok(term2);
  assert.equal(db.academic_years.filter((x) => x.current).length, 1);
  assert.equal(db.submissions.length, saved.db.submissions.length);
  assert.equal(
    db.assignments.filter((t) => t.term !== term && t.draft).length,
    6,
  );
  const e = db.student_enrollments[0],
    e2 = db.student_enrollments[1];
  const exercise = "New group task";
  applyCommand(db, actor, {
    op: "group",
    data: {
      room,
      name: "A",
      title: "Project",
      members: [e.id, e2.id],
      leader: e.id,
      milestones: "Draft\nReport",
    },
  });
  applyCommand(db, actor, {
    op: "assignment",
    data: {
      title: exercise,
      rooms: [room],
      due: bangkokDate(),
      max: 20,
      type: "group",
      revise: true,
    },
  });
  const a = db.assignments.find((t) => t.title === exercise);
  assert.throws(() =>
    applyCommand(db, evil, {
      op: "submit",
      id: a.id,
      data: { url: "file:///test" },
    }),
  );
  applyCommand(db, evil, {
    op: "submit",
    id: a.id,
    data: { url: "https://example.org/report" },
  });
  const sub = db.submissions.find((s) => s.assignment === a.id);
  assert.deepEqual(sub.participants, [e.id, e2.id]);
  applyCommand(db, actor, {
    op: "grade",
    id: sub.id,
    data: { version: 1, group: true, revise: true, comment: "Revise" },
  });
  applyCommand(db, evil, {
    op: "submit",
    id: a.id,
    data: { url: "https://example.org/final" },
  });
  assert.equal(sub.version, 2);
  assert.throws(() =>
    applyCommand(db, evil, {
      op: "submit",
      id: a.id,
      data: { url: "https://example.org/again" },
    }),
  );
  applyCommand(db, actor, {
    op: "bulkGrade",
    data: {
      rows: [
        { submission: sub.id, enrollment: e.id, version: 2 },
        { submission: sub.id, enrollment: e2.id, version: 2 },
      ],
      score: 16,
    },
  });
  assert.equal(db.feedback.filter((f) => f.submission === sub.id).length, 3);
  applyCommand(db, actor, {
    op: "trash",
    table: "student_enrollments",
    id: e.id,
  });
  assert.ok(e.deleted_at);
  applyCommand(db, actor, {
    op: "restore",
    table: "student_enrollments",
    id: e.id,
  });
  assert.ok(!e.deleted_at);
  assert.equal(await commit(saved.revision, changes(saved.db, db)), true);
  const complete = await snapshot(),
    backup = JSON.parse(JSON.stringify(complete.db));
  const conflict = structuredClone(complete.db);
  conflict.students.push({ id: uid(), code: identity.code });
  conflict.announcements = [];
  await assert.rejects(
    commit(complete.revision, changes(complete.db, conflict)),
  );
  assert.equal((await snapshot()).revision, complete.revision);
  assert.deepEqual(
    (await snapshot()).db.announcements,
    complete.db.announcements,
  );
  const reduced = structuredClone(complete.db);
  reduced.announcements = [];
  await commit(complete.revision, changes(complete.db, reduced));
  const reducedState = await snapshot();
  assert.equal(reducedState.db.announcements.length, 0);
  const recovery = structuredClone(reducedState.db);
  applyCommand(
    recovery,
    { ...actor, role: "admin" },
    {
      op: "restoreBackup",
      data: {
        confirm: "กู้คืน",
        backup: { format: "is-classroom-v1", db: backup },
      },
    },
  );
  await commit(reducedState.revision, changes(reducedState.db, recovery));
  const restored = await snapshot();
  for (const t of tables.filter((t) => t !== "audit_logs"))
    assert.deepEqual(
      restored.db[t].sort((a, b) => a.id.localeCompare(b.id)),
      backup[t].sort((a, b) => a.id.localeCompare(b.id)),
    );
  console.log(
    "PASS: migration, access isolation, privilege denial, student privacy, import, year copy, group submissions, revisions, grading, recycle bin, optimistic concurrency, atomic rollback, backup restore",
  );
  await pg.close();
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
