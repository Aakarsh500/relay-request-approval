import { afterEach, expect, it, vi } from "vitest";
import { randomBytes } from "node:crypto";
import { POST as session } from "@/app/api/session/route";
import { POST as check } from "@/app/api/check/route";
import { POST as create, GET as list } from "@/app/api/requests/route";
import { PATCH as change } from "@/app/api/requests/[id]/route";
import type { Item } from "@/lib/model";

const jar = vi.hoisted(() => new Map<string, string>());
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => ({ value: jar.get(name) }),
    set: (name: string, value: string) => jar.set(name, value),
  }),
}));
const json = (body: unknown) =>
  new Request("https://example.org/api/session", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
async function start() {
  vi.stubEnv("RELAY_DEMO_SECRET", randomBytes(32).toString("hex"));
  expect((await session(json({}))).status).toBe(200);
}
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  jar.clear();
});
function fakeChecks() {
  vi.stubEnv("GEMINI_API_KEY", "test-only");
  const mock = vi.fn(async () =>
    Response.json({
      answers: {
        category: { type: "choice", choice: "Access", confidence: 0.95 },
        clear: { type: "noul", noul: 0.9 },
        reason: { type: "noul", noul: 0.85 },
        urgent: { type: "noul", noul: 0.1 },
      },
    }),
  );
  vi.stubGlobal("fetch", mock);
  return mock;
}
it("keeps live checks through saving, submitting and switching roles", async () => {
  const mock = fakeChecks();
  await start();
  const input = {
    title: "Dashboard access",
    description: "I need to verify the metrics.",
  };
  const before = jar.get("relay_demo_v1");
  const result = await (await check(json(input))).json();
  expect(result.category).toBe("Access");
  expect(jar.get("relay_demo_v1")).toBe(before);
  const draft = await (await create(json(input))).json();
  expect(draft.advice).toEqual(result);
  await change(json({ action: "submit", version: 1 }), {
    params: Promise.resolve({ id: draft.id }),
  });
  const reviewer = await (await session(json({ id: "maya" }))).json();
  expect(
    reviewer.items.find((item: Item) => item.id === draft.id).advice,
  ).toEqual(result);
  expect(
    await (await check(json({ id: draft.id, version: 2 }))).json(),
  ).toEqual(result);
  expect(mock).toHaveBeenCalledTimes(1);
});
it("throttles bursts while keeping cached advice available", async () => {
  const mock = fakeChecks();
  await start();
  const request = (n: number) => {
    const req = json({ title: "Test " + n, description: "Access request" });
    req.headers.set("x-vercel-forwarded-for", "192.0.2.9");
    return req;
  };
  for (let i = 0; i < 15; i++)
    expect((await check(request(i))).status).toBe(200);
  expect((await check(request(15))).status).toBe(429);
  expect((await check(request(0))).status).toBe(200);
  expect(mock).toHaveBeenCalledTimes(15);
});
it("keeps the workflow across functions, isolated from other browsers", async () => {
  await start();
  const draft = await (
    await create(json({ title: "Access", description: "For testing" }))
  ).json();
  const ctx = { params: Promise.resolve({ id: draft.id }) };
  const hasDraft = (item: Item) => item.id === draft.id;
  const reviewer = await (await session(json({ id: "maya" }))).json();
  expect(reviewer.items.some(hasDraft)).toBe(false);
  await session(json({ id: "alex" }));
  expect(
    (await change(json({ action: "submit", version: 1 }), ctx)).status,
  ).toBe(200);
  await session(json({ id: "maya" }));
  expect(
    (await change(json({ action: "approve", version: 2 }), ctx)).status,
  ).toBe(200);
  const creator = await (await session(json({ id: "alex" }))).json();
  expect(creator.items.find(hasDraft).status).toBe("Approved");
  jar.clear();
  const other = await (await session(json({}))).json();
  expect(other.items.some(hasDraft)).toBe(false);
});
it("discards tampered demo cookies and expired workspaces", async () => {
  await start();
  const saved = jar.get("relay_demo_v1")!;
  jar.set("relay_demo_v1", "abcd" + saved);
  expect((await list()).status).toBe(401);
  jar.set("relay_demo_v1", saved);
  const future = Date.now() + 86400001;
  const clock = vi.spyOn(Date, "now").mockReturnValue(future);
  try {
    expect((await list()).status).toBe(401);
  } finally {
    clock.mockRestore();
  }
});
it("rejects oversized changes without losing the existing workspace", async () => {
  await start();
  expect(
    (
      await create(
        json({
          title: "First draft",
          description: randomBytes(1300).toString("base64"),
        }),
      )
    ).status,
  ).toBe(201);
  const saved = jar.get("relay_demo_v1");
  const res = await create(
    json({
      title: "Large draft",
      description: randomBytes(2200).toString("base64"),
    }),
  );
  expect(res.status).toBe(413);
  expect(jar.get("relay_demo_v1")).toBe(saved);
  expect((await list()).status).toBe(200);
});
