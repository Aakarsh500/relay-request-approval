import { actor, respond, payload } from "@/lib/http";
import { draftSchema } from "@/lib/model";
import { store } from "@/lib/store";
export function GET() {
  return respond(async () => store().list(await actor()));
}
export function POST(req: Request) {
  return respond(
    async () => store().create(await actor(), await payload(req, draftSchema)),
    201,
  );
}
