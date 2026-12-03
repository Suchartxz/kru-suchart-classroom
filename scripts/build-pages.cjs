// Build the public login entry from frontend sources only, separate from the local server.
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const root = path.resolve(__dirname, "..");
const builds = path.join(root, ".tools");
fs.mkdirSync(builds, { recursive: true });
const project = fs.mkdtempSync(path.join(builds, "pages-"));
for (const name of ["app", "components", "lib", "public", "package.json", "next.config.mjs", "tsconfig.json", "tailwind.config.ts", "postcss.config.mjs"]) {
  fs.cpSync(path.join(root, name), path.join(project, name), {
    recursive: true,
    filter: (source) => !["app/api", "lib/local-school.ts", "lib/local-store.cjs", "lib/server.ts", "lib/student-auth.ts", "lib/demo.ts"].includes(path.relative(root, source).split(path.sep).join("/")),
  });
}
fs.symlinkSync(path.join(root, "node_modules"), path.join(project, "node_modules"), "junction");
const build = spawnSync(process.execPath, [require.resolve("next/dist/bin/next"), "build", "--webpack"], {
  cwd: project, stdio: "inherit",
  env: { ...process.env, NEXT_PUBLIC_PAGES_BASE: "/kru-suchart-classroom", NEXT_PUBLIC_SCHOOL_URL: process.env.NEXT_PUBLIC_SCHOOL_URL || "https://kru-suchart-classroom.vercel.app", NEXT_PUBLIC_SUPABASE_URL: "", NEXT_PUBLIC_SUPABASE_ANON_KEY: "", NEXT_TELEMETRY_DISABLED: "1" },
});
if (build.error) throw build.error;
if (build.status !== 0) process.exit(build.status || 1);
fs.writeFileSync(path.join(project, "out", ".nojekyll"), "");
console.log(path.join(project, "out"));
