"use client";
import { sitePath } from "@/lib/site-path";
import { useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  UsersRound,
  School,
  ClipboardList,
  ClipboardCheck,
  FileSpreadsheet,
  UserRoundCog,
  FilePlus2,
  Megaphone,
  ListChecks,
  Download,
  CalendarDays,
  ChevronRight,
  Clock3,
  Pin,
  Sparkles,
} from "lucide-react";
import { useWork, termData, gradeRows, roomName } from "@/lib/workspace";
import { bangkokDate, dateText, targets } from "@/lib/model";
const actions = [
  {
    icon: FileSpreadsheet,
    label: "นำเข้า Excel",
    kind: "import",
    color: "mint",
  },
  {
    icon: UserRoundCog,
    label: "จัดการนักเรียน",
    page: "students",
    color: "blue",
  },
  { icon: FilePlus2, label: "สร้างงาน", kind: "assignment", color: "violet" },
  {
    icon: Megaphone,
    label: "สร้างประกาศ",
    kind: "announcement",
    color: "orange",
  },
  { icon: ListChecks, label: "ตรวจงาน", page: "grading", color: "rose" },
  { icon: Download, label: "ส่งออกรายงาน", kind: "report", color: "cyan" },
];
export default function Dashboard() {
  const w = useWork(),
    { db, actor, term } = w,
    { rooms, enroll, tasks, posts } = termData(db, term),
    rows = gradeRows(db, term),
    student = actor.role === "student";
  const [days, setDays] = useState(7);
  const versions = db.submission_versions.filter((v) =>
    db.submissions.some(
      (s) => s.id === v.submission && tasks.some((t) => t.id === s.assignment),
    ),
  );
  const series = Array.from({ length: days }, (_, i) => {
    const dt = new Date(Date.now() - (days - i - 1) * 86400000),
      d = bangkokDate(dt);
    return {
      date: dateText(d),
      count: versions.filter((v) => bangkokDate(new Date(v.at)) === d).length,
    };
  });
  const due = tasks
      .filter((a) => !a.draft && a.due >= bangkokDate())
      .sort((a, b) => a.due.localeCompare(b.due))
      .slice(0, 3),
    pending = rows.filter(
      (r) => r.sub && !["ตรวจแล้ว", "ต้องแก้ไข"].includes(r.state),
    ).length;
  const stats = [
    {
      label: "นักเรียนทั้งหมด",
      value: enroll.length,
      unit: "คน",
      icon: UsersRound,
      color: "blue",
      page: "students",
    },
    {
      label: "ห้องเรียน",
      value: rooms.length,
      unit: "ห้อง",
      icon: School,
      color: "mint",
      page: "rooms",
    },
    {
      label: "งานที่มอบหมาย",
      value: tasks.filter((t) => !t.draft).length,
      unit: "งาน",
      icon: ClipboardList,
      color: "violet",
      page: "assignments",
    },
    {
      label: "งานรอตรวจ",
      value: pending,
      unit: "รายการ",
      icon: ClipboardCheck,
      color: "orange",
      page: "grading",
    },
  ];
  return (
    <>
      <section className="welcome">
        <div className="welcome-copy">
          <div className="hero-eyebrow">
            <span /> INDEPENDENT STUDY
          </div>
          <h2>
            สวัสดี{student ? "" : "ครับ"} {actor.name}
          </h2>
          <p>
            {student
              ? "ติดตามงานและความคืบหน้าของคุณได้ที่นี่"
              : "ยินดีต้อนรับสู่พื้นที่จัดการชั้นเรียนของคุณ"}
          </p>
          <div className="hero-date">
            <CalendarDays size={14} />
            {new Intl.DateTimeFormat("th-TH", {
              weekday: "long",
              day: "numeric",
              month: "long",
              year: "numeric",
              timeZone: "Asia/Bangkok",
            }).format(new Date())}
          </div>
        </div>
        <img src={sitePath("/classroom-books.svg")} alt="" className="hero-art" />
      </section>
      {!student && (
        <div className="stats">
          {stats.map((s) => (
            <button
              className={"stat " + s.color}
              key={s.page}
              onClick={() => w.go(s.page)}
            >
              <div className="stat-top">
                <span className={"tile sm " + s.color}>
                  <s.icon size={20} />
                </span>
                <span>{s.label}</span>
              </div>
              <div className="stat-number">
                {s.value.toLocaleString("th-TH")} <small>{s.unit}</small>
              </div>
            </button>
          ))}
        </div>
      )}
      <div className="dash-grid">
        {!student && (
          <>
            <section className="panel chart-panel">
              <div className="panel-head">
                <div>
                  <h3>สถิติการส่งงาน</h3>
                </div>
                <select
                  aria-label="ช่วงเวลาสถิติ"
                  value={days}
                  onChange={(e) => setDays(+e.target.value)}
                >
                  <option value={7}>7 วันล่าสุด</option>
                  <option value={14}>14 วันล่าสุด</option>
                  <option value={30}>30 วันล่าสุด</option>
                </select>
              </div>
              <div className="chart-meta">
                <span className="legend-dot" /> จำนวนครั้งที่ส่งงาน{" "}
                <span className="muted">
                  · ยังไม่ส่ง {rows.filter((r) => !r.sub).length} รายการ
                </span>
              </div>
              <div className="chart">
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <AreaChart
                    data={series}
                    margin={{ left: -25, right: 12, top: 8, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient id="fill" x1="0" y1="0" x2="0" y2="1">
                        <stop
                          offset="0%"
                          stopColor="#527cf1"
                          stopOpacity={0.23}
                        />
                        <stop
                          offset="100%"
                          stopColor="#527cf1"
                          stopOpacity={0.015}
                        />
                      </linearGradient>
                    </defs>
                    <CartesianGrid
                      strokeDasharray="4 4"
                      vertical={false}
                      stroke="var(--line)"
                    />
                    <XAxis
                      dataKey="date"
                      axisLine={false}
                      tickLine={false}
                      tickMargin={10}
                      minTickGap={20}
                      tick={{ fontSize: 12, fill: "var(--muted)" }}
                    />
                    <YAxis
                      allowDecimals={false}
                      axisLine={false}
                      tickLine={false}
                      tick={{ fontSize: 12, fill: "var(--muted)" }}
                    />
                    <Tooltip
                      contentStyle={{
                        background: "var(--panel)",
                        border: "1px solid var(--line)",
                        borderRadius: 8,
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="count"
                      name="ส่งงาน"
                      stroke="#436de0"
                      strokeWidth={3}
                      fill="url(#fill)"
                      dot={{ r: 3, fill: "white", strokeWidth: 2 }}
                      isAnimationActive={false}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </section>
            <section className="panel">
              <div className="panel-head">
                <div>
                  <h3>เมนูด่วน</h3>
                </div>
                <Sparkles size={19} className="muted" />
              </div>
              <div className="quick-grid">
                {actions.map((a) => (
                  <button
                    key={a.label}
                    onClick={() =>
                      a.page ? w.go(a.page) : w.open({ kind: a.kind! })
                    }
                  >
                    <span className={"tile " + a.color}>
                      <a.icon size={21} />
                    </span>
                    {a.label}
                  </button>
                ))}
              </div>
            </section>
          </>
        )}
        <section className="panel">
          <div className="panel-head">
            <div className="head-inline">
              <span className="tile sm orange">
                <Clock3 size={18} />
              </span>
              <h3>งานใกล้ครบกำหนด</h3>
            </div>
            <button className="link" onClick={() => w.go("assignments")}>
              ดูทั้งหมด <ChevronRight size={15} />
            </button>
          </div>
          {due.length ? (
            due.map((a) => (
              <button
                key={a.id}
                className="listitem"
                onClick={() => w.open({ kind: "detailTask", item: a })}
              >
                <span className="datebox">
                  <b>{new Date(a.due).getUTCDate()}</b>
                  {new Intl.DateTimeFormat("th-TH", { month: "short" }).format(
                    new Date(a.due),
                  )}
                </span>
                <span>
                  <strong>{a.title}</strong>
                  <small>
                    {targets(db, a.id)
                      .map((k) => roomName(db, k))
                      .join(", ")}
                  </small>
                </span>
                <ChevronRight className="end" size={16} />
              </button>
            ))
          ) : (
            <p className="empty">ยังไม่มีงานใกล้ครบกำหนด</p>
          )}
        </section>
        <section className="panel">
          <div className="panel-head">
            <div className="head-inline">
              <span className="tile sm blue">
                <Megaphone size={18} />
              </span>
              <h3>ประกาศล่าสุด</h3>
            </div>
            <button className="link" onClick={() => w.go("announcements")}>
              ดูทั้งหมด <ChevronRight size={15} />
            </button>
          </div>
          {posts.length ? (
            posts.slice(0, 3).map((a) => (
              <button
                key={a.id}
                className="listitem"
                onClick={() => w.open({ kind: "detailPost", item: a })}
              >
                <span>
                  <strong>
                    {a.pinned && <Pin size={13} />} {a.title}
                  </strong>
                  <small>
                    {roomName(db, a.room)} · {dateText(a.publish, true)}
                  </small>
                </span>
                <ChevronRight className="end" size={16} />
              </button>
            ))
          ) : (
            <p className="empty">ยังไม่มีประกาศ</p>
          )}
        </section>
      </div>
    </>
  );
}
