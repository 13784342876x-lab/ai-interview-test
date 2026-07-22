import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import path from "node:path";

const nextCli = path.join(process.cwd(), "node_modules", "next", "dist", "bin", "next");
const baseUrl = "http://127.0.0.1:3100";

function pause(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForServer(child: ChildProcess, readLogs: () => string) {
  const deadline = Date.now() + 120_000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error(`E2E 服务提前退出（${child.exitCode}）：\n${readLogs()}`);
    try {
      const response = await fetch(baseUrl);
      if (response.ok) return;
    } catch {
      // 服务尚未监听，继续等待。
    }
    await pause(300);
  }
  throw new Error(`等待 E2E 服务启动超时：\n${readLogs()}`);
}

function stopProcessTree(child: ChildProcess) {
  if (!child.pid || child.exitCode !== null) return;
  if (process.platform === "win32") {
    spawnSync("taskkill.exe", ["/pid", String(child.pid), "/T", "/F"], {
      stdio: "ignore",
      shell: false,
      windowsHide: true,
    });
  } else {
    try {
      process.kill(-child.pid, "SIGTERM");
    } catch {
      child.kill("SIGTERM");
    }
  }
}

export default async function globalSetup() {
  let logs = "";
  const appendLog = (chunk: Buffer) => {
    logs = `${logs}${chunk.toString("utf8")}`.slice(-20_000);
  };
  const child = spawn(process.execPath, [nextCli, "dev", "-p", "3100"], {
    cwd: process.cwd(),
    detached: process.platform !== "win32",
    env: {
      ...process.env,
      DATABASE_URL: "file:./netlify-e2e.db",
      ADMIN_PASSWORD: "E2E-Admin-Password!",
      SESSION_SECRET: "e2e-session-secret-at-least-thirty-two-characters",
      EXAM_CODE: "AI2026",
    },
    stdio: ["ignore", "pipe", "pipe"],
    shell: false,
    windowsHide: true,
  });
  child.stdout?.on("data", appendLog);
  child.stderr?.on("data", appendLog);

  try {
    await waitForServer(child, () => logs);
  } catch (error) {
    stopProcessTree(child);
    throw error;
  }

  return async () => {
    stopProcessTree(child);
    await Promise.race([
      new Promise<void>((resolve) => {
        if (child.exitCode !== null) resolve();
        else child.once("exit", () => resolve());
      }),
      pause(5_000).then(() => undefined),
    ]);
  };
}
