import "./RouteExplanationPanel.css";

const URGENCY_COPY = {
  normal: "ROUTE CONFIRMED",
  watch: "WORTH WATCHING",
  reroute_alert: "REROUTING YOU",
};

export default function RouteExplanationPanel({ decision, loading }) {
  if (loading) {
    return (
      <div className="explain-panel explain-loading">
        <span className="explain-eyebrow">CALCULATING</span>
        <p className="explain-text">Reasoning over live congestion data…</p>
      </div>
    );
  }

  if (!decision) {
    return (
      <div className="explain-panel explain-empty">
        <p className="explain-text">Pick where you are and where you're headed, then find your seat.</p>
      </div>
    );
  }

  const urgency = decision.urgency || "normal";
  const isAlert = urgency === "reroute_alert";

  return (
    // key={} forces a remount on every new explanation so the reveal
    // animation replays each time Gemini re-reasons — the visible proof
    // this isn't a static string.
    <div key={decision.explanation} className={`explain-panel urgency-${urgency}`}>
      {decision.mock && <p className="explain-mock-banner">⚠ MOCK MODE — not a real Gemini call</p>}
      <div className="explain-header">
        <span className="explain-eyebrow">{URGENCY_COPY[urgency] || URGENCY_COPY.normal}</span>
        <span className={`explain-confidence confidence-${decision.confidence}`}>
          {decision.confidence?.toUpperCase()} CONFIDENCE
        </span>
      </div>
      {isAlert && <p className="explain-alert-banner">Rerouting you — here's why</p>}
      <p className="explain-text">{decision.explanation}</p>
      <div className="explain-meta">
        <span>Route {decision.route_id}</span>
        <span>·</span>
        <span>{decision.total_distance_m}m</span>
      </div>
    </div>
  );
}
