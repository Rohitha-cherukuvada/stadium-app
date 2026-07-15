import { useState } from "react";
import { triggerSpike, advanceKickoff } from "./api.js";
import "./DemoControls.css";

export default function DemoControls({ zones }) {
  const [open, setOpen] = useState(false);
  const [selectedZone, setSelectedZone] = useState("");

  if (!zones) return null;

  const zoneList = Object.values(zones).sort((a, b) => a.name.localeCompare(b.name));

  return (
    <div className="demo-controls">
      <button className="demo-toggle" onClick={() => setOpen((v) => !v)} aria-label="Demo controls">
        ⚙
      </button>

      {open && (
        <div className="demo-panel">
          <p className="demo-title">Demo controls</p>

          <div className="demo-row">
            <select value={selectedZone} onChange={(e) => setSelectedZone(e.target.value)}>
              <option value="">Random zone</option>
              {zoneList.map((z) => (
                <option key={z.id} value={z.id}>
                  {z.name}
                </option>
              ))}
            </select>
            <button onClick={() => triggerSpike(selectedZone || undefined)}>Force spike</button>
          </div>

          <div className="demo-row">
            <button onClick={() => advanceKickoff(5)}>Skip 5 min</button>
            <button onClick={() => advanceKickoff(15)}>Skip 15 min</button>
          </div>
        </div>
      )}
    </div>
  );
}
