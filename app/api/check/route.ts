import { z } from "zod";
import { actor, payload, respond } from "@/lib/http";
import { draftSchema } from "@/lib/model";
import { Problem, requireRole } from "@/lib/workflow";
import { assess } from "@/lib/gemini";
import { store } from "@/lib/store";

// Best-effort burst protection per warm server instance. Cache hits are free.
const windows = new Map<string, { ends: number; count: number }>();
function limitChecks(req: Request) {
  if (!process.env.RELAY_DEMO_SECRET) return;
  const now = Date.now();
  for (const [ip, window] of windows) {
    if (window.ends <= now) windows.delete(ip);
  }
  const ip =
    req.headers.get("x-vercel-forwarded-for")?.split(",")[0].trim() ||
    "unknown";
  const window = windows.get(ip) ?? { ends: now + 60000, count: 0 };
  if (window.count >= 15 || (!windows.has(ip) && windows.size >= 1000))
    throw new Problem(
      429,
      "CHECK_LIMIT",
      "Too many Gemini checks. Try again in a minute.",
    );
  window.count++;
  windows.set(ip, window);
}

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
    limitChecks(req);
    const result = await assess(data, process.env.GEMINI_API_KEY);
    current(); // Don't attach a late result to an edited or closed request.
    db.remember(data, result);
    return result;
  });
}
