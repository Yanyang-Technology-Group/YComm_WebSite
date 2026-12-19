import { app } from '@ycomm/api';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const handler = (request: Request): Response | Promise<Response> => app.fetch(request);

export {
  handler as GET,
  handler as POST,
  handler as PUT,
  handler as PATCH,
  handler as DELETE,
  handler as HEAD,
  handler as OPTIONS,
};
