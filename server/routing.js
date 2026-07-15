// routing.js
//
// Pure graph infrastructure — deliberately NOT "smart." This just
// enumerates candidate paths through the static zone graph. Phase 2's
// AI call is what actually judges these candidates against live
// congestion data; this file has no opinion about which route is "best."

import { INITIAL_ZONES, edgeDistance } from "./stadiumModel.js";

const NEIGHBORS = Object.fromEntries(
  Object.entries(INITIAL_ZONES).map(([id, z]) => [id, z.neighbors])
);

function pathDistance(path) {
  let total = 0;
  for (let i = 0; i < path.length - 1; i++) {
    total += edgeDistance(path[i], path[i + 1]);
  }
  return total;
}

// Plain BFS shortest path (fewest hops) between two zone ids.
// Returns an array of zone ids, or null if unreachable.
function bfsShortestPath(from, to, blockedEdges = new Set()) {
  if (from === to) return [from];
  const visited = new Set([from]);
  const queue = [[from]];

  while (queue.length > 0) {
    const path = queue.shift();
    const node = path[path.length - 1];

    for (const neighbor of NEIGHBORS[node] || []) {
      const edgeKey = `${node}|${neighbor}`;
      const edgeKeyRev = `${neighbor}|${node}`;
      if (blockedEdges.has(edgeKey) || blockedEdges.has(edgeKeyRev)) continue;
      if (visited.has(neighbor)) continue;

      const newPath = [...path, neighbor];
      if (neighbor === to) return newPath;

      visited.add(neighbor);
      queue.push(newPath);
    }
  }
  return null;
}

// Simple k-shortest-paths via edge removal: find the shortest path, then
// remove one edge from it at a time and re-run BFS, collecting distinct
// alternate paths. Not Yen's algorithm proper, but sufficient for a small
// 8-zone demo graph and easy to reason about / explain in a write-up.
export function findCandidateRoutes(from, to, maxCandidates = 3) {
  if (!NEIGHBORS[from] || !NEIGHBORS[to]) {
    throw new Error(`Unknown zone id: ${!NEIGHBORS[from] ? from : to}`);
  }

  const primary = bfsShortestPath(from, to);
  if (!primary) return [];

  const found = [primary];
  const seenPathKeys = new Set([primary.join(">")]);

  // Try removing each edge along the primary path to force distinct detours.
  for (let i = 0; i < primary.length - 1 && found.length < maxCandidates; i++) {
    const blocked = new Set([`${primary[i]}|${primary[i + 1]}`]);
    const alt = bfsShortestPath(from, to, blocked);
    if (alt) {
      const key = alt.join(">");
      if (!seenPathKeys.has(key)) {
        seenPathKeys.add(key);
        found.push(alt);
      }
    }
  }

  return found.slice(0, maxCandidates).map((path, idx) => ({
    route_id: `r${idx + 1}`,
    path,
    total_distance_m: pathDistance(path),
  }));
}
