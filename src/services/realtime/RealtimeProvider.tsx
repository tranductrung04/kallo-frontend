import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { AuthContext } from '@/features/auth/AuthProvider';
import { IS_DEMO_MODE } from '@/features/auth/localAccount';
import { API_BASE_URL, refreshAccessToken } from '@/services/api/client';
import { getAccessToken } from '@/services/api/tokenStorage';
import { StompRealtimeClient, type RealtimeConnectionStatus } from './stompClient';
import { isJwtExpiringSoon, resolveWebSocketUrl, type StompFrame } from './stompFrame';

export type RealtimeMessageEnvelope<T = Record<string, unknown>> = {
  type: string;
  version: number;
  ts: string;
  payload: T;
};

export function parseRealtimeMessage<T = Record<string, unknown>>(
  body: string
): RealtimeMessageEnvelope<T> | null {
  if (!body) return null;
  try {
    const parsed = JSON.parse(body) as Partial<RealtimeMessageEnvelope<T>>;
    if (!parsed || typeof parsed.type !== 'string') return null;
    return {
      type: parsed.type,
      version: typeof parsed.version === 'number' ? parsed.version : 1,
      ts: typeof parsed.ts === 'string' ? parsed.ts : new Date().toISOString(),
      payload:
        parsed.payload && typeof parsed.payload === 'object'
          ? (parsed.payload as T)
          : ({} as T),
    };
  } catch {
    return null;
  }
}

export type RealtimeContextValue = {
  status: RealtimeConnectionStatus;
  subscribe: (destination: string, onMessage: (frame: StompFrame) => void) => () => void;
  addReconnectListener: (listener: () => void) => () => void;
};

export const RealtimeContext = createContext<RealtimeContextValue | null>(null);

export function RealtimeProvider({ children }: React.PropsWithChildren) {
  const auth = useContext(AuthContext);
  const activeUserId = auth?.user?.id ?? null;
  const authStatus = auth?.status ?? 'loading';
  const emailVerified = auth?.user?.emailVerified;

  const [status, setStatus] = useState<RealtimeConnectionStatus>('disconnected');
  const clientRef = useRef<StompRealtimeClient | null>(null);
  const subscriptionsRef = useRef<Map<string, Set<(frame: StompFrame) => void>>>(new Map());
  const clientUnsubsRef = useRef<Array<() => void>>([]);
  const reconnectListenersRef = useRef<Set<() => void>>(new Set());

  const subscribe = useCallback(
    (destination: string, onMessage: (frame: StompFrame) => void): (() => void) => {
      let handlers = subscriptionsRef.current.get(destination);
      if (!handlers) {
        handlers = new Set();
        subscriptionsRef.current.set(destination, handlers);
      }
      handlers.add(onMessage);

      let unsubFromClient: (() => void) | null = null;
      if (clientRef.current) {
        unsubFromClient = clientRef.current.addSubscription(destination, onMessage);
      }

      return () => {
        const set = subscriptionsRef.current.get(destination);
        if (set) {
          set.delete(onMessage);
          if (set.size === 0) {
            subscriptionsRef.current.delete(destination);
          }
        }
        unsubFromClient?.();
      };
    },
    []
  );

  const addReconnectListener = useCallback((listener: () => void): (() => void) => {
    reconnectListenersRef.current.add(listener);
    return () => {
      reconnectListenersRef.current.delete(listener);
    };
  }, []);

  useEffect(() => {
    if (
      IS_DEMO_MODE ||
      authStatus !== 'signedIn' ||
      !activeUserId ||
      emailVerified === false
    ) {
      setStatus('disconnected');
      return;
    }

    const wsUrl = resolveWebSocketUrl(
      API_BASE_URL,
      process.env.EXPO_PUBLIC_WS_URL,
      Platform.OS === 'android'
    );

    let lastLoggedError = '';
    let repeatedErrorCount = 0;

    const client = new StompRealtimeClient({
      url: wsUrl,
      forceBinaryFrames: Platform.OS !== 'web',
      appendMissingNullOnIncoming: Platform.OS !== 'web',
      headers:
        Platform.OS !== 'web' && /ngrok/i.test(wsUrl)
          ? { 'ngrok-skip-browser-warning': 'true' }
          : undefined,
      getToken: async (forceRefresh) => {
        let token = await getAccessToken();
        if (forceRefresh || !token || isJwtExpiringSoon(token, 30_000)) {
          try {
            token = await refreshAccessToken();
          } catch {
            return null;
          }
        }
        return token;
      },
      onStatusChange: (nextStatus) => {
        setStatus(nextStatus);
      },
      onConnected: (isReconnect) => {
        lastLoggedError = '';
        repeatedErrorCount = 0;
        if (!isReconnect) return;
        for (const listener of Array.from(reconnectListenersRef.current)) {
          try {
            listener();
          } catch {
            // Isolate reconnect listener errors
          }
        }
      },
      onError: (message) => {
        if (message === lastLoggedError) {
          repeatedErrorCount += 1;
        } else {
          lastLoggedError = message;
          repeatedErrorCount = 0;
        }
        if (repeatedErrorCount % 5 === 0) {
          console.warn('[RealtimeProvider] WebSocket error:', message);
        }
      },
    });

    clientRef.current = client;
    clientUnsubsRef.current = [];
    subscriptionsRef.current.forEach((handlers, destination) => {
      handlers.forEach((handler) => {
        clientUnsubsRef.current.push(client.addSubscription(destination, handler));
      });
    });

    if (Platform.OS === 'web' || AppState.currentState === 'active') {
      client.start();
    }

    const appStateSub =
      Platform.OS !== 'web'
        ? AppState.addEventListener('change', (nextState) => {
            if (nextState === 'active') {
              client.start();
            } else if (nextState === 'background') {
              client.stop();
            }
          })
        : null;

    return () => {
      appStateSub?.remove();
      for (const unsub of clientUnsubsRef.current) {
        unsub();
      }
      clientUnsubsRef.current = [];
      if (clientRef.current === client) {
        clientRef.current = null;
      }
      client.stop();
      setStatus('disconnected');
    };
  }, [activeUserId, authStatus, emailVerified]);

  const value = useMemo<RealtimeContextValue>(
    () => ({
      status,
      subscribe,
      addReconnectListener,
    }),
    [status, subscribe, addReconnectListener]
  );

  return <RealtimeContext.Provider value={value}>{children}</RealtimeContext.Provider>;
}

export function useRealtime(): RealtimeContextValue {
  const ctx = useContext(RealtimeContext);
  if (!ctx) {
    throw new Error('useRealtime must be used inside RealtimeProvider');
  }
  return ctx;
}
