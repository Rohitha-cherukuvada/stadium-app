import Dropdown from "./Dropdown.jsx";
import "./SeatFinder.css";

export default function SeatFinder({
  zones,
  currentZoneId,
  destinationZoneId,
  onCurrentChange,
  onDestinationChange,
  onFindRoute,
  loading,
}) {
  if (!zones) return null;

  const zoneList = Object.values(zones).sort((a, b) => a.name.localeCompare(b.name));
  const currentOptions = zoneList.map((z) => ({ value: z.id, label: z.name }));
  const destinationOptions = zoneList
    .filter((z) => z.type === "seating_block")
    .map((z) => ({ value: z.id, label: z.name }));

  return (
    <div className="seat-finder">
      <div className="finder-field">
        <span className="finder-label">I am at</span>
        <Dropdown value={currentZoneId} options={currentOptions} onChange={onCurrentChange} ariaLabel="Your current location" />
      </div>

      <div className="finder-field">
        <span className="finder-label">My seat is near</span>
        <Dropdown
          value={destinationZoneId}
          options={destinationOptions}
          onChange={onDestinationChange}
          ariaLabel="Your destination seating block"
        />
      </div>

      <button className="finder-go" onClick={onFindRoute} disabled={loading}>
        {loading ? "Finding…" : "Find my seat"}
      </button>
    </div>
  );
}
