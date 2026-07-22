import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const prohibitedDashes = [String.fromCodePoint(0x2013), String.fromCodePoint(0x2014)];
const coauthorTrailer = new RegExp(`^${["Co", "authored"].join("-")}-by:`, "im");

function trackedFiles(): string[] {
  return execFileSync("git", ["ls-files", "-z"], { encoding: "utf8" })
    .split("\0")
    .filter(Boolean);
}

describe("repository writing policy", () => {
  it("does not use prohibited dash characters in tracked files", () => {
    const violations = trackedFiles().filter((path) => {
      const content = readFileSync(path, "utf8");
      return prohibitedDashes.some((dash) => content.includes(dash));
    });

    expect(violations).toEqual([]);
  });

  it("does not use coauthor trailers in tracked files or commit messages", () => {
    const fileViolations = trackedFiles().filter((path) =>
      coauthorTrailer.test(readFileSync(path, "utf8")),
    );
    const commitMessages = execFileSync("git", ["log", "--format=%B"], { encoding: "utf8" });

    expect(fileViolations).toEqual([]);
    expect(commitMessages).not.toMatch(coauthorTrailer);
  });
});
