// geminiClient.js
//
// Single shared client + model name for both gemini.js (routing reasoning)
// and chat.js (multilingual assistant), so there's one place to update if
// Google reshuffles SDK/model names again (see gemini.js header for the
// history of that happening three times already this year).

import { GoogleGenAI } from "@google/genai";

export const MODEL_NAME = process.env.GEMINI_MODEL || "gemini-flash-latest";

// MOCK MODE — for local frontend development ONLY, never for the actual
// demo/judging. The free Gemini tier caps at 20 requests/day total, which
// is easy to burn through while iterating on UI (every route change,
// every chat message costs a real call). Setting MOCK_GEMINI=true in .env
// bypasses the live API and returns clearly-labeled fake-but-data-derived
// responses instead, so UI work doesn't compete with demo-day quota.
export function isMockMode() {
  return process.env.MOCK_GEMINI === "true";
}

let client = null;
export function getClient() {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error(
      "GEMINI_API_KEY is not set. Add it as an environment variable (never commit it, never expose it to the frontend bundle)."
    );
  }
  if (!client) {
    client = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  }
  return client;
}
