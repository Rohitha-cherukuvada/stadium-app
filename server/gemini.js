// gemini.js
//
// This is the "explainable AI" core of the app. Everything else in the
// backend (routing.js, simulation.js) exists to feed THIS function fresh,
// real data — it never runs on stale or synthetic-at-request-time input.
//
// Design decisions worth remembering for the write-up:
//
// 1. Gemini does NOT invent a path through the stadium graph. It picks
//    among the 2-3 candidate routes we already computed deterministically
//    (routing.js) and only reasons about WHICH one is best given live
//    congestion + a naive forward projection. This avoids the classic
//    LLM-routing failure mode of hallucinating a path that skips an edge
//    that doesn't exist in the graph. The "explainability" is in the
//    *judgment call* (why this candidate beats the others right now),
//    not in path generation itself.
//
// 2. We ask for structured JSON via responseSchema rather than parsing
//    free text, so a malformed/creative response can't break the UI. We
//    still keep explanation as free text — that's the part that needs to
//    read like a human reasoning out loud, not a rigid template.
//
// 3. We hand Gemini the raw rate_per_min and let IT do the "will this
//    lock out before the fan arrives" extrapolation in the explanation,
//    rather than pre-computing a lockout estimate and asking it to just
//    restate our number. That's the difference between "explainable AI"
//    and "AI narrating a rule-based system's output" — the judges are
//    explicitly scoring for the former.

import { Type } from "@google/genai";
import { getClient, MODEL_NAME, isMockMode } from "./geminiClient.js";
// NOTE ON MODEL CHURN: gemini-2.0-flash was shut down June 1, 2026, and
// gemini-2.5-flash is no longer available to newly created API keys as
// of this writing — Google has moved new accounts onto the Gemini 3
// line. geminiClient.js uses the auto-updating "-latest" alias for this
// reason. If you need reproducible behavior for a specific demo, pin
// GEMINI_MODEL in .env to whatever concrete model name works in your
// account (check https://ai.google.dev/gemini-api/docs/models).
//
// SDK NOTE: this uses @google/genai (the current, actively maintained
// package). The older @google/generative-ai package is fully deprecated
// (Google renamed its repo to deprecated-generative-ai-js) — don't
// reintroduce it even though a lot of tutorials/StackOverflow answers
// still reference it.

// Structured output schema — this is what makes the frontend able to
// render the result reliably without regex-scraping free text.
const ROUTE_DECISION_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    chosen_route_id: {
      type: Type.STRING,
      description: "The route_id of the candidate you are selecting, exactly as given (e.g. 'r1').",
    },
    explanation: {
      type: Type.STRING,
      description:
        "Plain-English explanation of the tradeoff, written for a fan, referencing specific numbers (capacity %, rate, minutes) from the data given.",
    },
    confidence: {
      type: Type.STRING,
      enum: ["low", "medium", "high"],
      description: "How clear-cut this decision is given the current data.",
    },
    urgency: {
      type: Type.STRING,
      enum: ["normal", "watch", "reroute_alert"],
      description:
        "'reroute_alert' if this recommendation changes an already-in-progress route away from danger, 'watch' if a zone on the chosen route is trending toward risk but not yet critical, otherwise 'normal'.",
    },
  },
  required: ["chosen_route_id", "explanation", "confidence", "urgency"],
};

// Builds the data payload Gemini reasons over. Kept as a separate function
// so /api/find-route and /api/check-reroute (Phase 2 endpoints) both feed
// it identically shaped, always-fresh data.
function buildCandidateSummaries(candidates, zonesById) {
  return candidates.map((candidate) => ({
    route_id: candidate.route_id,
    total_distance_m: candidate.total_distance_m,
    zones: candidate.path.map((zoneId) => {
      const z = zonesById[zoneId];
      return {
        zone_id: z.id,
        name: z.name,
        type: z.type,
        capacity_pct: Number(z.capacity_pct.toFixed(1)),
        trend: z.trend,
        rate_per_min: Number(z.rate_per_min.toFixed(2)),
      };
    }),
  }));
}

function buildPrompt({ candidates, zonesById, minutesToKickoff, previousRouteId, isReroute }) {
  const candidateSummaries = buildCandidateSummaries(candidates, zonesById);

  const reroutePreamble = isReroute
    ? `This fan is ALREADY mid-route on candidate "${previousRouteId}". You are being asked to re-check whether that route is still the best choice given the latest live data, or whether they should be redirected. Only recommend switching if there's a genuine, explainable reason (real congestion risk) — do not switch routes just for variety.`
    : `This is a fresh "find my seat" request — the fan has not started walking yet.`;

  return `You are the live routing intelligence for a stadium navigation app used by fans during a major event (${minutesToKickoff.toFixed(
    1
  )} minutes until kickoff).

${reroutePreamble}

Below are ${candidateSummaries.length} candidate routes between the fan's current location and their destination. Each route is a sequence of zones (gates/concourses/seating). For each zone you're given its LIVE current capacity percentage, trend direction, and rate of change in percent-per-minute.

Your job: pick the single best route considering not just current congestion, but where each route's zones are HEADED given their trend and rate — a zone that's fine right now but rising fast could become the worse choice than one that's a bit more crowded but stable or falling. Weigh this against the time cost of the detour: the data includes each route's total distance in meters as a rough proxy for extra walking time (~1.2 m/s average fan walking pace).

Candidate routes:
${JSON.stringify(candidateSummaries, null, 2)}

Respond with your decision in the required JSON format. The "explanation" must be written in plain English for a fan (not a system log), cite the actual numbers you're weighing (e.g. "82% and rising ~4%/min"), and briefly state what the tradeoff was against the alternative(s) — not just describe the winning route in isolation.`;
}

