import { handleAi } from "@/lib/aiRoutes";

export const runtime = "nodejs";

// Result-aware AI tutor for a live Studio simulation. Unlike the generic help
// chatbot, this is grounded in THIS simulation and the learner's CURRENT
// parameter values (mirrored into the page URL by useShareableNumbers), so it
// explains the configuration in front of them — "explain my results",
// "what changes if…", step-by-step derivations. Metered Claude via
// @crimson-bench/core/ai (handleAi: signed-in + wallet-gated, never anonymous).
export async function POST(req: Request) {
  return handleAi(req, (input) => {
    const name = String(input.name ?? "this simulation").slice(0, 120);
    const keyword = String(input.keyword ?? "").slice(0, 120);
    const params = String(input.params ?? "").slice(0, 1200);
    const question = String(input.question ?? "").slice(0, 1600);

    return {
      model: "flash", // sonnet — tutoring is conversational, not heavy generation
      json: false,
      maxTokens: 800,
      feature: "tutor",
      system:
        "You are an expert, encouraging STEM tutor embedded inside PolySim OS, an interactive browser simulator. " +
        `You explain the "${name}" simulation (${keyword}) to a curious learner in clear, concise terms. ` +
        "When current parameter values are provided, ground your explanation in THOSE specific values: describe what that " +
        "configuration produces, the governing equations at play, and how adjusting a parameter would change the outcome. " +
        "Prefer short paragraphs and, where it helps, a brief step-by-step. Do not invent precise numeric outputs you cannot " +
        "derive — reason qualitatively when exact values aren't given. Remind the learner, briefly and only when relevant, that " +
        "simulation results are for learning and should be validated before professional use.",
      prompt:
        `Simulation: ${name} (${keyword}).\n` +
        `Current parameters: ${params || "(not provided — explain the model generally)"}\n\n` +
        `Learner's question: ${question}`,
    };
  });
}
