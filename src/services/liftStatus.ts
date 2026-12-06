export type LiftState = 'open' | 'closed' | 'hold' | 'unknown';

export interface LiftStatus {
  lift: string;
  state: LiftState;
}

export interface LiftStatusResponse {
  resortId: string;
  /** false while the function only returns stub data */
  live: boolean;
  lifts: LiftStatus[];
  updatedAt: string | null;
}

/**
 * Lift status via /api/lift-status. The function is a STUB: no data provider
 * has been chosen or verified yet (see TODO.md).
 */
export async function getLiftStatus(resortId: string): Promise<LiftStatusResponse> {
  const res = await fetch(`/api/lift-status?resort=${encodeURIComponent(resortId)}`);
  if (!res.ok) throw new Error(`Lift status request failed: ${res.status}`);
  return (await res.json()) as LiftStatusResponse;
}
