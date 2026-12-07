import {
  decodeUtf8FromBytes,
  encodeUtf8ToBytes,
  parseStompBuffer,
  serializeStompFrame,
  type StompFrame,
} from './stompFrame';

export type RealtimeConnectionStatus = 'disconnected' | 'connecting' | 'connected';

export type StompSubscription = {
  destination: string;
  onMessage: (frame: StompFrame) => void;
};

export type StompClientOptions = {
  url: string;
  headers?: Record<string, string>;
  forceBinaryFrames?: boolean;
  appendMissingNullOnIncoming?: boolean;
  getToken: (forceRefresh: boolean) => Promise<string | null>;
  subscriptions?: StompSubscription[];
  onStatusChange?: (status: RealtimeConnectionStatus) => void;
  onConnected?: (isReconnect: boolean) => void;
  onError?: (message: string) => void;
  WebSocketImpl?: typeof WebSocket;
};

const HEARTBEAT_MS = 10_000;
const STOMP_CONNECT_TIMEOUT_MS = 10_000;
const BASE_RECONNECT_MS = 3_000;
const MAX_RECONNECT_MS = 60_000;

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
    return decodeUtf8FromBytes(new Uint8Array(data));
  }
  if (ArrayBuffer.isView(data)) {
    return decodeUtf8FromBytes(new Uint8Array(data.buffer, data.byteOffset, data.byteLength));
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
  private stompConnectTimer: ReturnType<typeof setTimeout> | null = null;
  private outgoingHeartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private incomingWatchdogTimer: ReturnType<typeof setInterval> | null = null;
  private lastReceivedAt = 0;
  private buffer = '';
  private nextSubSeq = 0;
  private dynamicSubscriptions = new Map<
    string,
    { subId: string; handlers: Set<(frame: StompFrame) => void> }
  >();
  private destinationBySubId = new Map<string, string>();
  private stompConnected = false;

  constructor(options: StompClientOptions) {
    this.options = options;
    for (const sub of options.subscriptions ?? []) {
      this.registerSubscription(sub.destination, sub.onMessage);
    }
  }

  public addSubscription(
    destination: string,
    onMessage: (frame: StompFrame) => void
  ): () => void {
    const isNewDest = !this.dynamicSubscriptions.has(destination);
    const entry = this.registerSubscription(destination, onMessage);

    if (isNewDest && this.stompConnected && this.socket && this.socket.readyState === 1) {
      this.sendSubscribeFrame(this.socket, entry.subId, destination);
    }

    return () => {
      const current = this.dynamicSubscriptions.get(destination);
      if (!current) return;
      current.handlers.delete(onMessage);
      if (current.handlers.size === 0) {
        this.dynamicSubscriptions.delete(destination);
        this.destinationBySubId.delete(current.subId);
        if (this.stompConnected && this.socket && this.socket.readyState === 1) {
          try {
            this.sendRaw(
              this.socket,
              serializeStompFrame('UNSUBSCRIBE', { id: current.subId })
            );
          } catch {
            // Ignore unsubscribe send errors
          }
        }
      }
    };
  }

  private registerSubscription(
    destination: string,
    onMessage: (frame: StompFrame) => void
  ): { subId: string; handlers: Set<(frame: StompFrame) => void> } {
    let entry = this.dynamicSubscriptions.get(destination);
    if (!entry) {
      const subId = `sub-${this.nextSubSeq++}`;
      entry = { subId, handlers: new Set() };
      this.dynamicSubscriptions.set(destination, entry);
      this.destinationBySubId.set(subId, destination);
    }
    entry.handlers.add(onMessage);
    return entry;
  }

  private sendSubscribeFrame(ws: WebSocket, subId: string, destination: string): void {
    try {
      this.sendRaw(
        ws,
        serializeStompFrame('SUBSCRIBE', {
          id: subId,
          destination,
          ack: 'auto',
        })
      );
    } catch {
      // ignore subscribe send failure; close handler will reconnect
    }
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
    this.clearStompConnectTimer();
    this.clearHeartbeatTimers();
    this.buffer = '';

    const activeSocket = this.socket;
    this.socket = null;

    if (activeSocket) {
      if (this.stompConnected && activeSocket.readyState === 1) {
        try {
          this.sendRaw(
            activeSocket,
            serializeStompFrame('DISCONNECT', { receipt: 'disconnect-0' })
          );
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

  private clearStompConnectTimer(): void {
    if (this.stompConnectTimer !== null) {
      clearTimeout(this.stompConnectTimer);
      this.stompConnectTimer = null;
    }
  }

  private sendRaw(ws: WebSocket, payload: string): void {
    if (this.options.forceBinaryFrames) {
      ws.send(encodeUtf8ToBytes(payload));
      return;
    }
    ws.send(payload);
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
      const hasCustomHeaders =
        Boolean(this.options.headers) && Object.keys(this.options.headers ?? {}).length > 0;
      ws = hasCustomHeaders
        ? new (WebSocketCtor as unknown as new (
            url: string,
            protocols: string[],
            options: { headers: Record<string, string> }
          ) => WebSocket)(this.options.url, ['v12.stomp', 'v11.stomp'], {
            headers: this.options.headers!,
          })
        : new WebSocketCtor(this.options.url, ['v12.stomp', 'v11.stomp']);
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
    let hadSocketError = false;
    let lastErrorMessage = '';

    ws.onopen = () => {
      if (this.socket !== ws || !this.running || this.manualStop) return;
      try {
        this.sendRaw(
          ws,
          serializeStompFrame('CONNECT', {
            'accept-version': '1.2,1.1',
            host: extractHostHeader(this.options.url),
            'heart-beat': `${HEARTBEAT_MS},${HEARTBEAT_MS}`,
            Authorization: `Bearer ${token}`,
          })
        );
        this.clearStompConnectTimer();
        this.stompConnectTimer = setTimeout(() => {
          this.stompConnectTimer = null;
          if (this.socket !== ws || this.stompConnected || !this.running || this.manualStop) return;
          this.options.onError?.('STOMP CONNECTED timeout');
          try {
            ws.close();
          } catch {
            // ignore
          }
        }, STOMP_CONNECT_TIMEOUT_MS);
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
      let chunk = coerceMessageDataToString(event.data);
      if (!chunk) return;

      if (
        this.options.appendMissingNullOnIncoming &&
        !/^[\r\n]+$/.test(chunk) &&
        !chunk.endsWith('\0')
      ) {
        chunk = `${chunk}\0`;
      }

      const { frames, remainder } = parseStompBuffer(this.buffer + chunk);
      this.buffer = remainder;

      for (const frame of frames) {
        this.handleFrame(ws, frame);
      }
    };

    ws.onerror = (event: { message?: string }) => {
      if (this.socket !== ws || !this.running || this.manualStop) return;
      hadSocketError = true;
      if (typeof event?.message === 'string' && event.message.trim()) {
        lastErrorMessage = event.message.trim();
      }
    };

    ws.onclose = (event: { code?: number; reason?: string }) => {
      if (this.socket !== ws) return;
      this.socket = null;
      this.stompConnected = false;
      this.clearStompConnectTimer();
      this.clearHeartbeatTimers();
      this.setStatus('disconnected');

      if (!this.running || this.manualStop) return;

      const code = event?.code;
      const reason = (event?.reason || lastErrorMessage || '').trim();
      if (hadSocketError || (code !== undefined && code !== 1000 && code !== 1001)) {
        this.options.onError?.(
          `WebSocket closed (code=${code ?? 'unknown'}, url=${this.options.url})${
            reason ? `: ${reason}` : ''
          }`
        );
      }

      // Backend đóng kết nối bằng CloseStatus.POLICY_VIOLATION (1008) khi token hết hạn hoặc bị evict
      if (code === 1008) {
        this.forceRefreshNext = true;
      }

      const minDelayMs = /\b429\b|too many requests/i.test(reason) ? 30_000 : 0;
      this.scheduleReconnect(minDelayMs);
    };
  }

  private handleFrame(ws: WebSocket, frame: StompFrame): void {
    if (frame.command === 'CONNECTED') {
      this.stompConnected = true;
      this.clearStompConnectTimer();
      this.reconnectAttempt = 0;

      const { serverOutgoingMs, serverIncomingMs } = parseHeartbeatHeader(
        frame.headers['heart-beat']
      );
      this.startHeartbeats(ws, serverOutgoingMs, serverIncomingMs);

      this.destinationBySubId.clear();
      this.dynamicSubscriptions.forEach((entry, destination) => {
        this.destinationBySubId.set(entry.subId, destination);
        this.sendSubscribeFrame(ws, entry.subId, destination);
      });

      const isReconnect = this.hasConnectedBefore;
      this.hasConnectedBefore = true;
      this.setStatus('connected');
      this.options.onConnected?.(isReconnect);
      return;
    }

    if (frame.command === 'MESSAGE') {
      const destFromSub = frame.headers.subscription
        ? this.destinationBySubId.get(frame.headers.subscription)
        : undefined;
      const destination = destFromSub ?? frame.headers.destination;
      if (!destination) return;
      const entry = this.dynamicSubscriptions.get(destination);
      if (!entry) return;
      for (const handler of Array.from(entry.handlers)) {
        try {
          handler(frame);
        } catch {
          // Isolate handler errors across subscribers
        }
      }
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
          this.sendRaw(ws, '\n');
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

  private scheduleReconnect(minDelayMs = 0): void {
    if (!this.running || this.manualStop) return;
    if (this.reconnectTimer !== null) return;

    const base = Math.min(MAX_RECONNECT_MS, BASE_RECONNECT_MS * Math.pow(2, this.reconnectAttempt));
    const jitter = Math.round(base * 0.2 * Math.random());
    const delay = Math.max(minDelayMs, Math.min(MAX_RECONNECT_MS, base + jitter));
    this.reconnectAttempt += 1;

    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      void this.connect();
    }, delay);
  }
}
