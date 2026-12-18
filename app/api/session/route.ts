import { hasKey } from "@/lib/gemini";
import { cookies } from "next/headers";
import { z } from "zod";
import { people } from "@/lib/model";
import { store } from "@/lib/store";
import { respond, currentUser, payload } from "@/lib/http";

// Explicit identity switch for the demo.
export function POST(req: Request) {
  return respond(async () => {
    const { id } = await payload(
      req,
      z.strictObject({ id: z.enum(["alex", "maya"]).optional() }),
    );
    const current = await currentUser();
    const user = people.find((p) => p.id === id) ?? current ?? people[0];
    if (current !== user) {
      const jar = await cookies();
      const token = store().login(
        user.id,
        jar.get("relay_session")?.value ?? "",
      );
      jar.set("relay_session", token, {
        httpOnly: true,
        sameSite: "strict",
        path: "/",
        maxAge: 86400,
        secure: new URL(req.url).protocol === "https:",
      });
    }
    return {
      user,
      demo: Boolean(process.env.RELAY_DEMO_SECRET),
      gemini: hasKey(process.env.GEMINI_API_KEY),
      items: store().list(user),
    };
  });
}
