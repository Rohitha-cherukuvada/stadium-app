// simulation.js
//
// Owns the single source of truth for live stadium state and mutates it
// on a timer. Two separate rhythms, deliberately:
//   1. A fast "ambient" tick (every 7s) that nudges every zone by a small,
//      realistic amount — this is what makes the map feel alive without
//      producing anything dramatic on its own.
//   2. A slower "spike" tick (every 90s) that picks ONE zone and forces it
//      into a clear congestion event. This exists purely so that during a
//      live demo/judging call there's reliably something interesting for
//      the Phase 2 AI reasoning to react to, without hoping randomness
//      cooperates on cue. The Phase 4 "demo controls" panel will let the
//      user trigger this manually too, via forceSpike().

import { INITIAL_ZONES, DEMO_MINUTES_TO_KICKOFF } from "./stadiumModel.js";

const AMBIENT_INTERVAL_MS = 7000;
const SPIKE_INTERVAL_MS = 90000;

// Deep-clone the initial zones so repeated server restarts (nodemon etc.)
// always start from a clean, known state.
function cloneInitialZones() {
  return JSON.parse(JSON.stringify(INITIAL_ZONES));
}

const state = {
  zones: cloneInitialZones(),
  server_started_at: Date.now(),
  kickoff_at: Date.now() + DEMO_MINUTES_TO_KICKOFF * 60 * 1000,
  last_updated: Date.now(),
  last_spike_zone: null,
};

// Each zone's "home" capacity — ambient drift is pulled gently back toward
// this over time so a long-running demo doesn't random-walk every zone up
// to 100% or down to 0% by chance. Captured once from the initial values.
const BASELINE_PCT = Object.fromEntries(
  Object.entries(state.zones).map(([id, z]) => [id, z.capacity_pct])
);

function clamp(n, min, max) {
  return Math.max(min, Math.min(max, n));
}

// Ambient step: small, bounded, realistic drift.
// Deliberately kept low-amplitude (per user preference) so that when a
// zone IS spiking, it stands out sharply against the ambient noise floor
// instead of blending into general volatility.
function ambientStep() {
  for (const zone of Object.values(state.zones)) {
    // Skip mean reversion for the zone currently spiking, so a forced/auto
    // spike stays dramatic instead of being pulled back down immediately.
    // It naturally rejoins ambient drift once another zone spikes instead.
    const isSpiking = zone.id === state.last_spike_zone && zone.capacity_pct > 80;

    if (isSpiking) {
      // Keep the spike convincing across ticks: continue climbing toward
      // lockout (with a little noise so it doesn't look robotic) rather
      // than letting ordinary ambient noise flatten the trend a few
      // seconds after forceSpike() ran. It stops being "spiking" once it
      // effectively caps out near 100 or a new zone takes over the spike.
      const climb = 1 + Math.random() * 2; // 1-3 pct per tick, still climbing
      zone.capacity_pct = clamp(zone.capacity_pct + climb, 0, 100);
      zone.trend = "rising";
      zone.rate_per_min = clamp(4 + Math.random() * 2, 0.2, 8);
      continue;
    }

    const noise = (Math.random() - 0.5) * 4; // roughly -2 to +2 pct per tick
    const pullToBaseline = (BASELINE_PCT[zone.id] - zone.capacity_pct) * 0.08; // gentle 8% pull back per tick
    const delta = noise + pullToBaseline;

    zone.capacity_pct = clamp(zone.capacity_pct + delta, 0, 100);

    if (delta > 0.5) {
      zone.trend = "rising";
      zone.rate_per_min = clamp(Math.abs(delta) * (60000 / AMBIENT_INTERVAL_MS), 0.2, 3);
    } else if (delta < -0.5) {
      zone.trend = "falling";
      zone.rate_per_min = clamp(Math.abs(delta) * (60000 / AMBIENT_INTERVAL_MS), 0.2, 3);
    } else {
      zone.trend = "stable";
      zone.rate_per_min = clamp(zone.rate_per_min * 0.5, 0.1, 1);
    }
  }
  state.last_updated = Date.now();
}

// Spike step: force one random zone into a clear "watch this one" state.
// Exported separately as forceSpike() so an API route can trigger it
// on-demand for live demos.
export function forceSpike(zoneId) {
  const ids = Object.keys(state.zones);
  const targetId = zoneId && state.zones[zoneId] ? zoneId : ids[Math.floor(Math.random() * ids.length)];
  const zone = state.zones[targetId];

  zone.capacity_pct = clamp(88 + Math.random() * 8, 0, 100); // 88-96%
  zone.trend = "rising";
  zone.rate_per_min = 4 + Math.random() * 2; // 4-6 %/min — fast enough to threaten lockout soon

  state.last_spike_zone = targetId;
  state.last_updated = Date.now();
  return targetId;
}

function autoSpikeStep() {
  forceSpike(); // random zone
}

let ambientTimer = null;
let spikeTimer = null;

export function startSimulation() {
  if (ambientTimer) return; // idempotent
  ambientTimer = setInterval(ambientStep, AMBIENT_INTERVAL_MS);
  spikeTimer = setInterval(autoSpikeStep, SPIKE_INTERVAL_MS);
}

export function stopSimulation() {
  clearInterval(ambientTimer);
  clearInterval(spikeTimer);
  ambientTimer = null;
  spikeTimer = null;
}

export function getState() {
  const minutes_to_kickoff = Math.max(0, (state.kickoff_at - Date.now()) / 60000);
  return {
    zones: state.zones,
    minutes_to_kickoff: Number(minutes_to_kickoff.toFixed(2)),
    last_updated: state.last_updated,
    last_spike_zone: state.last_spike_zone,
  };
}

export function getZone(zoneId) {
  return state.zones[zoneId] || null;
}

// Allows the demo "jump forward in time" control (Phase 4) to fast-forward
// the countdown without waiting in real time.
export function advanceKickoff(minutes) {
  state.kickoff_at -= minutes * 60 * 1000;
}
