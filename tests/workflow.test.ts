import { afterEach, describe, it, expect, vi } from "vitest";
import {
  actions,
  statuses,
  people,
  draftSchema,
  changeSchema,
} from "../lib/model";
import { createDraft, transition, applyChange } from "../lib/workflow";
import { openStore } from "../lib/store";
import { assess } from "../lib/gemini";
const [owner, reviewer] = people;
const data = draftSchema.parse({
  title: "Figma",
  description: "Editor access",
});
const draft = createDraft(owner, data, "REQ-test");
const allowed: Record<string, string> = {
  "Creator Draft submit": "Submitted",
  "Creator Draft cancel": "Cancelled",
  "Creator Submitted cancel": "Cancelled",
  "Reviewer Submitted approve": "Approved",
  "Reviewer Submitted reject": "Rejected",
};
describe("Workflow matrix", () => {
  for (const user of people)
    for (const status of statuses)
      for (const action of actions) {
        const name = [user.role, status, action].join(" ");
        it(name, () => {
          const run = () => transition(user, { ...draft, status }, action);
          if (allowed[name]) expect(run()).toBe(allowed[name]);
          else
            expect(run).toThrow(
              expect.objectContaining({
                status:
                  ["approve", "reject"].includes(action) ===
                  (user.role === "Reviewer")
                    ? 409
                    : 403,
              }),
            );
        });
      }
  it("blocks creation by reviewers and actions by other creators", () => {
    expect(() => createDraft(reviewer, data, "id")).toThrow();
    expect(() =>
      transition({ ...owner, id: "someone" }, draft, "submit"),
    ).toThrow();
    expect(() =>
      transition(
        { ...reviewer, id: owner.id },
        { ...draft, status: "Submitted" },
        "approve",
      ),
    ).toThrow();
  });
  it("only edits drafts and records the change", () => {
    const edited = applyChange(owner, draft, {
      ...data,
      title: "Updated",
      action: "edit",
      version: 1,
    });
    expect(edited.history).toHaveLength(2);
    const sent = applyChange(owner, edited, { action: "submit", version: 2 });
    expect(() =>
      applyChange(owner, sent, { ...data, action: "edit", version: 3 }),
    ).toThrow();
  });
  it("rejects blank or missing fields, forged ownership, role and status", () => {
    for (const input of [
      {},
      { ...data, title: " " },
      { ...data, description: "" },
      { ...data, createdBy: "maya" },
      { ...data, status: "Approved" },
      { ...data, role: "Reviewer" },
    ])
      expect(draftSchema.safeParse(input).success).toBe(false);
    expect(
      changeSchema.safeParse({
        action: "submit",
        version: 1,
        status: "Approved",
      }).success,
    ).toBe(false);
  });
  it("keeps drafts private and prevents a stale approval", () => {
    const db = openStore(":memory:");
    try {
      const item = db.create(owner, data);
      expect(item.status).toBe("Draft");
      expect(db.list(reviewer).some((i) => i.id === item.id)).toBe(false);
      expect(() => db.get(reviewer, item.id)).toThrow();
      db.change(owner, item.id, { action: "submit", version: 1 });
      expect(db.get(reviewer, item.id).status).toBe("Submitted");
      db.change(owner, item.id, { action: "cancel", version: 2 });
      expect(() =>
        db.change(reviewer, item.id, { action: "approve", version: 2 }),
      ).toThrow(expect.objectContaining({ code: "STALE_VERSION" }));
      expect(db.get(owner, item.id).history.map((e) => e.status)).toEqual([
        "Draft",
        "Submitted",
        "Cancelled",
      ]);
    } finally {
      db.close();
    }
  });
});
describe("Gemini Decision 2 checks", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("does not contact Google when disabled", async () => {
    const mock = vi.fn();
    vi.stubGlobal("fetch", mock);
    await expect(assess(data, undefined)).rejects.toMatchObject({
      status: 503,
    });
    expect(mock).not.toHaveBeenCalled();
  });
  it.each([0.3, 0.9])(
    "returns bounded advice for confidence %s",
    async (confidence) => {
      const mock = vi.fn().mockResolvedValue(
        Response.json({
          answers: {
            category: { type: "choice", choice: "Access", confidence },
            clear: { type: "noul", noul: 0.9 },
            urgent: { type: "noul", noul: 0.81 },
            reason: { type: "noul", noul: 0.2 },
          },
        }),
      );
      vi.stubGlobal("fetch", mock);
      expect(await assess(draft, "secret")).toEqual({
        category: confidence > 0.65 ? "Access" : null,
        clear: true,
        reason: false,
        urgent: true,
      });
      const [url, options] = mock.mock.calls[0];
      expect(url).toBe(
        "https://generativelanguage.googleapis.com/v1beta/decisions",
      );
      expect(options.headers["x-goog-api-key"]).toBe("secret");
      const body = JSON.parse(options.body);
      expect(body.model).toBe("gemini-decision-2");
      expect(JSON.parse(body.input)).toEqual({
        title: data.title,
        description: data.description,
      });
    },
  );
  it("rejects unexpected model output", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(Response.json({ answers: { status: "Approved" } })),
    );
    await expect(assess(data, "secret")).rejects.toMatchObject({
      status: 502,
    });
  });
});
