"use client";
import { createContext, useContext } from "react";
import {
  active,
  targets,
  status,
  submissionFor,
  latestGrade,
  type Actor,
  type DB,
  type Item,
  type Command,
} from "./model";
export type Popup = {
  kind: string;
  item?: Item;
  table?: string;
  ids?: string[];
  preset?: string;
};
export type Workspace = {
  db: DB;
  actor: Actor;
  demo: boolean;
  local: boolean;
  year: string;
  term: string;
  setYear: (id: string) => void;
  setTerm: (id: string) => void;
  page: string;
  go: (p: string) => void;
  open: (p: Popup) => void;
  close: () => void;
  run: (c: Command, quiet?: boolean) => Promise<any>;
  notify: (s: string, error?: boolean) => void;
  busy: boolean;
  refresh: () => Promise<void>;
  token: () => Promise<string>;
  logout: () => Promise<void>;
};
export const Context = createContext<Workspace | null>(null);
export function useWork() {
  return useContext(Context)!;
}
export function termData(db: DB, term: string) {
  const rooms = active(db.classrooms).filter(
      (r) => r.term === term && !r.archived,
    ),
    ids = new Set(rooms.map((r) => r.id));
  const enroll = active(db.student_enrollments).filter(
    (e) => e.term === term && ids.has(e.room),
  );
  const tasks = active(db.assignments).filter(
    (a) => a.term === term && targets(db, a.id).some((id) => ids.has(id)),
  );
  const posts = active(db.announcements)
    .filter((a) => a.term === term && ids.has(a.room))
    .sort(
      (a, b) =>
        Number(!!b.pinned) - Number(!!a.pinned) ||
        b.publish.localeCompare(a.publish),
    );
  const groups = active(db.research_groups).filter(
    (g) => g.term === term && ids.has(g.room),
  );
  return { rooms, enroll, tasks, posts, groups };
}
export function gradeRows(db: DB, term: string) {
  const { enroll, tasks } = termData(db, term);
  return tasks
    .filter((a) => !a.draft)
    .flatMap((a) =>
      enroll
        .filter(
          (e) =>
            targets(db, a.id).includes(e.room) || submissionFor(db, a.id, e.id),
        )
        .map((e) => {
          const sub = submissionFor(db, a.id, e.id),
            grade = sub && latestGrade(db, sub.id, e.id);
          return {
            id: a.id + e.id,
            task: a,
            e,
            sub,
            grade,
            state: status(db, a, e.id),
            version:
              sub &&
              db.submission_versions.find(
                (v) => v.submission === sub.id && v.version === sub.version,
              ),
          };
        }),
    );
}
export function roomName(db: DB, id: string) {
  return db.classrooms.find((r) => r.id === id)?.name || "—";
}
