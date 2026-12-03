"use client";
import { sitePath } from "@/lib/site-path";
import { useEffect, useState } from "react";
import { GraduationCap, KeyRound, LogIn } from "lucide-react";
export function SchoolLogin({
  student,
  onLogin,
  cloud = false,
}: {
  student: boolean;
  cloud?: boolean;
  onLogin: (
    session?: { access_token: string; refresh_token: string },
    initial?: boolean,
  ) => Promise<void>;
}) {
  const [staffSetup, setActivate] = useState(false),
    [code, setCode] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const activate = !cloud && !student && staffSetup;
  useEffect(() => {
    function readSetupLink() {
      const fragment = new URLSearchParams(location.hash.slice(1));
      const initial = fragment.get("activate");
      if (initial) {
        if (!cloud && !student) {
          setCode(initial);
          setActivate(true);
        }
        history.replaceState(null, "", location.pathname + location.search);
      }
    }
    readSetupLink();
    window.addEventListener("hashchange", readSetupLink);
    return () => window.removeEventListener("hashchange", readSetupLink);
  }, [student, cloud]);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    if (!cloud && !student && !activate && data.get("password") === "1234") {
      setActivate(true);
      setError("");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const response = await fetch(
        cloud
          ? student
            ? "/api/student-login"
            : "/api/staff-login"
          : "/api/local-school?portal=" + (student ? "student" : "staff"),
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: activate ? "activate" : "login",
            login: data.get("login"),
            password: data.get("password"),
            code: activate ? code : undefined,
            name: data.get("name"),
          }),
        },
      );
      const result = await response.json();
      if (!response.ok) throw Error(result.error);
      await onLogin(
        result.session,
        student && data.get("password") === String(data.get("login")).trim(),
      );
    } catch (e) {
      setError((e as Error).message || "เชื่อมต่อห้องเรียนไม่ได้");
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="school-login">
      <section className="auth-box">
        <div className="auth-banner">
          <span>
            <GraduationCap size={23} /> IS Classroom
          </span>
          <h1>{student ? "ห้องเรียนของนักเรียน" : "ห้องเรียนสำหรับครู"}</h1>
          <p>
            {student
              ? "ส่งงาน ติดตามคะแนน และอ่านคำแนะนำของครู"
              : "จัดการรายชื่อนักเรียน งาน และคะแนนของห้องเรียน"}
          </p>
          <img src={sitePath("/classroom-books.svg")} alt="" />
        </div>
        <form className="auth-form flow" onSubmit={submit}>
          <h2>{activate ? "ยืนยันบัญชีครูผู้ดูแล" : "เข้าสู่ระบบ"}</h2>
          {activate && (
            <>
              <label>
                รหัสเปิดบัญชี
                <input
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  required
                  autoComplete="off"
                />
              </label>
              <small>
                เปิดไฟล์ setup-teacher.cmd บนเครื่องครูเพื่อรับรหัสตั้งค่า
              </small>
            </>
          )}
          {activate && !student && (
            <label>
              ชื่อที่แสดง
              <input
                name="name"
                maxLength={100}
                placeholder="กรอกเมื่อเปิดบัญชีครั้งแรก"
              />
            </label>
          )}
          <label>
            {student
              ? cloud
                ? "รหัสประจำตัวนักเรียน"
                : "รหัสนักเรียน"
              : "ชื่อบัญชีครู"}
            <input
              name="login"
              autoCapitalize="none"
              spellCheck={false}
              autoComplete="username"
              required
              maxLength={100}
            />
          </label>
          <label>
            {activate ? "รหัสผ่านเริ่มต้น" : "รหัสผ่าน"}
            <input
              name="password"
              type="password"
              required
              maxLength={200}
              key={activate ? "initial" : "personal"}
              defaultValue={activate ? "1234" : ""}
              readOnly={activate}
              autoComplete="current-password"
            />
          </label>
          {(student || activate) && (
            <small>
              {student
                ? "ครั้งแรกใช้รหัสประจำตัวนักเรียนเป็นทั้งชื่อผู้ใช้และรหัสผ่าน"
                : "รหัสเริ่มต้นคือ 1234"}{" "}
              หลังเข้าสู่ระบบ เปลี่ยนรหัสได้ที่เมนูบัญชีมุมขวาบน
            </small>
          )}
          {error && (
            <p className="alert" role="alert">
              {error}
            </p>
          )}
          <button className="btn primary" disabled={busy}>
            {activate ? <KeyRound size={18} /> : <LogIn size={18} />}{" "}
            {busy
              ? "กำลังตรวจสอบ…"
              : activate
                ? "ยืนยันและเข้าสู่ระบบ"
                : "เข้าสู่ระบบ"}
          </button>
          {!cloud && !student && (
            <button
              type="button"
              className="link"
              onClick={() => {
                setActivate(!activate);
                setError("");
              }}
            >
              {activate ? "กลับไปเข้าสู่ระบบ" : "ตั้งค่าบัญชีครูครั้งแรก"}
            </button>
          )}
          <a
            className="sample-link"
            href={sitePath(student ? "/classroom" : "/student")}
          >
            {student ? "เข้าสู่ระบบครู" : "เข้าสู่ระบบนักเรียน"}
          </a>
        </form>
      </section>
    </main>
  );
}
