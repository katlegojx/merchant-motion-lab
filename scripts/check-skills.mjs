#!/usr/bin/env node
// Check that skills-lock.json, .agents/skills and .claude/skills agree.
// Uses Node built-ins only. No npm install.

import { lstat, readFile, readdir, readlink, realpath, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const problems = [];
const counts = { locked: 0, agents: 0, claude: 0 };

const LOCK = "skills-lock.json";
const AGENTS_DIR = ".agents/skills";
const CLAUDE_DIR = ".claude/skills";
const REQUIRED_FIELDS = ["skillPath", "source", "commit", "computedHash"];

function fail(message) {
  problems.push(message);
}

// Read the top-level keys of the YAML frontmatter block in a SKILL.md file.
// Supports plain values, quoted values and folded/literal block scalars.
function parseFrontmatter(text) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(text);
  if (!match) return null;
  const data = {};
  const lines = match[1].split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const kv = /^([A-Za-z0-9_-]+):(.*)$/.exec(lines[i]);
    if (!kv) continue;
    const key = kv[1];
    let raw = kv[2].trim();
    if (/^[>|][+-]?$/.test(raw)) {
      const block = [];
      while (i + 1 < lines.length && (/^\s/.test(lines[i + 1]) || lines[i + 1].trim() === "")) {
        block.push(lines[++i].trim());
      }
      data[key] = raw.startsWith(">")
        ? block.join(" ").replace(/\s+/g, " ").trim()
        : block.join("\n").trim();
    } else {
      if (
        raw.length >= 2 &&
        ((raw.startsWith('"') && raw.endsWith('"')) || (raw.startsWith("'") && raw.endsWith("'")))
      ) {
        raw = raw.slice(1, -1);
      }
      data[key] = raw.trim();
    }
  }
  return data;
}

async function checkSkillFile(name) {
  const rel = `${AGENTS_DIR}/${name}/SKILL.md`;
  let text;
  try {
    text = await readFile(path.join(root, rel), "utf8");
  } catch {
    fail(`Locked skill "${name}" has no ${rel}`);
    return;
  }
  const fm = parseFrontmatter(text);
  if (!fm) {
    fail(`${rel} has no frontmatter (needed for name and description)`);
    return;
  }
  const fmName = typeof fm.name === "string" ? fm.name.trim() : "";
  if (!fmName) {
    fail(`${rel} frontmatter has no name`);
  } else if (fmName !== name) {
    fail(`${rel} frontmatter name "${fmName}" does not match folder name "${name}"`);
  }
  const fmDescription = typeof fm.description === "string" ? fm.description.trim() : "";
  if (!fmDescription) {
    fail(`${rel} frontmatter has an empty description`);
  }
}

async function checkClaudeLink(name) {
  const rel = `${CLAUDE_DIR}/${name}`;
  const abs = path.join(root, rel);
  const expected = `../../.agents/skills/${name}`;
  let st;
  try {
    st = await lstat(abs);
  } catch {
    return; // Missing links for locked skills are reported by the caller.
  }
  if (!st.isSymbolicLink()) {
    fail(`${rel} is not a symlink (expected -> ${expected})`);
    return;
  }
  const target = await readlink(abs);
  if (target !== expected) {
    fail(`${rel} points to "${target}", expected "${expected}"`);
  }
  try {
    await realpath(abs);
  } catch {
    fail(`${rel} target does not resolve (-> ${target})`);
    return;
  }
  let targetStat;
  try {
    targetStat = await stat(abs);
  } catch {
    targetStat = null;
  }
  if (!targetStat || !targetStat.isDirectory()) {
    fail(`${rel} target is not a folder (-> ${target})`);
  }
}

async function check() {
  // 1. Lock file must exist and parse.
  let lockText;
  try {
    lockText = await readFile(path.join(root, LOCK), "utf8");
  } catch (error) {
    fail(`${LOCK} cannot be read: ${error.message}`);
    return;
  }
  let lock;
  try {
    lock = JSON.parse(lockText);
  } catch (error) {
    fail(`${LOCK} does not parse as JSON: ${error.message}`);
    return;
  }
  const skills = lock && typeof lock === "object" ? lock.skills : undefined;
  if (!skills || typeof skills !== "object" || Array.isArray(skills)) {
    fail(`${LOCK} has no "skills" object`);
    return;
  }
  const lockedNames = Object.keys(skills);
  counts.locked = lockedNames.length;

  // 2. Each lock entry needs its four fields.
  for (const name of lockedNames) {
    const entry = skills[name];
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      fail(`${LOCK} entry "${name}" is not an object`);
      continue;
    }
    for (const field of REQUIRED_FIELDS) {
      const value = entry[field];
      if (typeof value !== "string" || value.trim() === "") {
        fail(`${LOCK} entry "${name}" misses "${field}"`);
      }
    }
  }

  // 3. Each locked skill needs a valid .agents/skills/<name>/SKILL.md.
  for (const name of lockedNames) {
    await checkSkillFile(name);
  }
  // 4. Each .agents/skills folder must be in the lock.
  let agentFolders = [];
  try {
    const entries = await readdir(path.join(root, AGENTS_DIR), { withFileTypes: true });
    agentFolders = entries
      .filter((entry) => entry.isDirectory() || entry.isSymbolicLink())
      .map((entry) => entry.name);
  } catch {
    // A missing folder is reported per locked skill above.
  }
  counts.agents = agentFolders.length;
  const lockedSet = new Set(lockedNames);
  for (const folder of agentFolders) {
    if (!lockedSet.has(folder)) {
      fail(`Orphan folder ${AGENTS_DIR}/${folder} is not in ${LOCK}`);
    }
  }

  // 5. Each locked skill needs a .claude/skills symlink, and each entry in
  // .claude/skills must be a symlink to ../../.agents/skills/<name>.
  let claudeEntries = [];
  try {
    claudeEntries = await readdir(path.join(root, CLAUDE_DIR));
  } catch {
    // Missing links are reported per locked skill below.
  }
  counts.claude = claudeEntries.length;
  const claudeSet = new Set(claudeEntries);
  for (const name of lockedNames) {
    if (!claudeSet.has(name)) {
      fail(`Locked skill "${name}" has no ${CLAUDE_DIR}/${name} symlink`);
    }
  }
  const linkNames = [...new Set([...lockedNames, ...claudeEntries])].sort();
  for (const name of linkNames) {
    await checkClaudeLink(name);
  }

}

function report() {
  const summary = `${counts.locked} locked skill(s), ${counts.agents} agent skill folder(s), ${counts.claude} claude symlink(s)`;
  if (problems.length > 0) {
    for (const problem of problems) {
      console.error(`FAIL: ${problem}`);
    }
    console.error(`skills check failed: ${problems.length} problem(s) (${summary})`);
    process.exitCode = 1;
  } else {
    console.log(`skills check passed: ${summary}`);
    process.exitCode = 0;
  }
}

async function main() {
  try {
    await check();
  } catch (error) {
    fail(`Unexpected error: ${error.message}`);
  }
  report();
}

await main();
