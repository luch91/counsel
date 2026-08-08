import { spawn } from "node:child_process";
import { join } from "node:path";
import type { NlaCommand } from "./commands.js";

export interface CommandResult {
  exitCode: number;
  stdout: string;
  stderr: string;
}

export type CommandRunner = (command: NlaCommand) => Promise<CommandResult>;

export interface SpawnInvocation {
  executable: string;
  args: string[];
}

export function resolveSpawnInvocation(
  command: NlaCommand,
  platform = process.platform,
  environment: NodeJS.ProcessEnv = process.env,
): SpawnInvocation {
  if (platform !== "win32") return { executable: command.executable, args: command.args };
  const configuredEntry = environment.NLA_CLI_ENTRY;
  const appData = environment.APPDATA;
  if (!configuredEntry && !appData) {
    throw new Error("APPDATA is unavailable; set NLA_CLI_ENTRY to the installed NLA CLI index.js path.");
  }
  const entry = configuredEntry ?? join(appData!, "npm", "node_modules", "nla", "dist", "cli", "index.js");
  const directScripts: Record<string, string> = {
    "escrow:create": "create-escrow.js",
    "escrow:fulfill": "fulfill-escrow.js",
    "escrow:collect": "collect-escrow.js",
    "escrow:status": "status-escrow.js",
  };
  const directScript = directScripts[command.args[0] ?? ""];
  if (directScript) {
    const bun = environment.BUN_EXECUTABLE ?? join(appData!, "npm", "node_modules", "bun", "bin", "bun.exe");
    const script = join(entry, "..", "client", directScript);
    return { executable: bun, args: [script, ...command.args.slice(1)] };
  }
  return { executable: process.execPath, args: [entry, ...command.args] };
}

export function spawnProcessCommand(invocation: SpawnInvocation): Promise<CommandResult> {
  return new Promise((resolve, reject) => {
    const child = spawn(invocation.executable, invocation.args, {
      shell: false,
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
    });
    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk: string) => { stdout += chunk; });
    child.stderr.on("data", (chunk: string) => { stderr += chunk; });
    child.once("error", reject);
    child.once("close", (code) => resolve({ exitCode: code ?? -1, stdout, stderr }));
  });
}

export const spawnCommand: CommandRunner = (command) =>
  spawnProcessCommand(resolveSpawnInvocation(command));
