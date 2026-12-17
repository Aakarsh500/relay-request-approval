import { it, expect, vi, afterAll, beforeEach } from "vitest";
import { POST as session } from "@/app/api/session/route";
import { POST as create, GET as list } from "@/app/api/requests/route";
import { PATCH as update, GET as read } from "@/app/api/requests/[id]/route";
import { POST as check } from "@/app/api/check/route";
import { store } from "@/lib/store";

// Use the real SQLite implementation and route handlers, isolating only Next's cookie jar and the database file.
const jar = vi.hoisted(() => new Map<string, string>());
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (key: string) => ({ value: jar.get(key) }),
    set: (key: string, v: string) => jar.set(key, v),
  }),
}));
vi.mock("@/lib/store", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/store")>();
  const db = original.openStore(":memory:");
  return { ...original, store: () => db };
});
beforeEach(() => jar.clear());
afterAll(() => store().close());
const req = (body: unknown) =>
  new Request("http://localhost/api/requests", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
const data = {
  title: "Design files",
  description: "Edit access to create prototypes",
};
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
it("requires a session and rejects forged or missing fields", async () => {
  expect((await list()).status).toBe(401);
  await session(req({}));
  for (const input of [
    { ...data, role: "Reviewer" },
    { ...data, status: "Approved" },
    { title: "Only title" },
  ]) {
    const res = await create(req(input));
    expect(res.status).toBe(422);
    expect((await res.json()).error.code).toBe("INVALID_INPUT");
  }
  expect((await read(req({}), ctx("no-such-item"))).status).toBe(404);
});
it("enforces ownership and permissions on direct HTTP requests", async () => {
  await session(req({ id: "alex" }));
  const created = await create(req(data));
  expect(created.status).toBe(201);
  const item = await created.json();
  const change = (action: string, version: number) =>
    update(req({ action, version }), ctx(item.id));
  await session(req({ id: "maya" }));
  expect((await read(req({}), ctx(item.id))).status).toBe(403);
  expect((await create(req(data))).status).toBe(403);
  expect((await check(req(data))).status).toBe(403);
  await session(req({ id: "alex" }));
  expect((await change("submit", 1)).status).toBe(200);
  expect((await change("approve", 2)).status).toBe(403);
  expect((await change("submit", 2)).status).toBe(409);
  await session(req({ id: "maya" }));
  expect((await change("reject", 2)).status).toBe(200);
  const response = await change("approve", 3);
  expect(response.status).toBe(409);
  expect((await response.json()).error.code).toBe("INVALID_TRANSITION");
  const final = await read(req({}), ctx(item.id));
  expect((await final.json()).status).toBe("Rejected");
});
