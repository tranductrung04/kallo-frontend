import { parseStompBuffer, serializeStompFrame, type StompFrame } from './stompFrame';

export type RealtimeConnectionStatus = 'disconnected' | 'connecting' | 'connected';

export type StompSubscription = {
  destination: string;
  onMessage: (frame: StompFrame) => void;
};

export type StompClientOptions = {
  url: string;
  getToken: (forceRefresh: boolean) => Promise<string | null>;
  subscriptions: StompSubscription[];
  onStatusChange?: (status: RealtimeConnectionStatus) => void;
  onConnected?: (isReconnect: boolean) => void;
  onError?: (message: string) => void;
  WebSocketImpl?: typeof WebSocket;
};

const HEARTBEAT_MS = 10_000;
const BASE_RECONNECT_MS = 2_000;
const MAX_RECONNECT_MS = 30_000;

function extractHostHeader(wsUrl: string): string {
  const match = wsUrl.match(/^wss?:\/\/([^/:?#]+)/i);
  return match?.[1] || 'localhost';
}

function parseHeartbeatHeader(raw?: string): { serverOutgoingMs: number; serverIncomingMs: number } {
  if (!raw) {
    return { serverOutgoingMs: 0, serverIncomingMs: 0 };
  }
  const parts = raw.split(',').map((s) => Number(s.trim()));
  const sx = Number.isFinite(parts[0]) && parts[0] > 0 ? parts[0] : 0;
  const sy = Number.isFinite(parts[1]) && parts[1] > 0 ? parts[1] : 0;
  return { serverOutgoingMs: sx, serverIncomingMs: sy };
}

function coerceMessageDataToString(data: unknown): string {
  if (typeof data === 'string') return data;
  if (data instanceof ArrayBuffer) {
    const view = new Uint8Array(data);
    let out = '';
    for (let i = 0; i < view.length; i++) {
      out += String.fromCharCode(view[i]);
    }
    return out;
  }
  return '';
}

/**
 * Client STOMP 1.2 chạy trên native WebSocket chuẩn của React Native / Web,
 * hỗ trợ heartbeat, xác thực JWT trong CONNECT header, auto-reconnect backoff,
 * và làm mới token khi backend đóng phiên (`1008 POLICY_VIOLATION`).
 */
export class StompRealtimeClient {
  private readonly options: StompClientOptions;
  private socket: WebSocket | null = null;
  private status: RealtimeConnectionStatus = 'disconnected';
  private running = false;
  private manualStop = false;
  private hasConnectedBefore = false;
  private forceRefreshNext = false;
  private reconnectAttempt = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private outgoingHeartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private incomingWatchdogTimer: ReturnType<typeof setInterval> | null = null;
  private lastReceivedAt = 0;
  private buffer = '';
  private subscriptionsById = new Map<string, StompSubscription>();
  private subscriptionsByDest = new Map<string, StompSubscription>();
  private stompConnected = false;

  constructor(options: StompClientOptions) {
    this.options = options;
  }

  public start(): void {
    if (this.running) return;
    this.running = true;
    this.manualStop = false;
    this.clearReconnectTimer();
    void this.connect();
  }

  public stop(): void {
    this.manualStop = true;
    this.running = false;
    this.clearReconnectTimer();
    this.clearHeartbeatTimers();
    this.buffer = '';

    const activeSocket = this.socket;
    this.socket = null;

    if (activeSocket) {
      if (this.stompConnected && activeSocket.readyState === 1) {
        try {
          activeSocket.send(serializeStompFrame('DISCONNECT', { receipt: 'disconnect-0' }));
        } catch {
          // Ignore send errors while tearing down
        }
      }
      this.stompConnected = false;
      try {
        activeSocket.close(1000, 'Client disconnect');
      } catch {
        // Ignore close errors
      }
    }

    this.stompConnected = false;
    this.setStatus('disconnected');
  }

  public getStatus(): RealtimeConnectionStatus {
    return this.status;
  }

  private setStatus(next: RealtimeConnectionStatus): void {
    if (this.status === next) return;
    this.status = next;
    this.options.onStatusChange?.(next);
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private clearHeartbeatTimers(): void {
    if (this.outgoingHeartbeatTimer !== null) {
      clearInterval(this.outgoingHeartbeatTimer);
      this.outgoingHeartbeatTimer = null;
    }
    if (this.incomingWatchdogTimer !== null) {
      clearInterval(this.incomingWatchdogTimer);
      this.incomingWatchdogTimer = null;
    }
  }

  private async connect(): Promise<void> {
    if (!this.running || this.manualStop) return;
    if (this.socket) return;

    this.setStatus('connecting');

    const forceRefresh = this.forceRefreshNext;
    this.forceRefreshNext = false;

    let token: string | null = null;
    try {
      token = await this.options.getToken(forceRefresh);
    } catch {
      token = null;
    }

    if (!this.running || this.manualStop) return;

    if (!token) {
      this.running = false;
      this.setStatus('disconnected');
      return;
    }

    const WebSocketCtor = this.options.WebSocketImpl ?? WebSocket;
    let ws: WebSocket;
    try {
      ws = new WebSocketCtor(this.options.url, ['v12.stomp', 'v11.stomp']);
    } catch (err) {
      this.options.onError?.(err instanceof Error ? err.message : 'Không thể khởi tạo WebSocket');
      this.setStatus('disconnected');
      this.scheduleReconnect();
      return;
    }

    this.socket = ws;
    this.buffer = '';
    this.stompConnected = false;
    this.lastReceivedAt = Date.now();

    ws.onopen = () => {
      if (this.socket !== ws || !this.running || this.manualStop) return;
      try {
        ws.send(
          serializeStompFrame('CONNECT', {
            'accept-version': '1.2,1.1',
            host: extractHostHeader(this.options.url),
            'heart-beat': `${HEARTBEAT_MS},${HEARTBEAT_MS}`,
            Authorization: `Bearer ${token}`,
          })
        );
      } catch (err) {
        this.options.onError?.(
          err instanceof Error ? err.message : 'Không thể gửi khung STOMP CONNECT'
        );
        try {
          ws.close();
        } catch {
          // ignore
        }
      }
    };

    ws.onmessage = (event: { data?: unknown }) => {
      if (this.socket !== ws || !this.running || this.manualStop) return;
      this.lastReceivedAt = Date.now();
      const chunk = coerceMessageDataToString(event.data);
      if (!chunk) return;

      const { frames, remainder } = parseStompBuffer(this.buffer + chunk);
      this.buffer = remainder;

      for (const frame of frames) {
        this.handleFrame(ws, frame);
      }
    };

    ws.onerror = () => {
      if (this.socket !== ws || !this.running || this.manualStop) return;
      this.options.onError?.('Lỗi kết nối WebSocket');
    };

    ws.onclose = (event: { code?: number }) => {
      if (this.socket !== ws) return;
      this.socket = null;
      this.stompConnected = false;
      this.clearHeartbeatTimers();
      this.setStatus('disconnected');

      if (!this.running || this.manualStop) return;

      // Backend đóng kết nối bằng CloseStatus.POLICY_VIOLATION (1008) khi token hết hạn hoặc bị evict
      if (event?.code === 1008) {
        this.forceRefreshNext = true;
      }

      this.scheduleReconnect();
    };
  }

  private handleFrame(ws: WebSocket, frame: StompFrame): void {
    if (frame.command === 'CONNECTED') {
      this.stompConnected = true;
      this.reconnectAttempt = 0;

      const { serverOutgoingMs, serverIncomingMs } = parseHeartbeatHeader(
        frame.headers['heart-beat']
      );
      this.startHeartbeats(ws, serverOutgoingMs, serverIncomingMs);

      this.subscriptionsById.clear();
      this.subscriptionsByDest.clear();
      this.options.subscriptions.forEach((sub, idx) => {
        const subId = `sub-${idx}`;
        this.subscriptionsById.set(subId, sub);
        this.subscriptionsByDest.set(sub.destination, sub);
        try {
          ws.send(
            serializeStompFrame('SUBSCRIBE', {
              id: subId,
              destination: sub.destination,
              ack: 'auto',
            })
          );
        } catch {
          // ignore subscribe send failure; close handler will reconnect
        }
      });

      const isReconnect = this.hasConnectedBefore;
      this.hasConnectedBefore = true;
      this.setStatus('connected');
      this.options.onConnected?.(isReconnect);
      return;
    }

    if (frame.command === 'MESSAGE') {
      const sub =
        (frame.headers.subscription
          ? this.subscriptionsById.get(frame.headers.subscription)
          : undefined) ??
        (frame.headers.destination
          ? this.subscriptionsByDest.get(frame.headers.destination)
          : undefined);
      sub?.onMessage(frame);
      return;
    }

    if (frame.command === 'ERROR') {
      this.options.onError?.(frame.headers.message || frame.body || 'STOMP ERROR');
      this.forceRefreshNext = true;
      try {
        ws.close();
      } catch {
        // ignore
      }
    }
  }

  private startHeartbeats(
    ws: WebSocket,
    serverOutgoingMs: number,
    serverIncomingMs: number
  ): void {
    this.clearHeartbeatTimers();

    const outgoingInterval = serverIncomingMs > 0 ? Math.max(HEARTBEAT_MS, serverIncomingMs) : 0;
    if (outgoingInterval > 0) {
      this.outgoingHeartbeatTimer = setInterval(() => {
        if (this.socket !== ws || !this.stompConnected || ws.readyState !== 1) return;
        try {
          ws.send('\n');
        } catch {
          // ignore
        }
      }, outgoingInterval);
    }

    const incomingInterval = serverOutgoingMs > 0 ? Math.max(HEARTBEAT_MS, serverOutgoingMs) : 0;
    if (incomingInterval > 0) {
      const maxSilenceMs = incomingInterval * 2.5;
      this.incomingWatchdogTimer = setInterval(() => {
        if (this.socket !== ws || !this.stompConnected) return;
        if (Date.now() - this.lastReceivedAt > maxSilenceMs) {
          this.options.onError?.('WebSocket heartbeat timeout');
          try {
            ws.close();
          } catch {
            // ignore
          }
        }
      }, incomingInterval);
    }
  }

  private scheduleReconnect(): void {
    if (!this.running || this.manualStop) return;
    if (this.reconnectTimer !== null) return;

    const base = Math.min(MAX_RECONNECT_MS, BASE_RECONNECT_MS * Math.pow(2, this.reconnectAttempt));
    const jitter = Math.round(base * 0.2 * Math.random());
    const delay = Math.min(MAX_RECONNECT_MS, base + jitter);
    this.reconnectAttempt += 1;

    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      void this.connect();
    }, delay);
  }
}