// Strict validation against what we actually sent — this is the safety
// net against Gemini choosing a route_id that doesn't exist, which would
// otherwise silently break the frontend.
function validateDecision(decision, candidates) {
  const validIds = new Set(candidates.map((c) => c.route_id));
  if (!decision || typeof decision !== "object") {
    throw new Error("Gemini response was not a JSON object.");
  }
  if (!validIds.has(decision.chosen_route_id)) {
    throw new Error(
      `Gemini chose an unknown route_id "${decision.chosen_route_id}". Valid ids: ${[...validIds].join(", ")}`
    );
  }
  if (typeof decision.explanation !== "string" || decision.explanation.trim().length === 0) {
    throw new Error("Gemini response missing a non-empty explanation.");
  }
  if (!["low", "medium", "high"].includes(decision.confidence)) {
    throw new Error(`Invalid confidence value: ${decision.confidence}`);
  }
  if (!["normal", "watch", "reroute_alert"].includes(decision.urgency)) {
    throw new Error(`Invalid urgency value: ${decision.urgency}`);
  }
  return decision;
}

// Mock decision: NOT an LLM call. Picks the candidate with the lowest
// average live capacity along its path (a real, if naive, computation
// over the actual data) so it's not a static string, but it must never
// be mistaken for the real Gemini reasoning — hence `mock: true` on the
// response, which the frontend surfaces as a visible banner.
function buildMockDecision({ candidates, zonesById, previousRouteId, isReroute }) {
  const scored = candidates.map((c) => {
    const avgCapacity =
      c.path.reduce((sum, zoneId) => sum + zonesById[zoneId].capacity_pct, 0) / c.path.length;
    return { candidate: c, avgCapacity };
  });
  scored.sort((a, b) => a.avgCapacity - b.avgCapacity);
  const best = scored[0];

  return {
    route_id: best.candidate.route_id,
    route: best.candidate.path,
    total_distance_m: best.candidate.total_distance_m,
    explanation: `[MOCK MODE — not a real Gemini call] Picked route ${best.candidate.route_id} because it has the lowest average live capacity (${best.avgCapacity.toFixed(
      1
    )}%) among the ${candidates.length} candidates. Set MOCK_GEMINI=false in .env to see real AI reasoning.`,
    confidence: "medium",
    urgency: best.avgCapacity >= 75 ? "watch" : "normal",
    changed_from_previous: isReroute ? best.candidate.route_id !== previousRouteId : false,
    mock: true,
  };
}

// zonesById: the live `zones` object from simulation.getState()
// minutesToKickoff: number
// previousRouteId / isReroute: only relevant for the mid-route recheck flow
export async function reasonAboutRoute({
  candidates,
  zonesById,
  minutesToKickoff,
  previousRouteId = null,
  isReroute = false,
}) {
  if (!candidates || candidates.length === 0) {
    throw new Error("No candidate routes provided to reasonAboutRoute().");
  }

  if (isMockMode()) {
    return buildMockDecision({ candidates, zonesById, previousRouteId, isReroute });
  }

  const prompt = buildPrompt({ candidates, zonesById, minutesToKickoff, previousRouteId, isReroute });

  const result = await getClient().models.generateContent({
    model: MODEL_NAME,
    contents: prompt,
    config: {
      responseMimeType: "application/json",
      responseSchema: ROUTE_DECISION_SCHEMA,
      temperature: 0.4, // low but nonzero — consistent judgment, still genuinely reasoned per-call
    },
  });

  const text = result.text; // @google/genai returns text as a property, not a method

  let decision;
  try {
    decision = JSON.parse(text);
  } catch (err) {
    throw new Error(`Gemini returned non-JSON despite responseSchema: ${text}`);
  }

  validateDecision(decision, candidates);

  const chosenCandidate = candidates.find((c) => c.route_id === decision.chosen_route_id);

  return {
    route_id: chosenCandidate.route_id,
    route: chosenCandidate.path, // validated real path from the graph, never Gemini-generated
    total_distance_m: chosenCandidate.total_distance_m,
    explanation: decision.explanation,
    confidence: decision.confidence,
    urgency: decision.urgency,
    changed_from_previous: isReroute ? decision.chosen_route_id !== previousRouteId : false,
  };
}
