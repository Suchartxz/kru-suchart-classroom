import { sitePath } from "@/lib/site-path";
import type { Metadata } from "next";
import "@fontsource-variable/noto-sans-thai";
import "./globals.css";
import "./student.css";
export const metadata: Metadata = {
  icons: { icon: sitePath("/favicon.svg") },
  title: "IS Classroom | ห้องเรียนอิสระศึกษา",
  description: "ระบบจัดการรายวิชา IS สำหรับครูและนักเรียน",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="th">
      <body>{children}</body>
    </html>
  );
}
