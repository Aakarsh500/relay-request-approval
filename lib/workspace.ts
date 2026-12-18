import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  randomBytes,
} from "node:crypto";
import { deflateRawSync, inflateRawSync } from "node:zlib";
import { cookies } from "next/headers";
import {
  openStore,
  requestStore,
  type Workspace,
  type Assessments,
} from "./store";
import { Problem } from "./workflow";

const cookieName = "relay_demo_v1";
const checksCookie = "relay_checks_v1";
const day = 86400;

function restore<T>(value: string | undefined, key: Buffer): T | undefined {
  if (value) {
    try {
      const bytes = Buffer.from(value, "base64url");
      const decipher = createDecipheriv(
        "aes-256-gcm",
        key,
        bytes.subarray(0, 12),
      );
      decipher.setAuthTag(bytes.subarray(12, 28));
      const compressed = Buffer.concat([
        decipher.update(bytes.subarray(28)),
        decipher.final(),
      ]);
      const data = inflateRawSync(compressed, { maxOutputLength: 256 * 1024 });
      return JSON.parse(data.toString()) as T;
    } catch {
      // An invalid cookie or a rotated key starts a clean, isolated demo.
    }
  }
}

function seal(json: string, key: Buffer) {
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, nonce);
  const body = Buffer.concat([
    cipher.update(deflateRawSync(json)),
    cipher.final(),
  ]);
  const value = Buffer.concat([nonce, cipher.getAuthTag(), body]).toString(
    "base64url",
  );
  if (value.length > 3800 || Buffer.byteLength(json) > 256 * 1024)
    throw new Problem(
      413,
      "DEMO_FULL",
      "Demo storage is full. Shorten the description or try a fresh browser session.",
    );
  return value;
}

// Reuse the local workflow and SQLite transactions in ephemeral functions.
// Store checks separately so a slow model response cannot overwrite a newer edit.
export async function withWorkspace<T>(run: () => Promise<T>) {
  const secret = process.env.RELAY_DEMO_SECRET;
  if (!secret && !process.env.VERCEL) return run();
  if (!secret || !/^[a-f0-9]{64}$/i.test(secret))
    throw new Error("Missing demo configuration");
  const key = Buffer.from(secret, "hex");
  const jar = await cookies();
  const saved = restore<Workspace>(jar.get(cookieName)?.value, key);
  const original =
    saved && saved.started + day * 1000 > Date.now()
      ? saved
      : { started: Date.now(), changes: [] };
  const checksKey = createHmac("sha256", key)
    .update(checksCookie + ":" + original.started)
    .digest();
  const cached =
    restore<Assessments>(jar.get(checksCookie)?.value, checksKey) ?? [];
  const options = {
    httpOnly: true,
    secure: true,
    sameSite: "strict" as const,
    path: "/api",
    expires: new Date(original.started + day * 1000),
  };
  const db = openStore(":memory:", original, cached);
  try {
    const result = await requestStore.run(db, run);
    const updated = JSON.stringify(db.snapshot());
    if (updated !== JSON.stringify(original)) {
      jar.set(cookieName, seal(updated, key), options);
    }
    const checks = JSON.stringify(db.recentChecks());
    if (checks !== JSON.stringify(cached)) {
      jar.set(checksCookie, seal(checks, checksKey), options);
    }
    return result;
  } finally {
    db.close();
  }
}
