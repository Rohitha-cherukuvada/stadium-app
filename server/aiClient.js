// aiClient.js
//
// Shared Groq client + model name for both routeReasoning.js and
// chatAssistant.js. Originally built against Gemini (see git history /
// prior version of this file), switched to Groq because Gemini's free
// tier dropped to a hard 20 requests/day, which is unworkable for a
// live-reasoning demo app. Groq's free tier is dramatically more
// generous (published limits range from ~1,000 to ~14,400 requests/day
// depending on model, per Groq's docs at console.groq.com/docs/rate-limits),
// no credit card required, and it's an OpenAI-compatible API so this
// swap only touches the backend — the frontend's contract (route_id,
// route, explanation, confidence, urgency, etc.) is unchanged.

import Groq from "groq-sdk";

export const MODEL_NAME = process.env.GROQ_MODEL || "llama-3.3-70b-versatile";

// MOCK MODE — for local frontend development ONLY, never for the actual
// demo/judging. Even with Groq's much larger quota, there's no reason to
// spend real API calls testing UI plumbing. Setting MOCK_AI=true in .env
// bypasses the live API and returns clearly-labeled fake-but-data-derived
// responses instead.
export function isMockMode() {
  return process.env.MOCK_AI === "true";
}

let client = null;
export function getClient() {
  if (!process.env.GROQ_API_KEY) {
    throw new Error(
      "GROQ_API_KEY is not set. Add it as an environment variable (never commit it, never expose it to the frontend bundle). Get a free key at https://console.groq.com/keys"
    );
  }
  if (!client) {
    client = new Groq({ apiKey: process.env.GROQ_API_KEY });
  }
  return client;
}
