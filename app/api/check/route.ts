import { z } from "zod";
import { actor, payload, respond } from "@/lib/http";
import { draftSchema } from "@/lib/model";
import { Problem, requireRole } from "@/lib/workflow";
import { assess } from "@/lib/gemini";
import { store } from "@/lib/store";

const checkSchema = z.union([
  draftSchema.pick({ title: true, description: true }),
  z.strictObject({
    id: z.string().min(1).max(64),
    version: z.number().int().positive(),
  }),
]);

export function POST(req: Request) {
  return respond(async () => {
    const user = await actor();
    const input = await payload(req, checkSchema);
    const db = store();
    function current() {
      if (!("id" in input)) {
        requireRole(user, "Creator");
        return { ...input, createdBy: user.id };
      }
      const item = db.get(user, input.id);
      if (
        item.history.length !== input.version ||
        !["Draft", "Submitted"].includes(item.status)
      )
        throw new Problem(
          409,
          "CHECK_STALE",
          "Request changed or closed. Refresh before checking.",
        );
      return item;
    }
    const data = current();
    const saved = db.advice(data);
    if (saved) return saved;
    const result = await assess(data, process.env.GEMINI_API_KEY);
    current(); // Don't attach a late result to an edited or closed request.
    db.remember(data, result);
    return result;
  });
}
