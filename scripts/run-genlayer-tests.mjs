import { existsSync } from "node:fs";
import { spawnSync } from "node:child_process";

const virtualEnvironmentPython = process.platform === "win32"
  ? ".venv\\Scripts\\python.exe"
  : ".venv/bin/python";

const executable = process.env.COUNSEL_PYTHON
  ?? (existsSync(virtualEnvironmentPython)
    ? virtualEnvironmentPython
    : process.platform === "win32"
      ? "python"
      : "python3");

const result = spawnSync(
  executable,
  ["-m", "pytest", "tests/direct", "-q"],
  { stdio: "inherit", shell: false },
);

if (result.error) {
  console.error(`Failed to start GenLayer tests with ${executable}: ${result.error.message}`);
  process.exit(1);
}

process.exit(result.status ?? 1);
