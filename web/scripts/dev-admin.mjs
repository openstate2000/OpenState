// Starts the admin dashboard locally on 127.0.0.1:3001 (ADMIN_MODE=1), next to the public dev server.
import { spawn } from "node:child_process";

const child = spawn("npx", ["next", "dev", "--hostname", "127.0.0.1", "--port", "3001"], {
  stdio: "inherit",
  shell: process.platform === "win32",
  env: { ...process.env, ADMIN_MODE: "1" },
});
child.on("exit", (code) => process.exit(code ?? 0));
