"use client";
import { sitePath } from "@/lib/site-path";
import { useState, useEffect, useRef } from "react";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import {
  GraduationCap,
  LayoutDashboard,
  School,
  UsersRound,
  FolderKanban,
  ClipboardList,
  ClipboardCheck,
  Megaphone,
  ChartColumn,
  CalendarRange,
  Trash2,
  Settings,
  ChevronRight,
  CalendarDays,
  Layers3,
  Moon,
  Sun,
  Bell,
  Menu,
  Shield,
  LogOut,
  CheckCircle2,
  AlertCircle,
  X,
  BookOpen,
  Home,
  ChevronDown,
  Database,
  LoaderCircle,
} from "lucide-react";
import { type Actor, type DB, type Command, roles } from "@/lib/model";
import { Context, type Popup } from "@/lib/workspace";
import Dashboard from "./Dashboard";
import StudentPortal from "./StudentPortal";
import { SchoolLogin } from "./SchoolLogin";
import WorkspacePage from "./WorkspacePage";
import Popups from "./Popups";
import { Dialog } from "./ui/dialog";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
  key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const offline = !url && !key;
const pages = [
  {
    id: "dashboard",
    label: "ภาพรวมชั้นเรียน",
    icon: LayoutDashboard,
    section: "พื้นที่ทำงาน",
    sub: "ภาพรวมการเรียนการสอนรายวิชา IS",
  },
  {
    id: "mygrades",
    label: "คะแนนของฉัน",
    icon: ClipboardCheck,
    section: "การเรียนการสอน",
    sub: "ดูคะแนนและคำแนะนำสำหรับงานแต่ละชิ้น",
  },
  {
    id: "rooms",
    label: "ห้องเรียน",
    icon: School,
    section: "พื้นที่ทำงาน",
    sub: "จัดการห้องเรียนและครูผู้รับผิดชอบ",
  },
  {
    id: "students",
    label: "นักเรียน",
    icon: UsersRound,
    section: "พื้นที่ทำงาน",
    sub: "ค้นหาและจัดการรายชื่อนักเรียนในภาคเรียนนี้",
  },
  {
    id: "groups",
    label: "กลุ่มโครงงาน",
    icon: FolderKanban,
    section: "พื้นที่ทำงาน",
    sub: "ติดตามสมาชิก โครงงาน และความคืบหน้าของแต่ละกลุ่ม",
  },
  {
    id: "assignments",
    label: "งานที่มอบหมาย",
    icon: ClipboardList,
    section: "การเรียนการสอน",
    sub: "รายละเอียดงานและกำหนดส่งในภาคเรียนนี้",
  },
  {
    id: "grading",
    label: "ตรวจงานและคะแนน",
    icon: ClipboardCheck,
    section: "การเรียนการสอน",
    sub: "ตรวจผลงาน บันทึกคะแนน และส่งคำแนะนำให้นักเรียน",
  },
  {
    id: "announcements",
    label: "ประกาศ",
    icon: Megaphone,
    section: "การเรียนการสอน",
    sub: "ข่าวสารและประกาศประจำรายวิชา",
  },
  {
    id: "reports",
    label: "รายงาน",
    icon: ChartColumn,
    section: "การเรียนการสอน",
    sub: "ส่งออกรายงาน Excel ตามปีการศึกษาและห้องเรียน",
  },
  {
    id: "years",
    label: "ปีการศึกษา",
    icon: CalendarRange,
    section: "จัดการระบบ",
    sub: "จัดการภาคเรียนและเก็บประวัติแยกตามปีการศึกษา",
  },
  {
    id: "trash",
    label: "ถังขยะ",
    icon: Trash2,
    section: "จัดการระบบ",
    sub: "กู้คืนรายการที่ลบภายในระยะเวลาที่โรงเรียนกำหนด",
  },
  {
    id: "accounts",
    label: "บัญชีผู้ใช้งาน",
    icon: Shield,
    section: "จัดการระบบ",
    sub: "เชิญผู้ใช้งาน กำหนดสิทธิ์ และเชื่อมบัญชีนักเรียน",
  },
  {
    id: "settings",
    label: "ตั้งค่าโรงเรียน",
    icon: Settings,
    section: "จัดการระบบ",
    sub: "ปรับข้อมูลรายวิชาและการแสดงผลของโรงเรียน",
  },
  {
    id: "audit",
    label: "ประวัติและสำรองข้อมูล",
    icon: Database,
    section: "จัดการระบบ",
    sub: "ตรวจสอบกิจกรรม สำรองและกู้คืนข้อมูลรายวิชา",
  },
];
function Logo() {
  return (
    <span className="brand-icon">
      <GraduationCap size={27} strokeWidth={1.9} />
    </span>
  );
}
export default function ClassroomApp({
  entry,
}: {
  entry: "school" | "student";
}) {
  const local = offline,
    studentEntry = entry === "student";
  const endpoint = local
    ? "/api/local-school?portal=" + (studentEntry ? "student" : "staff")
    : "/api/workspace";
  const [db, setDb] = useState<DB | null>(null),
    [actor, setActor] = useState<Actor>({ id: "", role: "student", name: "" }),
    [year, setY] = useState(""),
    [term, setT] = useState(""),
    [page, setPage] = useState("dashboard"),
    [popup, setPopup] = useState<Popup | null>(null),
    [menu, setMenu] = useState(false),
    [dark, setDark] = useState(false),
    [busy, setBusy] = useState(false),
    [ready, setReady] = useState(false),
    [signed, setSigned] = useState(false),
    [passwordSet, setPasswordSet] = useState(""),
    [temporaryPassword, setTemporaryPassword] = useState(false),
    [changingPassword, setChangingPassword] = useState(false),
    [loadError, setLoadError] = useState(""),
    [toast, setToast] = useState<{ msg: string; err: boolean } | null>(null);
  const client = useRef<SupabaseClient | null>(null),
    currentAccount = useRef<string | null>(null),
    requestSerial = useRef(0),
    rev = useRef(0),
    lock = useRef(false),
    timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const token = async () =>
    (await client.current?.auth.getSession())?.data.session?.access_token || "";
  function notify(msg: string, err = false) {
    setToast({ msg, err });
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(null), 4800);
  }
  function install(data: DB, user: Actor) {
    if (user.id !== currentAccount.current) return;
    setDb(data);
    setActor(user);
    setY((prev) =>
      data.academic_years.some((y) => y.id === prev)
        ? prev
        : (
            data.academic_years.find((y) => y.current) ||
            data.academic_years.at(-1)
          )?.id || "",
    );
  }
  async function refresh() {
    const serial = ++requestSerial.current;
    const response = await fetch(endpoint, {
      headers: { Authorization: "Bearer " + (await token()) },
      cache: "no-store",
    });
    const data = await response.json();
    if (serial !== requestSerial.current) return;
    if (local && response.status === 401) {
      currentAccount.current = null;
      setSigned(false);
      setDb(null);
      setPopup(null);
      setLoadError("");
      return;
    }
    if (!response.ok) throw Error(data.error);
    if (currentAccount.current === data.actor.id && data.revision < rev.current)
      return;
    if (local) {
      setTemporaryPassword(!!data.temporaryPassword);
      currentAccount.current = data.actor.id;
      setSigned(true);
    }
    rev.current = data.revision;
    install(data.db, data.actor);
    setLoadError("");
  }
  useEffect(() => {
    const d = localStorage.getItem("is-theme") === "dark";
    setDark(d);
    document.documentElement.dataset.theme = d ? "dark" : "light";
    const hash = () => {
      const p = location.hash.slice(1);
      if (pages.some((x) => x.id === p)) {
        setPage(p);
        setPopup(null);
        setMenu(false);
      }
    };
    hash();
    window.addEventListener("hashchange", hash);
    let sub: { unsubscribe: () => void } | undefined;
    let live = true;
    if (local) {
      refresh()
        .catch((e) => setLoadError(e.message))
        .finally(() => setReady(true));
    } else if (url && key) {
      client.current = createClient(
        url,
        key,
        studentEntry
          ? {
              auth: {
                storageKey: "is-classroom-student-session",
                detectSessionInUrl: false,
              },
            }
          : undefined,
      );
      sub = client.current.auth.onAuthStateChange((_e, s) => {
        if (!live) return;
        const nextId = s?.user.id || null;
        if (nextId !== currentAccount.current) {
          currentAccount.current = nextId;
          setDb(null);
          setPopup(null);
          setLoadError("");
        }
        setSigned(!!s);
        if (!s) {
          setDb(null);
          setPopup(null);
          setReady(true);
          return;
        }
        setTimeout(() => {
          if (live)
            refresh()
              .catch((e) => setLoadError(e.message))
              .finally(() => setReady(true));
        }, 0);
      }).data.subscription;
    } else {
      setLoadError("กรุณาตั้งค่า Supabase URL และ Publishable Key ให้ครบ");
      setReady(true);
    }
    return () => {
      live = false;
      sub?.unsubscribe();
      window.removeEventListener("hashchange", hash);
    };
  }, []);
  useEffect(() => {
    if (!signed) return;
    const wake = () => {
      if (document.visibilityState === "visible" && !lock.current)
        refresh().catch((e) => notify(e.message, true));
    };
    window.addEventListener("focus", wake);
    return () => window.removeEventListener("focus", wake);
  }, [signed]);
  const terms = db?.semesters.filter((s) => s.year === year) || [];
  const selectedTerm = terms.some((s) => s.id === term)
    ? term
    : (actor.role === "student"
        ? terms
            .filter((t) => db?.student_enrollments.some((e) => e.term === t.id))
            .at(-1)?.id
        : undefined) ||
      terms[0]?.id ||
      "";
  function go(p: string) {
    setPage(p);
    location.hash = p;
    setMenu(false);
    setPopup(null);
    if (actor.role === "student" && !lock.current)
      refresh().catch((e) => notify(e.message, true));
    window.scrollTo(0, 0);
  }
  async function run(c: Command, quiet = false) {
    if (lock.current) throw Error("กำลังบันทึก กรุณารอสักครู่");
    lock.current = true;
    setBusy(true);
    try {
      const resp = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + (await token()),
        },
        body: JSON.stringify({
          action: "command",
          command: c,
          revision: rev.current,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        if (
          (local && resp.status === 401) ||
          data.error?.includes("มีการเปลี่ยนแปลง")
        )
          await refresh();
        throw Error(data.error);
      }
      rev.current = data.revision;
      install(data.db, data.actor);
      const result = data.result;
      if (!quiet)
        notify(c.op === "submit" ? "ส่งงานแล้ว" : "บันทึกเรียบร้อยแล้ว");
      return result;
    } catch (e) {
      notify((e as Error).message, true);
      throw e;
    } finally {
      setBusy(false);
      lock.current = false;
    }
  }
  async function logout() {
    if (local) {
      const r = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "logout" }),
      });
      if (!r.ok) {
        notify("ออกจากระบบไม่สำเร็จ กรุณาลองอีกครั้ง", true);
        return;
      }
      requestSerial.current++;
      rev.current = 0;
      currentAccount.current = null;
      setDb(null);
      setSigned(false);
    } else await client.current?.auth.signOut();
    setPopup(null);
    setPage("dashboard");
  }
  function toggleTheme() {
    setDark(!dark);
    localStorage.setItem("is-theme", dark ? "light" : "dark");
    document.documentElement.dataset.theme = dark ? "light" : "dark";
  }
  const student = actor.role === "student";
  const nav = pages
    .filter(
      (p) =>
        !(
          ["settings", "accounts", "audit"].includes(p.id) &&
          actor.role !== "admin"
        ) &&
        (student || p.id !== "mygrades") &&
        !(local && p.id === "accounts") &&
        (!student ||
          [
            "dashboard",
            "groups",
            "assignments",
            "announcements",
            "mygrades",
          ].includes(p.id)),
    )
    .map((p) =>
      student && p.id === "dashboard"
        ? {
            ...p,
            label: "ห้องเรียนของฉัน",
            sub: "ติดตามงานและความคืบหน้าในรายวิชา IS",
          }
        : p,
    );
  const current = nav.find((p) => p.id === page) || nav[0];
  if (!ready || !db) {
    if (loadError)
      return (
        <main className="login">
          <section className="panel">
            <Logo />
            <h2>เชื่อมต่อห้องเรียนไม่ได้</h2>
            <p>{loadError}</p>
            <button className="btn" onClick={() => location.reload()}>
              ลองอีกครั้ง
            </button>
          </section>
        </main>
      );
    if (ready && !signed && (local || studentEntry))
      return (
        <SchoolLogin
          student={studentEntry}
          cloud={!local}
          onLogin={async (session, initial) => {
            if (local) return refresh();
            if (!session || !client.current)
              throw Error("เข้าสู่ระบบไม่สำเร็จ");
            const { error } = await client.current.auth.setSession(session);
            if (error) throw Error("เข้าสู่ระบบไม่สำเร็จ กรุณาลองอีกครั้ง");
            setTemporaryPassword(!!initial);
          }}
        />
      );
    if (ready && !signed)
      return <Login client={client.current!} student={studentEntry} />;
    return (
      <main className="login">
        <LoaderCircle className="spin" /> กำลังเปิดห้องเรียน…
      </main>
    );
  }
  if (studentEntry !== student)
    return (
      <main className="login">
        <section className="panel flow">
          <h2>
            {student ? "บัญชีนี้เป็นบัญชีนักเรียน" : "บัญชีนี้เป็นบัญชีครู"}
          </h2>
          <a
            className="btn"
            href={sitePath(student ? "/student" : "/classroom")}
          >
            {student ? "เปิดหน้านักเรียน" : "เปิดหน้าครู"}
          </a>
          <button className="btn" onClick={logout}>
            ออกจากระบบเพื่อเปลี่ยนบัญชี
          </button>
        </section>
      </main>
    );
  const settings = db.school_settings[0],
    brand = settings?.name || "IS Classroom";
  return (
    <Context.Provider
      value={{
        db,
        actor,
        local,
        year,
        term: selectedTerm,
        setYear: setY,
        setTerm: setT,
        page: current.id,
        go,
        open: setPopup,
        close: () => setPopup(null),
        run,
        notify,
        busy,
        refresh,
        token,
        logout,
      }}
    >
      <div
        className={"shell" + (student ? " student-shell" : "")}
        style={
          settings?.color
            ? ({ "--primary": settings.color } as React.CSSProperties)
            : undefined
        }
      >
        {menu && (
          <button
            className="scrim"
            aria-label="ปิดเมนู"
            onClick={() => setMenu(false)}
          />
        )}
        <aside className={"sidebar " + (menu ? "opened" : "")}>
          <div className="brand">
            {settings?.logo ? (
              <img src={settings.logo} alt="" width={40} height={40} />
            ) : (
              <Logo />
            )}
            <div>
              <b>{brand}</b>
              <small>ระบบจัดการรายวิชา IS</small>
            </div>
          </div>
          <nav>
            {["พื้นที่ทำงาน", "การเรียนการสอน", "จัดการระบบ"].map((section) => {
              const items = nav.filter((p) => p.section === section);
              return (
                items.length > 0 && (
                  <div key={section} className="nav-section">
                    <p>{section}</p>
                    {items.map((p) => (
                      <button
                        key={p.id}
                        className={p.id === current.id ? "active" : ""}
                        aria-current={p.id === current.id ? "page" : undefined}
                        onClick={() => go(p.id)}
                      >
                        <p.icon size={19} />
                        {p.label}
                        {p.id === current.id && <span className="nav-dot" />}
                      </button>
                    ))}
                  </div>
                )
              );
            })}
          </nav>
          {!student && (
            <div className="portal-links">
              <a href={sitePath("/student")}>
                <GraduationCap size={16} />
                ทางเข้าสำหรับนักเรียน
              </a>
            </div>
          )}
          <div className="side-footer">
            <span className="footer-icon">
              <BookOpen size={17} />
            </span>
            <div>
              <b>{settings?.subject || "Independent Study"}</b>
              <small>{settings?.school || "ห้องเรียนรายวิชา IS"}</small>
            </div>
          </div>
        </aside>
        <div className="maincol">
          <header className="topbar">
            <button
              className="icon-btn hamburger"
              aria-label="เปิดเมนู"
              onClick={() => setMenu(!menu)}
            >
              <Menu />
            </button>
            <div className="crumb">
              <button
                className="crumb-back"
                aria-label="กลับหน้าภาพรวมชั้นเรียน"
                onClick={() => go("dashboard")}
              >
                <Home size={15} />
              </button>
              <span>พื้นที่ทำงาน</span>
              <ChevronRight size={14} />
              <b>{current.label}</b>
            </div>
            <div className="top-tools">
              <button
                className="icon-btn"
                aria-label="สลับโหมดสี"
                onClick={toggleTheme}
              >
                {dark ? <Sun size={19} /> : <Moon size={19} />}
              </button>
              <button
                className="icon-btn"
                aria-label="เปิดประกาศล่าสุด"
                onClick={() => go("announcements")}
              >
                <Bell size={19} />
              </button>
              <i />
              <button
                className="profile"
                onClick={() => {
                  setPasswordSet("");
                  setPopup({ kind: "profile" });
                }}
              >
                <span className="avatar">
                  {actor.name.replace(/^ครู/, "").slice(0, 1)}
                </span>
                <span>
                  <b>{actor.name}</b>
                  <small>
                    {student
                      ? "นักเรียน"
                      : actor.role === "admin"
                        ? "ผู้ดูแลระบบ"
                        : "ครูผู้สอน"}
                  </small>
                </span>
                <ChevronDown size={14} />
              </button>
            </div>
          </header>
          <main className="content">
            {(local || studentEntry) && temporaryPassword && (
              <div className="notice">
                <span>บัญชีนี้ใช้รหัสผ่านเริ่มต้น 1234</span>{" "}
                <button
                  className="link"
                  onClick={() => {
                    setPasswordSet("");
                    setPopup({ kind: "profile" });
                  }}
                >
                  เปลี่ยนรหัสผ่าน
                </button>
              </div>
            )}
            <div className="pagetitle">
              <div>
                <h1>{current.label}</h1>
                <p>{current.sub}</p>
              </div>
              <div className="period">
                <label>
                  <CalendarDays size={16} />
                  <select
                    aria-label="ปีการศึกษา"
                    value={year}
                    onChange={(e) => setY(e.target.value)}
                  >
                    {!db.academic_years.length && (
                      <option value="">ยังไม่มีปีการศึกษา</option>
                    )}
                    {db.academic_years.map((y) => (
                      <option value={y.id} key={y.id}>
                        ปีการศึกษา {y.year}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  <Layers3 size={16} />
                  <select
                    aria-label="ภาคเรียน"
                    value={selectedTerm}
                    onChange={(e) => setT(e.target.value)}
                  >
                    {!terms.length && (
                      <option value="">ยังไม่มีภาคเรียน</option>
                    )}
                    {terms.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>
            {student &&
            ["dashboard", "assignments", "mygrades"].includes(current.id) ? (
              <StudentPortal key={selectedTerm} />
            ) : current.id === "dashboard" ? (
              <Dashboard />
            ) : (
              <WorkspacePage key={current.id + selectedTerm} />
            )}
          </main>
          {student && (
            <nav className="student-tabs" aria-label="เมนูนักเรียน">
              {[
                "dashboard",
                "assignments",
                "mygrades",
                "groups",
                "announcements",
              ].map((id, i) => {
                const item = nav.find((n) => n.id === id)!;
                return (
                  <button
                    key={id}
                    aria-current={id === current.id ? "page" : undefined}
                    onClick={() => go(id)}
                  >
                    <item.icon size={20} />
                    {["หน้าหลัก", "งานของฉัน", "คะแนน", "กลุ่ม", "ประกาศ"][i]}
                  </button>
                );
              })}
            </nav>
          )}
        </div>
      </div>
      {popup?.kind === "profile" ? (
        <Dialog title="บัญชีผู้ใช้งาน" onClose={() => setPopup(null)}>
          <div className="dialog-body">
            <h3>{actor.name}</h3>
            <p>
              {roles[actor.role]} · {settings?.school || "ห้องเรียนรายวิชา IS"}
            </p>
            {(local || studentEntry) && (
              <form
                className="flow"
                onSubmit={async (ev) => {
                  ev.preventDefault();
                  const form = ev.currentTarget,
                    fields = new FormData(form);
                  setPasswordSet("");
                  if (
                    fields.get("newPassword") !== fields.get("confirmPassword")
                  ) {
                    setPasswordSet("กรุณากรอกรหัสผ่านใหม่ให้ตรงกันทั้งสองช่อง");
                    return;
                  }
                  setChangingPassword(true);
                  try {
                    const res = await fetch(
                      local ? endpoint : "/api/student-login",
                      {
                        method: "POST",
                        headers: {
                          "Content-Type": "application/json",
                          ...(!local
                            ? { Authorization: "Bearer " + (await token()) }
                            : {}),
                        },
                        body: JSON.stringify({
                          action: "changePassword",
                          currentPassword: fields.get("currentPassword"),
                          newPassword: fields.get("newPassword"),
                        }),
                      },
                    );
                    const result = await res.json();
                    if (!res.ok) {
                      if (res.status === 401) await refresh();
                      throw Error(result.error);
                    }
                    if (!local) {
                      const { error } = await client.current!.auth.setSession(
                        result.session,
                      );
                      if (error)
                        throw Error(
                          "บันทึกรหัสผ่านแล้ว กรุณาเข้าสู่ระบบอีกครั้งด้วยรหัสใหม่",
                        );
                    }
                    form.reset();
                    setTemporaryPassword(false);
                    setPasswordSet(
                      "เปลี่ยนรหัสผ่านแล้ว ครั้งถัดไปใช้รหัสผ่านใหม่ได้เลย",
                    );
                  } catch (e) {
                    setPasswordSet((e as Error).message);
                  } finally {
                    setChangingPassword(false);
                  }
                }}
              >
                <h3>เปลี่ยนรหัสผ่าน</h3>
                {temporaryPassword && (
                  <p>
                    {student
                      ? "รหัสปัจจุบันคือ 1234 เปลี่ยนเป็นรหัสส่วนตัวเพื่อให้มีเพียงคุณที่เข้าบัญชีได้"
                      : "รหัสปัจจุบันคือ 1234 หากออกจากระบบก่อนเปลี่ยนรหัสผ่าน ต้องใช้รหัสเปิดบัญชีครูใหม่เพื่อเข้าสู่ระบบอีกครั้ง"}
                  </p>
                )}
                <label>
                  รหัสผ่านปัจจุบัน
                  <input
                    name="currentPassword"
                    type="password"
                    required
                    maxLength={200}
                    autoComplete="current-password"
                  />
                </label>
                <label>
                  รหัสผ่านใหม่
                  <input
                    name="newPassword"
                    type="password"
                    required
                    minLength={12}
                    maxLength={200}
                    placeholder="อย่างน้อย 12 ตัวอักษร"
                    autoComplete="new-password"
                  />
                </label>
                <label>
                  ยืนยันรหัสผ่านใหม่
                  <input
                    name="confirmPassword"
                    type="password"
                    required
                    minLength={12}
                    maxLength={200}
                    autoComplete="new-password"
                  />
                </label>
                <button className="btn primary" disabled={changingPassword}>
                  {changingPassword ? "กำลังบันทึก…" : "บันทึกรหัสผ่านใหม่"}
                </button>
                <small role="status">{passwordSet}</small>
              </form>
            )}
            {!local && !studentEntry && (
              <form
                className="flow"
                onSubmit={async (ev) => {
                  ev.preventDefault();
                  const form = ev.currentTarget,
                    pw = String(new FormData(form).get("password"));
                  const r = await client.current!.auth.updateUser({
                    password: pw,
                  });
                  setPasswordSet(
                    r.error ? "เปลี่ยนรหัสผ่านไม่สำเร็จ" : "ตั้งรหัสผ่านแล้ว",
                  );
                  form.reset();
                }}
              >
                <label>
                  ตั้งรหัสผ่านบัญชี
                  <input
                    name="password"
                    type="password"
                    minLength={12}
                    required
                    autoComplete="new-password"
                    placeholder="อย่างน้อย 12 ตัวอักษร"
                  />
                </label>
                <button className="btn">บันทึกรหัสผ่าน</button>
                <small role="status">{passwordSet}</small>
              </form>
            )}
            <button className="btn" onClick={logout}>
              <LogOut size={16} />
              ออกจากระบบ
            </button>
          </div>
        </Dialog>
      ) : (
        popup && (
          <Popups key={popup.kind + (popup.item?.id || "")} popup={popup} />
        )
      )}
      {toast && (
        <div className={"toast " + (toast.err ? "error" : "")} role="status">
          {toast.err ? <AlertCircle size={19} /> : <CheckCircle2 size={19} />}{" "}
          {toast.msg}
          <button aria-label="ปิดข้อความ" onClick={() => setToast(null)}>
            <X size={15} />
          </button>
        </div>
      )}
    </Context.Provider>
  );
}
function Login({
  client,
  student,
}: {
  client: SupabaseClient;
  student: boolean;
}) {
  const [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [passwordMode, setPasswordMode] = useState(false),
    [msg, setMsg] = useState(""),
    [sending, setSending] = useState(false);
  useEffect(() => {
    fetch("/api/login-options")
      .then((r) => r.json())
      .then((r) => setPasswordMode(!!r.password))
      .catch(() => {});
  }, []);
  return (
    <main className="login">
      <form
        className="panel login-card"
        onSubmit={async (e) => {
          e.preventDefault();
          setSending(true);
          try {
            if (passwordMode) {
              const { error } = await client.auth.signInWithPassword({
                email,
                password,
              });
              if (error) setMsg("อีเมลหรือรหัสผ่านไม่ถูกต้อง");
              return;
            }
            const { error } = await client.auth.signInWithOtp({
              email,
              options: {
                shouldCreateUser: false,
                emailRedirectTo:
                  location.origin + (student ? "/student" : "/classroom"),
              },
            });
            setMsg(
              error
                ? "ส่งลิงก์ไม่สำเร็จ กรุณาตรวจสอบอีเมลหรือสอบถามผู้ดูแลระบบ"
                : "ตรวจสอบลิงก์เข้าสู่ระบบในอีเมลของคุณ",
            );
          } catch {
            setMsg("เชื่อมต่อไม่ได้ กรุณาลองอีกครั้ง");
          } finally {
            setSending(false);
          }
        }}
      >
        <Logo />
        <h1>{student ? "เข้าสู่ระบบนักเรียน" : "เข้าสู่ IS Classroom"}</h1>
        <p>
          {passwordMode
            ? "ใช้อีเมลและรหัสผ่านของบัญชีโรงเรียน"
            : "ใช้อีเมลที่โรงเรียนเชิญเพื่อรับลิงก์เข้าสู่ระบบ"}
        </p>
        <label>
          อีเมล
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            autoComplete="email"
          />
        </label>
        {passwordMode && (
          <label>
            รหัสผ่าน
            <input
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
        )}
        <button className="btn primary" disabled={sending}>
          {sending
            ? "กำลังดำเนินการ…"
            : passwordMode
              ? "เข้าสู่ระบบ"
              : "รับลิงก์เข้าสู่ระบบ"}
        </button>
        {msg && <p role="status">{msg}</p>}
      </form>
    </main>
  );
}
