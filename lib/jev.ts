import { z } from "zod";
import { categories, type Advice, type Draft, type Category } from "./model";
import { Problem } from "./workflow";
const probability = z.number().min(0).max(1);
const answer = z.object({ noul: probability });
const resultSchema = z.object({
  answers: z.object({
    category: z.object({ choice: z.enum(categories), confidence: probability }),
    clear: answer,
    reason: answer,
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
export async function checkDraft(
  data: Pick<Draft, "title" | "description">,
  key: string | undefined,
): Promise<Advice> {
  if (!key?.trim())
    throw new Problem(
      503,
      "JEV_DISABLED",
      "Add TYPESAFE_API_KEY to .env.local and restart the server to enable checks.",
    );
  try {
    const response = await fetch("https://api.typesafe.ai/v1/systemone", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + key.trim(),
        "Content-Type": "application/json",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(6500),
      body: JSON.stringify({
        model: "jev-latest",
        state: { title: data.title, description: data.description },
        questions: {
          category: {
            type: "choice",
            instructions:
              "Which category best describes this workplace request?",
            criteria,
          },
          clear: {
            type: "noul",
            instructions:
              "The request states a specific action, resource or outcome that a reviewer could understand.",
          },
          reason: {
            type: "noul",
            instructions:
              "The request includes a reason or purpose beyond simply naming the requested item or action.",
          },
        },
      }),
    });
    if (!response.ok) throw new Error("Provider unavailable");
    const { answers } = resultSchema.parse(await response.json());
    return {
      category:
        answers.category.confidence >= 0.65 ? answers.category.choice : null,
      clear: answers.clear.noul >= 0.7,
      reason: answers.reason.noul >= 0.7,
    };
  } catch {
    throw new Problem(
      502,
      "JEV_FAILED",
      "Jev is unavailable. You can still save or submit your request.",
    );
  }
}
