// GET /api/lift-status?resort=<id>
// STUB: returns no lifts and live:false until a provider is chosen and verified (TODO.md).
export default async (req: Request): Promise<Response> => {
  const resortId = new URL(req.url).searchParams.get('resort');
  if (!resortId) return Response.json({ error: 'resort is required' }, { status: 400 });
  return Response.json({ resortId, live: false, lifts: [], updatedAt: null });
};
