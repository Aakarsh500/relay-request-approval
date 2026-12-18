import { z } from "zod";
import { categories, type Advice, type Draft, type Category } from "./model";
import { Problem } from "./workflow";

export const model = "gemini-decision-2";
export const hasKey = (value?: string) =>
  Boolean(
    value?.trim() && value.trim() !== "PASTE_YOUR_GOOGLE_AI_STUDIO_KEY_HERE",
  );

const probability = z.number().min(0).max(1);
const binary = z.object({ type: z.literal("noul"), noul: probability });
const responseSchema = z.object({
  answers: z.object({
    category: z.object({
      type: z.literal("choice"),
      choice: z.enum(categories),
      confidence: probability,
    }),
    clear: binary,
    reason: binary,
    urgent: binary,
  }),
});
const criteria: Record<Category, string> = {
  Access: "Permission for an existing account, tool, repository or workspace",
  Equipment: "Physical devices, hardware and office supplies",
  Software: "New software licenses, subscription purchases or plan upgrades",
  Travel: "Trips, transportation or accommodation bookings",
  Expenses: "Reimbursements or budget requests",
  "Time off": "Personal leave and vacation",
  Other: "No specific match",
};
const questions = {
  category: {
    type: "choice",
    instructions: "Which category best describes this workplace request?",
    criteria,
  },
  clear: {
    type: "noul",
    instructions:
      "Can you identify the specific action or item the author wants?",
    criteria: {
      true_description:
        "The author names a concrete outcome, such as read-only access to a named dashboard, a laptop, or leave on given dates. Operational details can be worked out later.",
      false_description:
        "It is unclear what action or item is being requested, for example 'please help' or 'approve my request'.",
    },
  },
  reason: {
    type: "noul",
    instructions:
      "Is the purpose or business reason explained beyond just naming the desired action? Personal leave does not need a private justification.",
  },
  urgent: {
    type: "noul",
    instructions:
      "Does the request give evidence of a tight deadline or work currently blocked? A date, the word urgent, or a preference alone is insufficient.",
  },
};
export async function assess(
  data: Pick<Draft, "title" | "description">,
  key: string | undefined,
): Promise<Advice> {
  if (!key || !hasKey(key))
    throw new Problem(
      503,
      "GEMINI_DISABLED",
      "Add GEMINI_API_KEY to .env.local to enable Gemini checks.",
    );
  try {
    const response = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/decisions",
      {
        method: "POST",
        headers: {
          "x-goog-api-key": key.trim(),
          "Content-Type": "application/json",
        },
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
        body: JSON.stringify({
          model,
          input: JSON.stringify({
            title: data.title,
            description: data.description,
          }),
          questions,
        }),
      },
    );
    if (response.status === 429)
      throw new Problem(
        429,
        "GEMINI_QUOTA",
        "Gemini quota reached. Try again later or continue without a check.",
      );
    if ([400, 401, 403].includes(response.status))
      throw new Problem(
        502,
        "GEMINI_ACCESS",
        "Google declined the check. Verify your API key and model access in AI Studio.",
      );
    if (!response.ok) throw new Error();
    const { answers } = responseSchema.parse(await response.json());
    return {
      category:
        answers.category.confidence >= 0.7 ? answers.category.choice : null,
      clear: answers.clear.noul >= 0.7,
      reason: answers.reason.noul >= 0.7,
      urgent: answers.urgent.noul >= 0.8,
    };
  } catch (error) {
    if (error instanceof Problem) throw error;
    throw new Problem(
      502,
      "GEMINI_FAILED",
      "Gemini couldn’t complete the check. Try again or continue without it.",
    );
  }
}
