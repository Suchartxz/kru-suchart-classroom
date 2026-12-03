"use client";
import { sitePath } from "@/lib/site-path";
import { useState } from "react";
import {
  BookOpen,
  ClipboardList,
  CalendarDays,
  CheckCheck,
  RotateCcw,
  Megaphone,
  ChevronRight,
  UsersRound,
  GraduationCap,
} from "lucide-react";
import { gradeRows, roomName, termData, useWork } from "@/lib/workspace";
import { bangkokDate, dateText, myEnrollments } from "@/lib/model";
export default function StudentPortal() {
  const w = useWork(),
    { db, term, actor, page } = w;
  const { posts, groups } = termData(db, term);
  const enrollment = myEnrollments(db, actor).find((e) => e.term === term);
  const rows = gradeRows(db, term)
    .filter((r) => r.e.id === enrollment?.id)
    .sort((a, b) => a.task.due.localeCompare(b.task.due));
  const [filter, setFilter] = useState("all");
  const pending = rows.filter(
      (r) => r.state === "ยังไม่ส่ง" || r.state === "ต้องแก้ไข",
    ),
    graded = rows.filter((r) => r.state === "ตรวจแล้ว");
  const isGrades = page === "mygrades",
    home = page === "dashboard";
  const visible = isGrades
    ? rows.filter((r) => r.sub)
    : home
      ? [...pending]
          .sort(
            (a, b) =>
              Number(b.state === "ต้องแก้ไข") - Number(a.state === "ต้องแก้ไข"),
          )
          .slice(0, 4)
      : rows.filter(
          (r) =>
            filter === "all" ||
            (filter === "pending" ? pending.includes(r) : !!r.sub),
        );
  return (
    <div className="student-portal">
      {home && (
        <>
          <section className="welcome student-welcome">
            <div className="welcome-copy">
              <div className="hero-eyebrow">
                <span />
                {db.school_settings[0]?.subject || "Independent Study"}
              </div>
              <h2>สวัสดี {enrollment?.name || actor.name}</h2>
              <p>
                {enrollment
                  ? roomName(db, enrollment.room) +
                    " · เลขที่ " +
                    enrollment.number
                  : "ยังไม่มีการลงทะเบียนในภาคเรียนนี้"}
              </p>
            </div>
            <img className="hero-art" src={sitePath("/classroom-books.svg")} alt="" />
          </section>
          <div className="student-counts">
            {[
              {
                label: "งานที่ต้องทำ",
                count: pending.length,
                icon: ClipboardList,
                color: "orange",
                to: "assignments",
              },
              {
                label: "ส่งแล้ว",
                count: rows.filter((r) => r.sub).length,
                icon: CheckCheck,
                color: "blue",
                to: "assignments",
              },
              {
                label: "ตรวจแล้ว",
                count: graded.length,
                icon: GraduationCap,
                color: "mint",
                to: "mygrades",
              },
            ].map((v, i) => (
              <button
                className="panel"
                key={v.label}
                onClick={() => {
                  setFilter(i === 0 ? "pending" : i === 1 ? "sent" : "all");
                  w.go(v.to);
                }}
              >
                <span className={"tile sm " + v.color}>
                  <v.icon size={18} />
                </span>
                <strong>{v.count}</strong>
                <span>{v.label}</span>
              </button>
            ))}
          </div>
        </>
      )}
      <div className={home ? "student-columns" : ""}>
        <section className="panel student-list">
          <div className="panel-head">
            <h3>
              {isGrades
                ? "ผลตรวจและคำแนะนำ"
                : home
                  ? "งานที่ต้องทำ"
                  : "รายการงานของฉัน"}
            </h3>
            {home && (
              <button
                className="link"
                onClick={() => {
                  setFilter("all");
                  w.go("assignments");
                }}
              >
                ดูทั้งหมด <ChevronRight size={14} />
              </button>
            )}
          </div>
          {!home && !isGrades && (
            <div className="student-filters">
              {[
                ["all", "ทั้งหมด"],
                ["pending", "ต้องทำ"],
                ["sent", "ส่งแล้ว"],
              ].map(([key, label]) => (
                <button
                  key={key}
                  aria-pressed={filter === key}
                  onClick={() => setFilter(key)}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
          {visible.map(({ task, state, grade, sub }) => (
            <button
              key={task.id}
              className="student-task"
              onClick={() => w.open({ kind: "detailTask", item: task })}
            >
              <span
                className={
                  "tile sm " + (state === "ต้องแก้ไข" ? "orange" : "blue")
                }
              >
                {state === "ต้องแก้ไข" ? (
                  <RotateCcw size={17} />
                ) : (
                  <BookOpen size={17} />
                )}
              </span>
              <span className="student-task-text">
                <strong>{task.title}</strong>
                <small>
                  <CalendarDays size={13} />
                  {task.due < bangkokDate() && !sub ? "เลยกำหนด " : "กำหนดส่ง "}
                  {dateText(task.due, true)} ·{" "}
                  {task.type === "group" ? "งานกลุ่ม" : "งานเดี่ยว"}
                </small>
                {isGrades && grade?.comment && <small>{grade.comment}</small>}
              </span>
              <span
                className={"badge " + (state === "ตรวจแล้ว" ? "green" : "")}
              >
                {isGrades && state === "ตรวจแล้ว"
                  ? grade?.score + " / " + task.max
                  : state}
              </span>
            </button>
          ))}
          {!visible.length && (
            <p className="empty">
              {isGrades
                ? "ยังไม่มีผลการส่งงานในภาคเรียนนี้"
                : home
                  ? "ไม่มีงานค้างในภาคเรียนนี้"
                  : "ยังไม่มีงานในรายการนี้"}
            </p>
          )}
        </section>
        {home && (
          <section className="panel student-news">
            <div className="head-inline">
              <Megaphone size={18} />
              <h3>ประกาศจากครู</h3>
            </div>
            {posts.slice(0, 3).map((p) => (
              <button
                key={p.id}
                className="listitem"
                onClick={() => w.open({ kind: "detailPost", item: p })}
              >
                <span>
                  <strong>{p.title}</strong>
                  <small>{dateText(p.publish, true)}</small>
                </span>
              </button>
            ))}
            {!posts.length && <p className="empty">ยังไม่มีประกาศ</p>}
            <button className="link" onClick={() => w.go("groups")}>
              <UsersRound size={16} />
              {groups[0]?.name || "ดูกลุ่มโครงงานของฉัน"}
            </button>
          </section>
        )}
      </div>
    </div>
  );
}
