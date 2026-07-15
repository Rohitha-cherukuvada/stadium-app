import { useState, useEffect, useRef, useCallback } from "react";
import { useStadiumState } from "./useStadiumState.js";
import { findRoute, checkReroute } from "./api.js";
import StadiumMap from "./StadiumMap.jsx";
import CountdownClock from "./CountdownClock.jsx";
import SeatFinder from "./SeatFinder.jsx";
import RouteExplanationPanel from "./RouteExplanationPanel.jsx";
import ChatPanel from "./ChatPanel.jsx";
import DemoControls from "./DemoControls.jsx";
import "./App.css";

// How often we proactively re-check an active route purely because time
// has passed (congestion can change even if the fan hasn't moved). Kept
// deliberately infrequent — the free Gemini tier caps at 20 requests/DAY
// total, and the immediate risk-triggered check (below) already covers
// the "AI reacts live to a spike" story instantly, without waiting for
// this timer. This is just a slow background safety net, not the main
// mechanism, precisely so it doesn't eat the daily quota during a demo.
const REROUTE_CHECK_INTERVAL_MS = 60000;
const POSITION_CHANGE_DEBOUNCE_MS = 300;

export default function App() {
  const { state, error: stateError } = useStadiumState();

  const [currentZoneId, setCurrentZoneId] = useState("gate_c");
  const [destinationZoneId, setDestinationZoneId] = useState("seating_block_112");
  const [routeDecision, setRouteDecision] = useState(null);
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeError, setRouteError] = useState(null);

  // Refs mirror the latest state so callbacks (interval ticks, debounced
  // effects) always see current values without having to be recreated
  // every render, and so we can detect "did this specific response
  // arrive after something newer was requested" and discard stale ones.
  const routeDecisionRef = useRef(null);
  const requestIdRef = useRef(0);
  const hasRequestedOnceRef = useRef(false);
  const recheckTimerRef = useRef(null);
  const riskCheckedRef = useRef(false);

  useEffect(() => {
    routeDecisionRef.current = routeDecision;
    if (routeDecision) hasRequestedOnceRef.current = true;
  }, [routeDecision]);

  // Single source of truth for (re)computing a route. Race-safe: if the
  // user changes position twice in quick succession, only the response
  // to the LAST request is ever applied, even if an earlier request
  // resolves after it (e.g. a slow Gemini call from a stale click).
  const recomputeRoute = useCallback(
    async ({ forceFresh = false } = {}) => {
      const myRequestId = ++requestIdRef.current;
      setRouteLoading(true);
      setRouteError(null);

      try {
        const previous = routeDecisionRef.current;
        const decision =
          !forceFresh && previous
            ? await checkReroute(currentZoneId, destinationZoneId, previous.route_id)
            : await findRoute(currentZoneId, destinationZoneId);

        if (myRequestId === requestIdRef.current) {
          setRouteDecision(decision);
        }
      } catch (err) {
        if (myRequestId === requestIdRef.current) {
          setRouteError(err.message);
          setRouteDecision(null);
        }
      } finally {
        if (myRequestId === requestIdRef.current) {
          setRouteLoading(false);
        }
      }
    },
    [currentZoneId, destinationZoneId]
  );

  // "Find my seat" button: always an explicit, fresh request — never
  // frames it as "checking if you're still on track," since the fan is
  // deliberately asking from scratch.
  const handleFindRoute = useCallback(() => recomputeRoute({ forceFresh: true }), [recomputeRoute]);

  // THE FIX: any time the fan's position or destination actually changes
  // — via the dropdowns OR by clicking a zone tile — we immediately
  // invalidate whatever route is currently shown (so the map can never
  // display a route that doesn't match "you are here") and kick off a
  // fresh reasoning call. Debounced slightly so rapid dropdown changes
  // don't fire a burst of Gemini calls.
  useEffect(() => {
    if (!hasRequestedOnceRef.current) return; // don't auto-fire before the fan's first explicit "Find my seat"

    setRouteDecision(null); // clear stale route immediately — this is the actual bug fix
    setRouteError(null);

    const timeout = setTimeout(() => {
      recomputeRoute({ forceFresh: false });
    }, POSITION_CHANGE_DEBOUNCE_MS);

    return () => clearTimeout(timeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentZoneId, destinationZoneId]);

  // Periodic proactive recheck purely on a timer — catches congestion
  // that changes while the fan's position/destination stay the same.
  useEffect(() => {
    if (!routeDecision) {
      clearInterval(recheckTimerRef.current);
      return;
    }

    recheckTimerRef.current = setInterval(() => {
      recomputeRoute({ forceFresh: false });
    }, REROUTE_CHECK_INTERVAL_MS);

    return () => clearInterval(recheckTimerRef.current);
  }, [routeDecision?.route_id, recomputeRoute]);

  // Immediate recheck trigger: if the live poll shows a zone on our
  // active route just entered zones_at_risk, don't wait for the next
  // timer tick — re-run the reasoning right away.
  useEffect(() => {
    if (!routeDecision || !state?.zones_at_risk?.length) {
      riskCheckedRef.current = false;
      return;
    }
    const routeSet = new Set(routeDecision.route);
    const riskOnRoute = state.zones_at_risk.some((zoneId) => routeSet.has(zoneId));

    if (riskOnRoute && !riskCheckedRef.current) {
      riskCheckedRef.current = true;
      recomputeRoute({ forceFresh: false });
    }
    if (!riskOnRoute) {
      riskCheckedRef.current = false;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state?.zones_at_risk]);

  // Clicking a zone tile simulates the fan having walked there. Just
  // updating currentZoneId is enough — the effect above handles clearing
  // the stale route and recomputing.
  function handleZoneClick(zoneId) {
    if (zoneId === currentZoneId) return;
    setCurrentZoneId(zoneId);
  }

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="app-title">
          <span className="app-title-mark">GATE SENSE</span>
          <span className="app-title-sub">Live stadium navigation</span>
        </div>
        <CountdownClock minutesToKickoff={state?.minutes_to_kickoff} />
      </header>

      {stateError && <div className="app-banner-error">Live data connection issue: {stateError}</div>}

      <main className="app-main">
        <StadiumMap zones={state?.zones} route={routeDecision?.route} currentZoneId={currentZoneId} onZoneClick={handleZoneClick} />

        <SeatFinder
          zones={state?.zones}
          currentZoneId={currentZoneId}
          destinationZoneId={destinationZoneId}
          onCurrentChange={setCurrentZoneId}
          onDestinationChange={setDestinationZoneId}
          onFindRoute={handleFindRoute}
          loading={routeLoading}
        />

        {routeError && <div className="app-banner-error">Couldn't find a route: {routeError}</div>}

        <RouteExplanationPanel decision={routeDecision} loading={routeLoading} />
      </main>

      <ChatPanel currentZoneId={currentZoneId} route={routeDecision?.route} />
      <DemoControls zones={state?.zones} />
    </div>
  );
}
