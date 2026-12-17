import { actor, payload, respond } from "@/lib/http";
import { draftSchema } from "@/lib/model";
import { requireRole } from "@/lib/workflow";
import { checkDraft } from "@/lib/jev";
export function POST(req: Request) {
  return respond(async () => {
    requireRole(await actor(), "Creator");
    return checkDraft(
      await payload(req, draftSchema.pick({ title: true, description: true })),
      process.env.TYPESAFE_API_KEY,
    );
  });
}
