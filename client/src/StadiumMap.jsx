import { getZoneStatus } from "./zoneStatus.js";
import "./StadiumMap.css";

const TILE_W = 150;
const TILE_H = 74;

// Builds a deduplicated edge list ("a|b" undirected) from each zone's
// neighbors array, so we only draw each concourse connection once.
function buildEdges(zones) {
  const seen = new Set();
  const edges = [];
  for (const zone of Object.values(zones)) {
    for (const neighborId of zone.neighbors || []) {
      const neighbor = zones[neighborId];
      if (!neighbor) continue;
      const key = [zone.id, neighborId].sort().join("|");
      if (seen.has(key)) continue;
      seen.add(key);
      edges.push({ from: zone, to: neighbor });
    }
  }
  return edges;
}

export default function StadiumMap({ zones, route, currentZoneId, onZoneClick }) {
  if (!zones) return null;

  const edges = buildEdges(zones);
  const routeZones = (route || []).map((id) => zones[id]).filter(Boolean);

  return (
    <div className="stadium-map-wrap">
      <svg viewBox="0 0 1000 950" className="stadium-map-svg" role="img" aria-label="Live stadium zone map">
        {/* Base concourse connections */}
        {edges.map((edge, i) => (
          <line
            key={i}
            x1={edge.from.coords.x}
            y1={edge.from.coords.y}
            x2={edge.to.coords.x}
            y2={edge.to.coords.y}
            className="map-edge"
          />
        ))}

        {/* Glowing active route, drawn over the base edges */}
        {routeZones.length > 1 && (
          <polyline
            points={routeZones.map((z) => `${z.coords.x},${z.coords.y}`).join(" ")}
            className="map-route-line"
          />
        )}

        {/* Zone tiles ("signage") */}
        {Object.values(zones).map((zone) => {
          const status = getZoneStatus(zone);
          const isOnRoute = routeZones.some((z) => z.id === zone.id);
          const isCurrent = zone.id === currentZoneId;
          return (
            <g
              key={zone.id}
              transform={`translate(${zone.coords.x - TILE_W / 2}, ${zone.coords.y - TILE_H / 2})`}
              className={`map-tile status-${status}${isOnRoute ? " on-route" : ""}${isCurrent ? " is-current" : ""}`}
              onClick={() => onZoneClick && onZoneClick(zone.id)}
              tabIndex={onZoneClick ? 0 : -1}
              role={onZoneClick ? "button" : undefined}
            >
              <rect width={TILE_W} height={TILE_H} rx="10" className="map-tile-bg" />
              <text x={TILE_W / 2} y="28" textAnchor="middle" className="map-tile-name">
                {zone.name}
              </text>
              <text x={TILE_W / 2} y="52" textAnchor="middle" className="map-tile-pct">
                {Math.round(zone.capacity_pct)}%
              </text>
              {isCurrent && (
                <text x={TILE_W / 2} y="68" textAnchor="middle" className="map-tile-you">
                  YOU ARE HERE
                </text>
              )}
            </g>
          );
        })}
      </svg>

      <div className="map-legend" aria-hidden="false">
        <span className="legend-item">
          <span className="legend-dot status-clear" /> Clear
        </span>
        <span className="legend-item">
          <span className="legend-dot status-watch" /> Filling up
        </span>
        <span className="legend-item">
          <span className="legend-dot status-alert" /> Near lockout
        </span>
      </div>
    </div>
  );
}
