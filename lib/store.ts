import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { type User, type Item, type Draft, type Change, latest } from "./model";
import { createDraft, applyChange, visible, Problem } from "./workflow";
import { seed } from "./seed";

export function openStore(filename: string) {
  const db = new DatabaseSync(filename);
  db.exec(
    "PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS requests(id TEXT PRIMARY KEY, data TEXT NOT NULL); CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, user TEXT NOT NULL, expires INTEGER NOT NULL)",
  );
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
  function save(item: Item) {
    db.prepare("INSERT OR REPLACE INTO requests VALUES (?,?)").run(
      item.id,
      JSON.stringify(item),
    );
    return item;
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
    if (nextId() === 1) seed(Date.now()).forEach(save);
  });
  function read(id: string) {
    const row = db.prepare("SELECT data FROM requests WHERE id=?").get(id);
    if (!row) throw new Problem(404, "NOT_FOUND", "Request not found.");
    return JSON.parse(String(row.data)) as Item;
  }
  return {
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
        .sort((a, b) => latest(b).at - latest(a).at);
    },
    get(actor: User, id: string) {
      const item = read(id);
      if (!visible(actor, item))
        throw new Problem(403, "FORBIDDEN", "You cannot view this request.");
      return item;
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
export function store() {
  if (!instance) {
    mkdirSync(".data", { recursive: true });
    instance = openStore(".data/relay.sqlite");
  }
  return instance;
}
