// api.js
//
// Thin fetch wrappers over the backend. Every route/chat call here hits a
// real endpoint that makes a fresh Gemini call server-side — nothing here
// caches or fakes a response. See server/gemini.js and server/chat.js for
// the actual reasoning + prompt design.

const BASE = ""; // relative — Vite dev proxy forwards /api/*, and Phase 5 serves this same-origin

async function handleResponse(res) {
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(data?.error || `Request failed with status ${res.status}`);
  }
  return data;
}

export async function fetchState() {
  const res = await fetch(`${BASE}/api/state`);
  return handleResponse(res);
}

export async function fetchCandidateRoutes(from, to) {
  const res = await fetch(`${BASE}/api/routes?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`);
  return handleResponse(res);
}

export async function findRoute(from, to) {
  const res = await fetch(`${BASE}/api/find-route`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ from, to }),
  });
  return handleResponse(res);
}

export async function checkReroute(from, to, currentRouteId) {
  const res = await fetch(`${BASE}/api/check-reroute`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ from, to, current_route_id: currentRouteId }),
  });
  return handleResponse(res);
}

export async function askQuestion(from, message, route) {
  const res = await fetch(`${BASE}/api/ask`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ from, message, route }),
  });
  return handleResponse(res);
}

export async function triggerSpike(zoneId) {
  const res = await fetch(`${BASE}/api/demo/spike`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ zoneId }),
  });
  return handleResponse(res);
}

export async function advanceKickoff(minutes) {
  const res = await fetch(`${BASE}/api/demo/advance-kickoff`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ minutes }),
  });
  return handleResponse(res);
}
