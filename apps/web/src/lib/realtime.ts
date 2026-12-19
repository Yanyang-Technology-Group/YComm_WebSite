export interface RealtimeEventPayload {
  type: 'ready' | 'notification.changed' | string;
  data?: Record<string, unknown>;
}

export interface RealtimeClientOptions {
  onEvent: (event: RealtimeEventPayload) => void;
  onStatusChange?: (connected: boolean) => void;
}

/**
 * Connect to `/api/ws` (Cookie-authenticated, server-events-only).
 * Never sends any frame to the server (server closes with 1008 on client messages).
 */
export function connectRealtime(options: RealtimeClientOptions): () => void {
  if (typeof window === 'undefined') return () => {};

  let disposed = false;
  let socket: WebSocket | null = null;
  let reconnectTimer: number | null = null;
  let attempt = 0;

  const scheduleReconnect = () => {
    if (disposed || reconnectTimer !== null) return;
    const base = Math.min(30_000, 1000 * 2 ** attempt);
    attempt = Math.min(attempt + 1, 6);
    const jitter = Math.floor(Math.random() * 500);
    reconnectTimer = window.setTimeout(() => {
      reconnectTimer = null;
      connect();
    }, base + jitter);
  };

  const connect = () => {
    if (disposed) return;
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${protocol}//${window.location.host}/api/ws`;
    try {
      socket = new WebSocket(url);
    } catch {
      scheduleReconnect();
      return;
    }

    socket.addEventListener('open', () => {
      attempt = 0;
      options.onStatusChange?.(true);
    });

    socket.addEventListener('message', (event) => {
      try {
        const parsed = JSON.parse(String(event.data)) as RealtimeEventPayload;
        options.onEvent(parsed);
      } catch {
        // ignore malformed payloads
      }
    });

    socket.addEventListener('close', (event) => {
      socket = null;
      options.onStatusChange?.(false);
      // 1008 = policy violation (session invalid / device unverified / forbidden) — do not loop.
      if (event.code === 1008 || disposed) return;
      scheduleReconnect();
    });

    socket.addEventListener('error', () => {
      // let close handler trigger backoff
    });
  };

  connect();

  return () => {
    disposed = true;
    if (reconnectTimer !== null) {
      window.clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    if (socket) {
      socket.close();
      socket = null;
    }
  };
}
