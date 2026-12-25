import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

/** The live Supabase project. Demo and phone code must never name it. */
const LIVE_REF = "jtrazntehcwbwhlwanki";
const SRC = fileURLToPath(new URL("..", import.meta.url));

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...sourceFiles(path));
    } else if (/\.(ts|tsx)$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name)) {
      out.push(path);
    }
  }
  return out;
}

describe("demo data isolation", () => {
  it("app source never points at the live Supabase project", () => {
    const hits = sourceFiles(SRC)
      .filter((file) => readFileSync(file, "utf8").includes(LIVE_REF))
      .map((file) => file.slice(SRC.length + 1));
    expect(hits).toEqual([]);
  });

  it("the phone demo repository never imports the cloud client", () => {
    const local = readFileSync(join(SRC, "data/local.ts"), "utf8");
    expect(local).not.toMatch(/lib\/supabase|getSupabase/);
  });
});
