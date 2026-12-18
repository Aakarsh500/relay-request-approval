import { z } from "zod";

export const categories = [
  "Access",
  "Equipment",
  "Software",
  "Travel",
  "Expenses",
  "Time off",
  "Other",
] as const;
export const statuses = [
  "Draft",
  "Submitted",
  "Approved",
  "Rejected",
  "Cancelled",
] as const;
export const actions = ["submit", "approve", "reject", "cancel"] as const;
export type Status = (typeof statuses)[number];
export type Action = (typeof actions)[number];
export type Category = (typeof categories)[number];
export const people = [
  { id: "alex", name: "Alex Morgan", role: "Creator" },
  { id: "maya", name: "Maya Patel", role: "Reviewer" },
] as const;
export type User = { id: string; name: string; role: "Creator" | "Reviewer" };
export const draftSchema = z.strictObject({
  title: z.string().trim().min(1, "Enter a title.").max(120),
  description: z.string().trim().min(1, "Describe what you need.").max(3000),
  category: z.enum(categories).default("Other"),
});
export const changeSchema = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.enum(actions),
    version: z.number().int().positive(),
  }),
  draftSchema.extend({
    action: z.literal("edit"),
    version: z.number().int().positive(),
  }),
]);
export type Draft = z.infer<typeof draftSchema>;
export type Change = z.infer<typeof changeSchema>;
export type Event = {
  at: number;
  by: string;
  status: Status;
  kind: Action | "edit" | "create";
};
export type Item = Draft & {
  id: string;
  createdBy: string;
  status: Status;
  history: Event[];
  advice?: Advice;
};
export type Advice = {
  category: Category | null;
  clear: boolean;
  reason: boolean;
  urgent: boolean;
};
export const labels = {
  create: "Draft created",
  edit: "Draft updated",
  submit: "Submitted for review",
  approve: "Request approved",
  reject: "Request rejected",
  cancel: "Request cancelled",
};
export function latest(item: Item) {
  return item.history[item.history.length - 1];
}
