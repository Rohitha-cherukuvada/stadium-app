// congestion.js
//
// Cheap, deterministic "is this worth bothering the AI about" signal.
// This does NOT decide routes — it's purely a trigger so the frontend can
// avoid polling /api/find-route or /api/check-reroute on every single
// /api/state tick. A zone is "at risk" if it's climbing fast enough that
// it could plausibly lock out before a fan gets there.

const RISK_CAPACITY_THRESHOLD = 75; // pct
const RISK_RATE_THRESHOLD = 2.5; // pct/min

export function isZoneAtRisk(zone) {
  return (
    zone.trend === "rising" &&
    zone.capacity_pct >= RISK_CAPACITY_THRESHOLD &&
    zone.rate_per_min >= RISK_RATE_THRESHOLD
  );
}

export function getZonesAtRisk(zones) {
  return Object.values(zones)
    .filter(isZoneAtRisk)
    .map((z) => z.id);
}

// Minutes until a rising zone would hit 100%, given its current rate.
// Used both server-side (to help pick urgency) and can be surfaced to the
// frontend for a "locks out in ~9 min" style readout.
export function estimateMinutesToLockout(zone) {
  if (zone.trend !== "rising" || zone.rate_per_min <= 0) return null;
  const remaining = 100 - zone.capacity_pct;
  return Number((remaining / zone.rate_per_min).toFixed(1));
}
