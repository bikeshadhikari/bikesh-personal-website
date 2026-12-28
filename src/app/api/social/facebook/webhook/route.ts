// Same webhook as /api/social/meta/webhook (either URL works in Meta's settings).
export { GET, POST } from '../../meta/webhook/route';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;
