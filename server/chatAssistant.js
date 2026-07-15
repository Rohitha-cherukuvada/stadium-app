// chatAssistant.js (formerly chat.js — see aiClient.js for why the
// project switched from Gemini to Groq)
//
// The multilingual assistant. Design mirrors routeReasoning.js
// deliberately — same "hand it live data, get structured JSON back,
// validate before trusting it" shape — so the two AI-reasoning call
// sites in this app are consistent and easy to explain together.
//
// Key prompt design decision: we do NOT pre-detect the language or
// pre-classify intent ourselves (e.g. with a keyword match for
// "restroom"/"bathroom"/etc across languages) and then just have the
// model fill in a template. That would be the "AI narrating a rule-based
// system" failure mode again. The model gets the raw message and the
// full live zone/amenity dataset, and does language detection + intent
// understanding + data lookup + translation all as one reasoning pass.
//
// We DO constrain it to only use amenities/data actually present in the
// live snapshot (never invent a food stand that doesn't exist) — that's
// a grounding constraint, not a canned-answer constraint.

import { getClient, MODEL_NAME, isMockMode } from "./aiClient.js";

const CHAT_RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    detected_language: {
      type: "string",
      description: "The human-readable name of the language the fan wrote in, e.g. 'Spanish', 'Japanese', 'Arabic'.",
    },
    reply_original: {
      type: "string",
      description: "Your reply, written naturally in the SAME language the fan used.",
    },
    reply_english_gloss: {
      type: "string",
      description:
        "A faithful English translation of reply_original — not a paraphrase, an actual translation, so an English-only reader can verify the original reply is accurate.",
    },
  },
  required: ["detected_language", "reply_original", "reply_english_gloss"],
  additionalProperties: false,
};

// Mock reply: NOT real language detection or translation — we can't fake
// that honestly. Instead of pretending, it plainly says so in English
// and still does a real (non-AI) lookup against live amenity data so the
// UI plumbing can be exercised meaningfully. Always flagged `mock: true`.
function buildMockAnswer({ message, currentZoneId, zonesById }) {
  const currentZone = zonesById[currentZoneId];
  const amenityList = (currentZone.amenities || []).map((a) => `${a.name} (${a.distance_m}m)`).join(", ");

  const reply = `[MOCK MODE — not a real AI call, no real language detection] You're at ${currentZone.name}. Nearby: ${
    amenityList || "no amenity data for this zone"
  }. Your message was: "${message}". Set MOCK_AI=false in .env to get a real multilingual answer.`;

  return {
    detected_language: "N/A (mock mode)",
    reply_original: reply,
    reply_english_gloss: reply,
    mock: true,
  };
}

// Reduce each zone to just what the assistant should be allowed to talk
// about, so it isn't tempted to comment on unrelated internal fields.
function buildZoneContext(zonesById) {
  return Object.values(zonesById).map((z) => ({
    zone_id: z.id,
    name: z.name,
    type: z.type,
    capacity_pct: Number(z.capacity_pct.toFixed(1)),
    trend: z.trend,
    rate_per_min: Number(z.rate_per_min.toFixed(2)),
    amenities: z.amenities,
  }));
}

function buildPrompt({ message, currentZoneId, route, zonesById, minutesToKickoff }) {
  const zoneContext = buildZoneContext(zonesById);
  const currentZone = zonesById[currentZoneId];

  return `You are a multilingual assistant embedded in a stadium navigation app, helping a fan during a live event (${minutesToKickoff.toFixed(
    1
  )} minutes until kickoff). Fans may write in ANY language.

The fan's message:
"""
${message}
"""

Fan's current location: ${currentZone ? currentZone.name : currentZoneId} (zone_id: ${currentZoneId})
Fan's planned route (zone ids in order, if they have one): ${route && route.length ? route.join(" -> ") : "not set yet"}

Live data for every zone in the stadium (amenities, current capacity, and congestion trend):
${JSON.stringify(zoneContext, null, 2)}

Your job, all in one pass:
1. Detect what language the fan's message is written in.
2. Understand their intent — this could be asking about a specific amenity (food, restroom, medical, water), asking how much longer until they reach a gate/seat, asking a general question about the event, or something else.
3. Answer using ONLY the live data given above. If they ask for something not present in the data (e.g. an amenity type that doesn't exist), say so honestly rather than inventing one. If distance/congestion is relevant to your answer (e.g. "which restroom is closest" or "will I make it before kickoff"), reason about it using the zone data and their current location/route.
4. Reply naturally in the SAME language the fan used.
5. Also provide a faithful English translation of your reply.

Respond with ONLY a JSON object matching this exact shape (no markdown fences, no commentary):
{
  "detected_language": "<name of the language>",
  "reply_original": "<your reply, in that language>",
  "reply_english_gloss": "<faithful English translation of the reply above>"
}`;
}

function validateChatResponse(response) {
  if (!response || typeof response !== "object") {
    throw new Error("AI chat response was not a JSON object.");
  }
  for (const field of ["detected_language", "reply_original", "reply_english_gloss"]) {
    if (typeof response[field] !== "string" || response[field].trim().length === 0) {
      throw new Error(`AI chat response missing non-empty "${field}".`);
    }
  }
  return response;
}

// message: the fan's raw text, any language
// currentZoneId: string
// route: array of zone ids (optional — fan may not have requested a route yet)
// zonesById: live `zones` object from simulation.getState()
// minutesToKickoff: number
export async function answerFanQuestion({ message, currentZoneId, route, zonesById, minutesToKickoff }) {
  if (!message || !message.trim()) {
    throw new Error("Message is required.");
  }
  if (!zonesById[currentZoneId]) {
    throw new Error(`Unknown current zone id: ${currentZoneId}`);
  }

  if (isMockMode()) {
    return buildMockAnswer({ message, currentZoneId, zonesById });
  }

  const prompt = buildPrompt({ message, currentZoneId, route, zonesById, minutesToKickoff });

  const completion = await getClient().chat.completions.create({
    model: MODEL_NAME,
    messages: [{ role: "user", content: prompt }],
    temperature: 0.5, // slightly higher than routing — natural conversational phrasing matters more here than for a routing decision
    response_format: {
      type: "json_schema",
      json_schema: {
        name: "chat_response",
        schema: CHAT_RESPONSE_SCHEMA,
        strict: true,
      },
    },
  });

  const text = completion.choices[0]?.message?.content;

  let response;
  try {
    response = JSON.parse(text);
  } catch (err) {
    throw new Error(`AI returned non-JSON despite structured output request: ${text}`);
  }

  validateChatResponse(response);
  return response;
}
