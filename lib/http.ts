import { cookies } from "next/headers";
import { type ZodType, ZodError } from "zod";
import { people } from "./model";
import { store } from "./store";
import { withWorkspace } from "./workspace";
import { Problem } from "./workflow";
export async function currentUser() {
  const token = (await cookies()).get("relay_session")?.value;
  const id = token && store().session(token);
  return people.find((p) => p.id === id);
}
export async function actor() {
  const user = await currentUser();
  if (!user)
    throw new Problem(
      401,
      "UNAUTHORIZED",
      "Session expired. Refresh the page to sign in again.",
    );
  return user;
}
export async function payload<T>(req: Request, schema: ZodType<T>) {
  if (req.headers.get("content-type")?.split(";")[0] !== "application/json")
    throw new Problem(415, "JSON_REQUIRED", "Expected JSON.");
  const origin = req.headers.get("origin");
  if (
    origin &&
    (!URL.canParse(origin) || new URL(origin).host !== req.headers.get("host"))
  )
    throw new Problem(403, "BAD_ORIGIN", "Cross-origin changes are disabled.");
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    throw new Problem(400, "INVALID_JSON", "Invalid JSON.");
  }
  return schema.parse(body);
}
export async function respond(run: () => Promise<unknown>, status = 200) {
  try {
    return Response.json(await withWorkspace(run), {
      status,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    if (error instanceof ZodError)
      return Response.json(
        {
          error: {
            code: "INVALID_INPUT",
            message: "Check the request fields.",
            issues: error.issues,
          },
        },
        { status: 422 },
      );
    if (error instanceof Problem)
      return Response.json(
        { error: { code: error.code, message: error.message } },
        { status: error.status },
      );
    console.error(
      "Request failed",
      error instanceof Error ? error.name : "Internal error",
    );
    return Response.json(
      {
        error: {
          code: "INTERNAL",
          message: "Something went wrong. Try again.",
        },
      },
      { status: 500 },
    );
  }
}
