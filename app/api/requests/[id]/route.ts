import { actor, respond, payload } from "@/lib/http";
import { changeSchema } from "@/lib/model";
import { store } from "@/lib/store";
type Context = { params: Promise<{ id: string }> };
export function GET(_: Request, { params }: Context) {
  return respond(async () => store().get(await actor(), (await params).id));
}
export function PATCH(req: Request, { params }: Context) {
  return respond(async () =>
    store().change(
      await actor(),
      (await params).id,
      await payload(req, changeSchema),
    ),
  );
}
