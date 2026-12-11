import { useEffect, useState } from 'react';
import { getOperationsToday, type OperationsToday } from '../services/operations';

/**
 * 지금 할 일 counts for the PC sidebar badges. Refetches when `refreshKey` changes
 * (the screen the manager is on), so a badge drops after the work is done elsewhere.
 */
export function useOperationsToday(crewId: number | null | undefined, enabled: boolean, refreshKey: string): OperationsToday | null {
  const [today, setToday] = useState<OperationsToday | null>(null);
  useEffect(() => {
    if (!enabled || !crewId) return;
    let alive = true;
    getOperationsToday(crewId)
      .then(value => { if (alive) setToday(value); })
      // Badges are a hint; the screens themselves still show the work.
      .catch(() => { if (alive) setToday(null); });
    return () => { alive = false; };
  }, [crewId, enabled, refreshKey]);
  return enabled && crewId ? today : null;
}
