// GET /api/lift-status
// NOT LIVE: no permitted official machine-readable feed for Les 3 Vallées lift/piste status has
// been confirmed (see docs/LIVE-STATUS.md). Returns live:false with official links, so the app
// treats every lift and piste as "unknown" (never open) in live routing.
export default async (): Promise<Response> =>
  Response.json(
    {
      live: false,
      provider: null,
      items: [],
      retrievedAt: new Date().toISOString(),
      note: 'No permitted official live status feed is connected yet, so a live route cannot be confirmed. Check the official pages.',
    },
    { headers: { 'Cache-Control': 'public, max-age=300' } },
  );
