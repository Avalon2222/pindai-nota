export const dynamic = "force-dynamic";

/** Tells the page whether AI reading is switched on (a key is set), without revealing it. */
export function GET() {
  const ai = Boolean(process.env.GROQ_API_KEY || process.env.READER_API_KEY);
  return Response.json({ ai, vision: "qwen/qwen3.8-27b" }, { headers: { "Cache-Control": "no-store" } });
}
