import "./CountdownClock.css";

function formatClock(minutesToKickoff) {
  const totalSeconds = Math.max(0, Math.round(minutesToKickoff * 60));
  const mm = Math.floor(totalSeconds / 60);
  const ss = totalSeconds % 60;
  return `${String(mm).padStart(2, "0")}:${String(ss).padStart(2, "0")}`;
}

export default function CountdownClock({ minutesToKickoff }) {
  if (minutesToKickoff == null) return null;
  const urgent = minutesToKickoff <= 10;
  return (
    <div className={`countdown ${urgent ? "countdown-urgent" : ""}`}>
      <span className="countdown-label">KICKOFF IN</span>
      <span className="countdown-clock">{formatClock(minutesToKickoff)}</span>
    </div>
  );
}
