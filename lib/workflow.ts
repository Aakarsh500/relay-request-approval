import {
  type Action,
  type Change,
  type Draft,
  type Item,
  type Status,
  type User,
} from "./model";

export class Problem extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}
export function requireRole(actor: User, role: User["role"]) {
  if (actor.role !== role)
    throw new Problem(
      403,
      "FORBIDDEN",
      "Only a " + role.toLowerCase() + " can perform this action.",
    );
}
const transitions: Record<
  Action,
  { role: User["role"]; from: Status[]; to: Status }
> = {
  submit: { role: "Creator", from: ["Draft"], to: "Submitted" },
  approve: { role: "Reviewer", from: ["Submitted"], to: "Approved" },
  reject: { role: "Reviewer", from: ["Submitted"], to: "Rejected" },
  cancel: { role: "Creator", from: ["Draft", "Submitted"], to: "Cancelled" },
};
export function visible(actor: User, item: Item) {
  return actor.role === "Creator"
    ? item.createdBy === actor.id
    : item.history.some((e) => e.status === "Submitted");
}
export function transition(actor: User, item: Item, action: Action): Status {
  const rule = transitions[action];
  requireRole(actor, rule.role);
  if ((rule.role === "Creator") !== (actor.id === item.createdBy)) {
    throw new Problem(
      403,
      "FORBIDDEN",
      "You cannot perform this action on this request.",
    );
  }
  if (!rule.from.includes(item.status))
    throw new Problem(
      409,
      "INVALID_TRANSITION",
      "Cannot " + action + " a request in " + item.status + " status.",
    );
  return rule.to;
}
export function createDraft(
  actor: User,
  data: Draft,
  id: string,
  at = Date.now(),
): Item {
  requireRole(actor, "Creator");
  return {
    ...data,
    id,
    createdBy: actor.id,
    status: "Draft",
    history: [{ at, by: actor.name, status: "Draft", kind: "create" }],
  };
}
export function applyChange(
  actor: User,
  item: Item,
  change: Change,
  at = Date.now(),
): Item {
  if (!visible(actor, item))
    throw new Problem(
      403,
      "FORBIDDEN",
      "You do not have access to this request.",
    );
  if (change.version !== item.history.length)
    throw new Problem(
      409,
      "STALE_VERSION",
      "This request changed. Reopen it and try again.",
    );
  let next = { ...item };
  if (change.action === "edit") {
    requireRole(actor, "Creator");
    if (item.status !== "Draft")
      throw new Problem(409, "NOT_DRAFT", "Only drafts can be edited.");
    const { title, description, category } = change;
    next = { ...item, title, description, category };
  } else {
    next.status = transition(actor, item, change.action);
  }
  next.history = [
    ...item.history,
    { at, by: actor.name, status: next.status, kind: change.action },
  ];
  return next;
}
