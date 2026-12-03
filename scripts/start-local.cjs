const { spawn } = require("node:child_process");
const { existsSync } = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
const address = "http://127.0.0.1:3100";
async function ready() {
  try {
    const res = await fetch(address, { signal: AbortSignal.timeout(1200) });
    return res.ok && (await res.text()).includes("IS Classroom");
  } catch {
    return false;
  }
}
async function launch() {
  let child;
  if (!(await ready())) {
    const next = path.join(root, "node_modules", "next", "dist", "bin", "next");
    if (!existsSync(next))
      throw new Error("Please run npm ci in the project directory.");
    const built = existsSync(path.join(root, ".next", "BUILD_ID"));
    const args = [
      next,
      ...(built ? ["start"] : ["dev", "--webpack"]),
      "-H",
      "127.0.0.1",
      "-p",
      "3100",
    ];
    child = spawn(process.execPath, args, {
      cwd: root,
      stdio: "inherit",
      env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" },
    });
    child.once("exit", (code) => process.exit(code ?? 0));
    for (let attempt = 0; attempt < 90 && !(await ready()); attempt++)
      await new Promise((resolve) => setTimeout(resolve, 1000));
    if (!(await ready())) {
      child.kill();
      throw new Error("Could not start IS Classroom on port 3100.");
    }
  }
  const target = process.argv.includes("--teacher")
    ? address + require("../lib/local-store.cjs").setupAddress()
    : address;
  console.log("IS Classroom · " + address);
  if (process.platform === "win32")
    spawn("rundll32.exe", ["url.dll,FileProtocolHandler", target], {
      windowsHide: true,
      stdio: "ignore",
    }).unref();
}
launch().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
