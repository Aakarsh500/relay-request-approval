import { createHash } from "node:crypto";
import { AsyncLocalStorage } from "node:async_hooks";
import { model } from "./gemini";
import type { Advice } from "./model";
import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { type User, type Item, type Draft, type Change, latest } from "./model";
import { createDraft, applyChange, visible, Problem } from "./workflow";
import { seed } from "./seed";

type CheckInput = Pick<Item, "createdBy" | "title" | "description">;
function fingerprint(input: CheckInput) {
  return createHash("sha256")
    .update(
      JSON.stringify([
        model,
        2,
        input.createdBy,
        input.title,
        input.description,
      ]),
    )
    .digest("hex");
}
export type Workspace = {
  started: number;
  changes: Item[];
  session?: { token: string; user: string; expires: number };
};
export type Assessments = { digest: string; result: string }[];

export function openStore(
  filename: string,
  workspace?: Workspace,
  cached: Assessments = [],
) {
  const db = new DatabaseSync(filename);
  db.exec(
    "PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS requests(id TEXT PRIMARY KEY, data TEXT NOT NULL); CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, user TEXT NOT NULL, expires INTEGER NOT NULL)",
  );
  db.exec(
    "CREATE TABLE IF NOT EXISTS assessments (digest TEXT PRIMARY KEY, result TEXT NOT NULL)",
  );
  const findAdvice = db.prepare(
    "SELECT result FROM assessments WHERE digest=?",
  );
  function advice(input: CheckInput): Advice | undefined {
    const row = findAdvice.get(fingerprint(input));
    return row ? JSON.parse(String(row.result)) : undefined;
  }
  function withAdvice(item: Item): Item {
    return { ...item, advice: advice(item) };
  }
  function transaction<T>(run: () => T) {
    db.exec("BEGIN IMMEDIATE");
    try {
      const result = run();
      db.exec("COMMIT");
      return result;
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }
  const changes = new Map<string, Item>();
  function save(item: Item, track = true) {
    db.prepare("INSERT OR REPLACE INTO requests VALUES (?,?)").run(
      item.id,
      JSON.stringify(item),
    );
    if (workspace && track) changes.set(item.id, item);
    return withAdvice(item);
  }
  const nextId = () =>
    Number(
      db
        .prepare(
          "SELECT COALESCE(MAX(CAST(substr(id,5) AS INTEGER)),0)+1 AS n FROM requests",
        )
        .get()?.n,
    );
  transaction(() => {
    for (const { digest, result } of cached) {
      db.prepare("INSERT INTO assessments VALUES (?,?)").run(digest, result);
    }
    if (nextId() === 1)
      seed(workspace?.started ?? Date.now()).forEach((item) =>
        save(item, false),
      );
    workspace?.changes.forEach((item) => save(item));
    if (workspace?.session) {
      const { token, user, expires } = workspace.session;
      db.prepare("INSERT INTO sessions VALUES (?,?,?)").run(
        token,
        user,
        expires,
      );
    }
  });
  function read(id: string) {
    const row = db.prepare("SELECT data FROM requests WHERE id=?").get(id);
    if (!row) throw new Problem(404, "NOT_FOUND", "Request not found.");
    return JSON.parse(String(row.data)) as Item;
  }
  return {
    recentChecks() {
      return db
        .prepare(
          "SELECT digest,result FROM assessments ORDER BY rowid DESC LIMIT 24",
        )
        .all()
        .reverse() as Assessments;
    },
    snapshot(): Workspace {
      if (!workspace) throw new Error("Only demo workspaces have snapshots");
      const session = db
        .prepare(
          "SELECT token,user,expires FROM sessions ORDER BY rowid DESC LIMIT 1",
        )
        .get() as Workspace["session"];
      return {
        started: workspace.started,
        changes: [...changes.values()],
        session,
      };
    },
    advice,
    remember(input: CheckInput, value: Advice) {
      db.prepare("INSERT OR REPLACE INTO assessments VALUES (?,?)").run(
        fingerprint(input),
        JSON.stringify(value),
      );
    },
    close: () => db.close(),
    session(token: string) {
      return db
        .prepare("SELECT user FROM sessions WHERE token=? AND expires>?")
        .get(token, Date.now())?.user;
    },
    login(id: string, old: string) {
      const token = crypto.randomUUID();
      transaction(() => {
        db.prepare("DELETE FROM sessions WHERE token=? OR expires<=?").run(
          old,
          Date.now(),
        );
        db.prepare("INSERT INTO sessions VALUES (?,?,?)").run(
          token,
          id,
          Date.now() + 86400000,
        );
      });
      return token;
    },
    list(actor: User) {
      return db
        .prepare("SELECT data FROM requests")
        .all()
        .map((row) => JSON.parse(String(row.data)) as Item)
        .filter((item) => visible(actor, item))
        .map(withAdvice)
        .sort((a, b) => latest(b).at - latest(a).at);
    },
    get(actor: User, id: string) {
      const item = read(id);
      if (!visible(actor, item))
        throw new Problem(403, "FORBIDDEN", "You cannot view this request.");
      return withAdvice(item);
    },
    create(actor: User, data: Draft) {
      return transaction(() =>
        save(createDraft(actor, data, "REQ-" + nextId())),
      );
    },
    change(actor: User, id: string, change: Change) {
      return transaction(() => save(applyChange(actor, read(id), change)));
    },
  };
}
let instance: ReturnType<typeof openStore> | undefined;
export const requestStore = new AsyncLocalStorage<
  ReturnType<typeof openStore>
>();
export function store() {
  const scoped = requestStore.getStore();
  if (scoped) return scoped;
  if (!instance) {
    mkdirSync(".data", { recursive: true });
    instance = openStore(".data/relay.sqlite");
  }
  return instance;
}
