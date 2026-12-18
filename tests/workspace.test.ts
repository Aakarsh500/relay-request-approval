import { afterEach, expect, it, vi } from "vitest";
import { randomBytes } from "node:crypto";
import { POST as session } from "@/app/api/session/route";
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
  jar.clear();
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
