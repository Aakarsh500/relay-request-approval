import { it, expect, vi, afterEach, afterAll, beforeEach } from "vitest";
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
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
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
function mockGemini() {
  vi.stubEnv("GEMINI_API_KEY", "unit-test-secret");
  const mock = vi.fn().mockImplementation(async () =>
    Response.json({
      answers: {
        category: { type: "choice", choice: "Access", confidence: 0.93 },
        clear: { type: "noul", noul: 0.9 },
        reason: { type: "noul", noul: 0.96 },
        urgent: { type: "noul", noul: 0.3 },
      },
    }),
  );
  vi.stubGlobal("fetch", mock);
  return mock;
}
it("shares checked text with the reviewer without extra calls or workflow changes", async () => {
  const mock = mockGemini();
  const login = await session(req({ id: "alex" }));
  expect(JSON.stringify(await login.json())).not.toContain("unit-test-secret");
  const input = { ...data, title: "Shared cache test" };
  const advice = await (await check(req(input))).json();
  const item = await (await create(req(input))).json();
  expect(item.advice).toEqual(advice);
  const sent = await update(
    req({ action: "submit", version: 1 }),
    ctx(item.id),
  );
  expect(sent.status).toBe(200);
  await session(req({ id: "maya" }));
  const result = await check(req({ id: item.id, version: 2 }));
  expect(await result.json()).toEqual(advice);
  expect(mock).toHaveBeenCalledTimes(1);
  const saved = await (await read(req({}), ctx(item.id))).json();
  expect(saved.status).toBe("Submitted");
  expect(saved.history).toHaveLength(2);
  expect(saved.advice.clear).toBe(true);
});
it("ignores stale advice after an edit and prevents reviewers checking private drafts", async () => {
  const mock = mockGemini();
  await session(req({ id: "alex" }));
  const input = { ...data, title: "Edited example" };
  const { id } = await (await create(req(input))).json();
  const res = await check(req({ id, version: 1 }));
  expect(res.status).toBe(200);
  expect((await check(req({ id, version: 9 }))).status).toBe(409);
  const updated = await update(
    req({
      ...input,
      description: "A different purpose",
      action: "edit",
      version: 1,
    }),
    ctx(id),
  );
  expect((await updated.json()).advice).toBeUndefined();
  await session(req({ id: "maya" }));
  expect((await check(req({ id, version: 2 }))).status).toBe(403);
  expect(mock).toHaveBeenCalledTimes(1);
});
it("allows reviewer analysis only while submitted and never treats a suggestion as approval", async () => {
  const mock = mockGemini();
  await session(req({ id: "alex" }));
  const { id } = await (
    await create(req({ ...data, title: "Reviewer example" }))
  ).json();
  await update(req({ action: "submit", version: 1 }), ctx(id));
  await session(req({ id: "maya" }));
  const res = await check(req({ id, version: 2 }));
  expect(res.status).toBe(200);
  expect(
    (await update(req({ action: "approve", version: 2 }), ctx(id))).status,
  ).toBe(200);
  expect((await check(req({ id, version: 3 }))).status).toBe(409);
  expect(mock).toHaveBeenCalledTimes(1);
});
it("keeps the workflow available on quota failures", async () => {
  const mock = mockGemini();
  mock.mockResolvedValueOnce(new Response(null, { status: 429 }));
  await session(req({}));
  const input = { ...data, title: "Quota test" };
  expect((await check(req(input))).status).toBe(429);
  expect((await create(req(input))).status).toBe(201);
});
it("treats the template as disabled and never sends a placeholder credential", async () => {
  const mock = mockGemini();
  vi.stubEnv("GEMINI_API_KEY", "PASTE_YOUR_GOOGLE_AI_STUDIO_KEY_HERE");
  expect((await (await session(req({}))).json()).gemini).toBe(false);
  expect((await check(req({ ...data, title: "No credential" }))).status).toBe(
    503,
  );
  expect(mock).not.toHaveBeenCalled();
});
