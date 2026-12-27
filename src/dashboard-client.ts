import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { basename } from "node:path";

// A paired laptop always runs control commands against the worker's database.
// Forward only known entry points, before importing any stateful modules.
function configuredHost() {
  try {
    const host = readFileSync("dashboard.local", "utf8").trim();
    if (!/^[a-zA-Z0-9_][a-zA-Z0-9_.@-]*$/.test(host)) throw Error("Invalid dashboard.local SSH host");
    return host;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
    throw error;
  }
}

const host = configuredHost();
if (host) {
  const script = basename(process.argv[1]);
  const args = process.argv.slice(2);
  const interactive = ["monitor.js", "messages.js", "composer.js"].includes(script);
  const allowed = interactive || ["manage-mappings.js", "preview.js"].includes(script) ||
    (script === "whatsapp-pair.js" && args.includes("--groups")) ||
    (script === "worker.js" && !args.includes("--live"));
  if (!allowed || args.some(arg => !/^[a-zA-Z0-9_:-]+$/.test(arg))) {
    console.error("This laptop is linked to a server. Use the dashboard or a supported management command.");
    process.exit(1);
  }
  const command = [
    'cd "$HOME/teaching-reminders" && test ! -e dashboard.local &&',
    'exec "$HOME/.local/opt/node-v22.22.1-linux-x64/bin/node"',
    '--disable-warning=ExperimentalWarning', "dist/" + script, ...args,
  ].join(" ");
  const result = spawnSync("ssh", [
    interactive ? "-tt" : "-T", "-o", "BatchMode=yes", "-o", "StrictHostKeyChecking=yes",
    "-o", "ConnectTimeout=8", "-o", "ServerAliveInterval=5", "-o", "ServerAliveCountMax=2",
    host, command,
  ], {stdio: "inherit"});
  if (result.status !== 0) {
    console.error("Server command interrupted. Reconnect and verify any pending change before retrying.");
  }
  process.exit(result.status ?? 1);
}
