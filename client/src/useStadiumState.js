import { useEffect, useRef, useState } from "react";
import { fetchState } from "./api.js";

const POLL_INTERVAL_MS = 4000;

// Polls /api/state on an interval. Returns the latest snapshot plus a
// loading/error flag for the very first fetch only — subsequent polling
// failures are logged but don't blank out the UI (a fan mid-navigation
// shouldn't lose their map because of one dropped request).
export function useStadiumState() {
  const [state, setState] = useState(null);
  const [error, setError] = useState(null);
  const timerRef = useRef(null);

  useEffect(() => {
    let cancelled = false;

    async function poll() {
      try {
        const data = await fetchState();
        if (!cancelled) {
          setState(data);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) {
          console.error("Failed to fetch /api/state:", err.message);
          setError(err.message);
        }
      }
    }

    poll();
    timerRef.current = setInterval(poll, POLL_INTERVAL_MS);

    return () => {
      cancelled = true;
      clearInterval(timerRef.current);
    };
  }, []);

  return { state, error, loading: state === null && error === null };
}
