import { GraduationCap, School } from "lucide-react";
import { pagesBase, sitePath } from "@/lib/site-path";

export default function PortalEntry({ role }: { role?: "student" | "school" }) {
  const schoolUrl = process.env.NEXT_PUBLIC_SCHOOL_URL;
  const origin = pagesBase ? schoolUrl || "http://127.0.0.1:3100" : "";
  const localOnly = !!pagesBase && !schoolUrl;
  return (
    <main className="school-login">
      <section className="auth-box">
        <div className="auth-banner">
          <span>
            <GraduationCap size={23} /> IS Classroom
          </span>
          <h1>ระบบห้องเรียน IS</h1>
          <p>รายวิชาการศึกษาค้นคว้าด้วยตนเอง</p>
          <img src={sitePath("/classroom-books.svg")} alt="" />
        </div>
        <div className="auth-form flow">
          <h2>
            เข้าสู่ระบบ
            {role === "student" ? "นักเรียน" : role === "school" ? "ครู" : ""}
          </h2>
          {localOnly && (
            <p>
              ขณะนี้โรงเรียนเปิดใช้บนเครื่องที่เก็บฐานข้อมูล
              ให้เปิดโปรแกรมห้องเรียนบนเครื่องนั้นก่อนเข้าสู่ระบบ
            </p>
          )}
          {role !== "student" && (
            <a className="btn primary" href={origin + "/classroom"}>
              <School size={18} /> เข้าสู่ระบบครู
            </a>
          )}
          {role !== "school" && (
            <a className="btn primary" href={origin + "/student"}>
              <GraduationCap size={18} /> เข้าสู่ระบบนักเรียน
            </a>
          )}
          {role && (
            <a className="sample-link" href={sitePath("/")}>
              เลือกประเภทบัญชี
            </a>
          )}
        </div>
      </section>
    </main>
  );
}
