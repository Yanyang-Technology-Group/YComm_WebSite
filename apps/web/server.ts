import { EventEmitter } from 'node:events';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { dirname } from 'node:path';
import { Readable } from 'node:stream';
import type { ReadableStream as NodeReadableStream } from 'node:stream/web';
import { fileURLToPath } from 'node:url';
import next from 'next';
import { app } from '@ycomm/api';
import { attachRealtimeServer, WEBSOCKET_PATH } from '@ycomm/api/realtime';

const dev = process.argv.includes('--dev');
const hostname = process.env.HOST || '0.0.0.0';
const port = Number.parseInt(process.env.PORT ?? '3000', 10);
const dir = dirname(fileURLToPath(import.meta.url));

const DIRECT_PROXY_CARD_GO = /^\/api\/downloads\/cards\/[^/]+\/go$/;
const DIRECT_PROXY_RESOURCE_GO = /^\/api\/downloads\/resources\/[^/]+\/go$/;

function isDirectStreamRoute(pathname: string, method: string): boolean {
  if (method !== 'GET' && method !== 'HEAD') return false;
  return (
    pathname.startsWith('/api/uploads/') ||
    pathname === '/api/downloads/one-time' ||
    DIRECT_PROXY_CARD_GO.test(pathname) ||
    DIRECT_PROXY_RESOURCE_GO.test(pathname)
  );
}

function buildHeaders(req: IncomingMessage): Headers {
  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (value === undefined) continue;
    if (Array.isArray(value)) {
      for (const item of value) {
        headers.append(key, item);
      }
    } else {
      headers.set(key, value);
    }
  }
  return headers;
}

function copyResponseHeaders(source: Headers, target: ServerResponse): void {
  const setCookies =
    typeof source.getSetCookie === 'function' ? source.getSetCookie() : [];
  for (const [key, value] of source.entries()) {
    if (key.toLowerCase() === 'set-cookie') continue;
    target.setHeader(key, value);
  }
  if (setCookies.length > 0) {
    target.setHeader('set-cookie', setCookies);
  }
}

async function handleDirectApiStream(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const method = req.method ?? 'GET';
  const host = req.headers.host || `127.0.0.1:${port}`;
  const rawUrl = req.url ?? '/';
  const requestUrl = `http://${host}${rawUrl}`;

  const response = await app.fetch(
    new Request(requestUrl, {
      method,
      headers: buildHeaders(req),
    }),
  );

  res.statusCode = response.status;
  copyResponseHeaders(response.headers, res);

  if (!res.hasHeader('x-content-type-options')) {
    res.setHeader('x-content-type-options', 'nosniff');
  }

  if (method === 'HEAD' || !response.body) {
    res.end();
    return;
  }

  const nodeStream = Readable.fromWeb(response.body as unknown as NodeReadableStream);
  const cleanup = () => {
    if (!nodeStream.destroyed) nodeStream.destroy();
  };
  req.once('close', cleanup);
  nodeStream.once('error', () => {
    if (!res.headersSent) {
      res.statusCode = 502;
    }
    res.end();
  });
  nodeStream.pipe(res);
}

function applyBaselineSecurityHeaders(res: ServerResponse): void {
  if (!res.hasHeader('x-content-type-options')) {
    res.setHeader('x-content-type-options', 'nosniff');
  }
  if (!res.hasHeader('referrer-policy')) {
    res.setHeader('referrer-policy', 'strict-origin-when-cross-origin');
  }
  if (!res.hasHeader('x-frame-options')) {
    res.setHeader('x-frame-options', 'SAMEORIGIN');
  }
}

async function main(): Promise<void> {
  // Prevent Next 16's getRequestHandler() from auto-attaching a second upgrade
  // listener onto the real HTTP server (which destroys /api/ws sockets during
  // async auth). Our explicit upgrade router below owns /api/ws vs HMR.
  const nextApp = next({
    dev,
    hostname,
    port,
    dir,
    httpServer: new EventEmitter() as unknown as Server,
  });
  const handle = nextApp.getRequestHandler();
  await nextApp.prepare();
  const upgradeHandler = nextApp.getUpgradeHandler();

  const server = createServer(async (req, res) => {
    try {
      const rawUrl = req.url ?? '/';
      const parsed = new URL(rawUrl, `http://${req.headers.host || `127.0.0.1:${port}`}`);
      const method = req.method ?? 'GET';

      if (isDirectStreamRoute(parsed.pathname, method)) {
        await handleDirectApiStream(req, res);
        return;
      }

      if (!parsed.pathname.startsWith('/api/')) {
        applyBaselineSecurityHeaders(res);
      }

      await handle(req, res);
    } catch (error) {
      console.error('Unhandled request error in custom server:', error);
      if (!res.headersSent) {
        res.statusCode = 500;
        res.setHeader('content-type', 'text/plain; charset=utf-8');
        res.end('Internal Server Error');
      } else {
        res.end();
      }
    }
  });

  const realtime = attachRealtimeServer(server);

  server.on('upgrade', (req, socket, head) => {
    const pathname = req.url?.split('?')[0];
    if (pathname === WEBSOCKET_PATH) return;
    void upgradeHandler(req, socket, head);
  });

  let shuttingDown = false;
  const shutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`Received ${signal}, shutting down server...`);
    const forceTimer = setTimeout(() => {
      console.error('Forced shutdown after timeout');
      process.exit(1);
    }, 10_000);
    forceTimer.unref();

    void realtime
      .close()
      .catch((error: unknown) => {
        console.error('Error closing realtime server:', error);
      })
      .finally(() => {
        server.close(() => {
          clearTimeout(forceTimer);
          process.exit(0);
        });
      });
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));

  server.listen(port, hostname, () => {
    console.log(
      `YComm web server ready on http://${hostname === '0.0.0.0' ? '127.0.0.1' : hostname}:${port} (${dev ? 'dev' : 'prod'})`,
    );
  });
}

main().catch((error: unknown) => {
  console.error('Failed to start YComm web server:', error);
  process.exit(1);
});
