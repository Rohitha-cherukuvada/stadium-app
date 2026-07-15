// index.js
//
// Phase 1 endpoints (/api/state, /api/routes) expose raw simulation +
// deterministic pathfinding. Phase 2 endpoints (/api/find-route,
// /api/check-reroute) wrap those with a live AI call — see routeReasoning.js
// for the actual prompt design and reasoning. Phase 3 (multilingual chat)
// will add another endpoint alongside these.

import "dotenv/config"; // must be first — loads .env into process.env before anything else reads it
import express from "express";
import cors from "cors";
import path from "path";
import { fileURLToPath } from "url";
import { startSimulation, getState, forceSpike, advanceKickoff } from "./simulation.js";
import { findCandidateRoutes } from "./routing.js";
import { reasonAboutRoute } from "./routeReasoning.js";
import { answerFanQuestion } from "./chatAssistant.js";
import { getZonesAtRisk } from "./congestion.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CLIENT_DIST = path.join(__dirname, "..", "client", "dist");

const app = express();
app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 3001;

// GET /api/state
// Full live snapshot of every zone, plus the kickoff countdown and a
// cheap "zones_at_risk" list (see congestion.js) the frontend can use to
// decide when it's worth calling /api/check-reroute instead of polling
// the AI model on every tick.
app.get("/api/state", (req, res) => {
  const state = getState();
  res.json({ ...state, zones_at_risk: getZonesAtRisk(state.zones) });
});

// GET /api/routes?from=gate_c&to=seating_block_112
// Returns 2-3 deterministic candidate routes (path + distance only).
// This is intentionally "dumb" infrastructure — see routing.js header.
app.get("/api/routes", (req, res) => {
  const { from, to } = req.query;
  if (!from || !to) {
    return res.status(400).json({ error: "Query params 'from' and 'to' are required." });
  }
  try {
    const routes = findCandidateRoutes(from, to);
    res.json({ from, to, candidates: routes });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// POST /api/find-route  { from, to }
// The "find my seat" flow. Computes candidates fresh (Phase 1 routing),
// pulls LIVE zone data at request time (never cached), and asks the AI model to
// pick the best one + explain why. This is the endpoint the initial
// "Why this route?" panel in Phase 4 will be driven by.
app.post("/api/find-route", async (req, res) => {
  const { from, to } = req.body || {};
  if (!from || !to) {
    return res.status(400).json({ error: "Body params 'from' and 'to' are required." });
  }

  try {
    const candidates = findCandidateRoutes(from, to);
    if (candidates.length === 0) {
      return res.status(404).json({ error: `No route found between ${from} and ${to}.` });
    }

    const { zones, minutes_to_kickoff } = getState();
    const decision = await reasonAboutRoute({
      candidates,
      zonesById: zones,
      minutesToKickoff: minutes_to_kickoff,
    });

    res.json(decision);
  } catch (err) {
    console.error("find-route error:", err.message);
    res.status(500).json({ error: err.message });
  }
});

// POST /api/check-reroute  { from, to, current_route_id }
// The "fan is mid-route, should we reroute them" flow. `from` here is the
// fan's CURRENT zone (not their original entry point), so the candidates
// are freshly computed from wherever they actually are right now. The
// frontend calls this on a timer while a route is active, and/or
// immediately when it notices (via /api/state's zones_at_risk) that a
// zone on the active path just crossed the risk threshold — either way,
// the AI model is re-reasoning over live data every time, never reusing a
// cached explanation.
app.post("/api/check-reroute", async (req, res) => {
  const { from, to, current_route_id } = req.body || {};
  if (!from || !to || !current_route_id) {
    return res.status(400).json({ error: "Body params 'from', 'to', and 'current_route_id' are required." });
  }

  try {
    const candidates = findCandidateRoutes(from, to);
    if (candidates.length === 0) {
      return res.status(404).json({ error: `No route found between ${from} and ${to}.` });
    }

    const { zones, minutes_to_kickoff } = getState();
    const decision = await reasonAboutRoute({
      candidates,
      zonesById: zones,
      minutesToKickoff: minutes_to_kickoff,
      previousRouteId: current_route_id,
      isReroute: true,
    });

    res.json(decision);
  } catch (err) {
    console.error("check-reroute error:", err.message);
    res.status(500).json({ error: err.message });
  }
});

// POST /api/ask  { from, message, route? }
// The multilingual assistant. `from` is the fan's current zone, `message`
// is their raw text in whatever language they typed, `route` is an
// optional array of zone ids (their active route from Phase 2) so
// questions like "where's the nearest X" can consider amenities further
// along their path, not just their exact current spot. Every reply is a
// fresh AI call reasoning over live zone/amenity data — never a
// canned per-language response.
app.post("/api/ask", async (req, res) => {
  const { from, message, route } = req.body || {};
  if (!from || !message) {
    return res.status(400).json({ error: "Body params 'from' and 'message' are required." });
  }

  try {
    const { zones, minutes_to_kickoff } = getState();
    const answer = await answerFanQuestion({
      message,
      currentZoneId: from,
      route: Array.isArray(route) ? route : [],
      zonesById: zones,
      minutesToKickoff: minutes_to_kickoff,
    });
    res.json(answer);
  } catch (err) {
    console.error("ask error:", err.message);
    res.status(500).json({ error: err.message });
  }
});

// --- Demo control endpoints (Phase 1 stub, fleshed out for Phase 4 UI) ---

// POST /api/demo/spike  { zoneId?: string }
// Forces a zone into a congestion spike on demand, for reliable live demos.
app.post("/api/demo/spike", (req, res) => {
  const zoneId = req.body?.zoneId;
  const spikedZone = forceSpike(zoneId);
  res.json({ spiked: spikedZone, state: getState() });
});

// POST /api/demo/advance-kickoff  { minutes: number }
// Fast-forwards the kickoff countdown for demo pacing.
app.post("/api/demo/advance-kickoff", (req, res) => {
  const minutes = Number(req.body?.minutes) || 5;
  advanceKickoff(minutes);
  res.json({ state: getState() });
});

app.get("/api/health", (req, res) => {
  res.json({ ok: true });
});

// --- Serve the built React frontend (production / Render) ---
//
// In local dev, you run two servers (Express on 3001 + Vite on 5173,
// see client/vite.config.js's proxy), so client/dist won't exist and
// this block silently does nothing — no impact on the dev workflow.
// On Render, the build step runs `npm run build` (see render.yaml),
// which builds client/dist, and this single Express service then hosts
// both the API and the static frontend. IMPORTANT: this must be
// registered AFTER every /api/* route above, or it would shadow them.
app.use(express.static(CLIENT_DIST));
app.use((req, res, next) => {
  if (req.path.startsWith("/api/")) return next(); // never swallow unmatched API routes into the SPA fallback
  res.sendFile(path.join(CLIENT_DIST, "index.html"), (err) => {
    if (err) next(); // client/dist doesn't exist (local dev without a build) — fall through to Express's default 404
  });
});

startSimulation();

if (process.env.MOCK_AI === "true") {
  console.warn(
    "\n⚠️  MOCK_AI=true — all AI responses are FAKE (no real Groq calls). Set MOCK_AI=false in .env before demoing/judging.\n"
  );
}

app.listen(PORT, () => {
  console.log(`Stadium backend running on http://localhost:${PORT}`);
});
