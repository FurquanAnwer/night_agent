import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
export const RUNS = join(process.cwd(), 'runs');
export function ensure() { mkdirSync(RUNS, { recursive: true }); }
export function atomic(file, value) {
  ensure();
  writeFileSync(`${file}.tmp`, JSON.stringify(value, null, 2));
  renameSync(`${file}.tmp`, file);
}
export function record(event) {
  ensure();
  appendFileSync(join(RUNS, 'events.jsonl'), JSON.stringify({ at: new Date().toISOString(), ...event }) + '\n');
}
export function readJson(file, fallback = null) { return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : fallback; }
export function reports() {
  ensure();
  return readdirSync(RUNS).filter(name => /^report-[0-9]+\.json$/.test(name)).map(name => readJson(join(RUNS, name))).sort((a, b) => b.finishedAt.localeCompare(a.finishedAt));
}
