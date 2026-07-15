// stadiumModel.js
//
// Defines the static shape of the stadium: 8 zones (3 entry gates,
// 3 concourses, 2 seating blocks) and the adjacency graph between them.
// This file has NO logic — just the initial data. Simulation (Phase 1b)
// and pathfinding (Phase 1c) operate on top of this.

// coords are arbitrary 0-1000 units for later SVG placement (Phase 4).
export const INITIAL_ZONES = {
  gate_a: {
    id: "gate_a",
    name: "Gate A",
    type: "entry_gate",
    capacity_pct: 35,
    trend: "stable",
    rate_per_min: 0.5,
    neighbors: ["concourse_south"],
    coords: { x: 80, y: 700 },
    amenities: [
      { type: "restroom", name: "Restroom A1", distance_m: 20 },
      { type: "water", name: "Water Station A", distance_m: 25 },
    ],
  },
  gate_c: {
    id: "gate_c",
    name: "Gate C",
    type: "entry_gate",
    capacity_pct: 55,
    trend: "rising",
    rate_per_min: 2,
    neighbors: ["concourse_north"],
    coords: { x: 500, y: 60 },
    amenities: [
      { type: "vegetarian_food", name: "Green Bites Stand", distance_m: 40 },
      { type: "restroom", name: "Restroom C2", distance_m: 15 },
    ],
  },
  gate_e: {
    id: "gate_e",
    name: "Gate E",
    type: "entry_gate",
    capacity_pct: 30,
    trend: "stable",
    rate_per_min: 0.3,
    neighbors: ["concourse_east"],
    coords: { x: 920, y: 700 },
    amenities: [
      { type: "medical", name: "First Aid Post E", distance_m: 30 },
      { type: "restroom", name: "Restroom E1", distance_m: 18 },
    ],
  },
  concourse_north: {
    id: "concourse_north",
    name: "North Concourse",
    type: "concourse",
    capacity_pct: 40,
    trend: "stable",
    rate_per_min: 1,
    neighbors: ["gate_c", "concourse_east", "concourse_south", "seating_block_204"],
    coords: { x: 500, y: 300 },
    amenities: [
      { type: "vegetarian_food", name: "Plant Power Grill", distance_m: 60 },
      { type: "water", name: "Water Station N", distance_m: 35 },
    ],
  },
  concourse_south: {
    id: "concourse_south",
    name: "South Concourse",
    type: "concourse",
    capacity_pct: 45,
    trend: "stable",
    rate_per_min: 1,
    neighbors: ["gate_a", "concourse_north", "seating_block_112"],
    coords: { x: 250, y: 500 },
    amenities: [
      { type: "restroom", name: "Restroom S1", distance_m: 25 },
      { type: "medical", name: "First Aid Post S", distance_m: 50 },
    ],
  },
  concourse_east: {
    id: "concourse_east",
    name: "East Concourse",
    type: "concourse",
    capacity_pct: 38,
    trend: "stable",
    rate_per_min: 1,
    neighbors: ["gate_e", "concourse_north", "seating_block_112", "seating_block_204"],
    coords: { x: 750, y: 500 },
    amenities: [
      { type: "vegetarian_food", name: "Green Bites East", distance_m: 45 },
      { type: "water", name: "Water Station E", distance_m: 20 },
    ],
  },
  seating_block_112: {
    id: "seating_block_112",
    name: "Seating Block 112",
    type: "seating_block",
    capacity_pct: 20,
    trend: "rising",
    rate_per_min: 1.5,
    neighbors: ["concourse_south", "concourse_east"],
    coords: { x: 400, y: 850 },
    amenities: [{ type: "restroom", name: "Restroom 112", distance_m: 10 }],
  },
  seating_block_204: {
    id: "seating_block_204",
    name: "Seating Block 204",
    type: "seating_block",
    capacity_pct: 25,
    trend: "rising",
    rate_per_min: 1.5,
    neighbors: ["concourse_north", "concourse_east"],
    coords: { x: 700, y: 850 },
    amenities: [{ type: "restroom", name: "Restroom 204", distance_m: 10 }],
  },
};

// Edge distances in meters, used for route total_distance_m.
// Keyed as "zoneA|zoneB" (order-independent lookup via helper below).
export const EDGE_DISTANCES = {
  "gate_a|concourse_south": 60,
  "gate_c|concourse_north": 60,
  "gate_e|concourse_east": 60,
  "concourse_north|concourse_east": 90,
  "concourse_north|concourse_south": 110,
  "concourse_north|seating_block_204": 70,
  "concourse_south|seating_block_112": 70,
  "concourse_east|seating_block_112": 100,
  "concourse_east|seating_block_204": 70,
};

export function edgeDistance(a, b) {
  return EDGE_DISTANCES[`${a}|${b}`] ?? EDGE_DISTANCES[`${b}|${a}`] ?? 50; // fallback
}

// Kickoff is simulated as "N minutes from server start" for demo purposes.
export const DEMO_MINUTES_TO_KICKOFF = 25;
