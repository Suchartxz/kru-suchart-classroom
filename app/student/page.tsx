import ClassroomApp from "@/components/ClassroomApp";
import PortalEntry from "@/components/PortalEntry";
import { pagesBase } from "@/lib/site-path";
export default function Page() {
  return pagesBase ? <PortalEntry role="student" /> : <ClassroomApp entry="student" />;
}
