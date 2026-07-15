// zoneStatus.js
//
// Purely a *display* classification — three-way signage color, distinct
// from congestion.js on the backend (which decides when to trigger a
// Gemini re-check). This just answers "what color should this tile glow"
// for the map, independent of any AI reasoning.
export function getZoneStatus(zone) {
  if (zone.capacity_pct >= 85) return "alert";
  if (zone.capacity_pct >= 60 || (zone.trend === "rising" && zone.rate_per_min >= 2)) return "watch";
  return "clear";
}

export const STATUS_LABEL = {
  clear: "Clear",
  watch: "Filling up",
  alert: "Near lockout",
};
