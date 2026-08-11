import path from "node:path";
import fs from "node:fs";

// bodies.json lives one level above the dashboard, next to triage.json.
// It is written by a background job and grows over time, so reads must pick
// up new entries. Built at runtime so the bundler's file tracer doesn't try
// to vacuum up the parent project.
const DASHBOARD_ROOT = process.cwd();
const BODIES_PATH =
  process.env.BODIES_JSON_PATH ??
  path.resolve(DASHBOARD_ROOT, "..", ["bodies", "json"].join("."));

export interface MessageBody {
  text: string;
  html: string;
}

type BodiesFile = Record<string, Partial<MessageBody>>;

// Cache keyed by file signature (mtimeMs + size). When the job appends new
// entries the signature changes and we re-read. As a safety net, a lookup miss
// also forces a re-read in case a write didn't bump mtime granularity.
interface Cache {
  signature: string;
  data: BodiesFile;
}
let _cache: Cache | null = null;

function fileSignature(): string | null {
  try {
    const st = fs.statSync(BODIES_PATH);
    return `${st.mtimeMs}:${st.size}`;
  } catch {
    return null;
  }
}

function load(force: boolean): BodiesFile {
  const sig = fileSignature();
  if (sig === null) return {};
  if (!force && _cache && _cache.signature === sig) {
    return _cache.data;
  }
  try {
    const raw = fs.readFileSync(BODIES_PATH, "utf8");
    const parsed: unknown = JSON.parse(raw);
    const data: BodiesFile =
      parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? (parsed as BodiesFile)
        : {};
    _cache = { signature: sig, data };
    return data;
  } catch {
    // Malformed/partial write mid-job: fall back to last good cache, else empty.
    return _cache?.data ?? {};
  }
}

/**
 * Look up a body by item id. Returns null if the id isn't present.
 * Re-reads the file when the signature changed, and forces a fresh read on a
 * miss so a just-appended entry is picked up.
 */
export function getBody(id: string): Partial<MessageBody> | null {
  let data = load(false);
  if (!Object.prototype.hasOwnProperty.call(data, id)) {
    // Possible the job just added it; re-read once before giving up.
    data = load(true);
    if (!Object.prototype.hasOwnProperty.call(data, id)) return null;
  }
  const entry = data[id];
  return entry && typeof entry === "object" ? entry : { text: "", html: "" };
}
