export type StompFrame = {
  command: string;
  headers: Record<string, string>;
  body: string;
};

const BASE64_ALPHABET =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function escapeStompHeader(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r/g, '\\r')
    .replace(/\n/g, '\\n')
    .replace(/:/g, '\\c');
}

function unescapeStompHeader(value: string): string {
  let out = '';
  for (let i = 0; i < value.length; i++) {
    const ch = value[i];
    if (ch === '\\' && i + 1 < value.length) {
      const next = value[i + 1];
      if (next === 'r') {
        out += '\r';
        i++;
        continue;
      }
      if (next === 'n') {
        out += '\n';
        i++;
        continue;
      }
      if (next === 'c') {
        out += ':';
        i++;
        continue;
      }
      if (next === '\\') {
        out += '\\';
        i++;
        continue;
      }
    }
    out += ch;
  }
  return out;
}

/**
 * Đóng gói STOMP 1.2 frame thành chuỗi kết thúc bằng ký tự NULL (`\0`).
 */
export function serializeStompFrame(
  command: string,
  headers: Record<string, string> = {},
  body = ''
): string {
  const skipEscaping =
    command === 'CONNECT' || command === 'STOMP' || command === 'CONNECTED';
  const lines: string[] = [command];

  for (const [key, value] of Object.entries(headers)) {
    const k = skipEscaping ? key : escapeStompHeader(key);
    const v = skipEscaping ? value : escapeStompHeader(value);
    lines.push(`${k}:${v}`);
  }

  lines.push('', body);
  return `${lines.join('\n')}\0`;
}

/**
 * Phân tách một hoặc nhiều STOMP frame từ buffer text đang nhận.
 * Hỗ trợ heartbeat (`\n`, `\r\n`), frame gộp trong cùng 1 chunk, hoặc frame bị cắt qua nhiều chunk.
 */
export function parseStompBuffer(buffer: string): {
  frames: StompFrame[];
  remainder: string;
  sawHeartbeat: boolean;
} {
  const frames: StompFrame[] = [];
  let remaining = buffer;
  let sawHeartbeat = false;

  while (remaining.length > 0) {
    let idx = 0;
    while (idx < remaining.length && (remaining[idx] === '\n' || remaining[idx] === '\r')) {
      if (remaining[idx] === '\n') {
        sawHeartbeat = true;
      }
      idx++;
    }
    if (idx > 0) {
      remaining = remaining.slice(idx);
    }

    if (remaining.length === 0) {
      break;
    }

    const nullIndex = remaining.indexOf('\0');
    if (nullIndex === -1) {
      break;
    }

    const rawFrame = remaining.slice(0, nullIndex);
    remaining = remaining.slice(nullIndex + 1);

    const crlfSep = rawFrame.indexOf('\r\n\r\n');
    const lfSep = rawFrame.indexOf('\n\n');

    let headerBlock = rawFrame;
    let body = '';
    if (crlfSep !== -1 && (lfSep === -1 || crlfSep < lfSep)) {
      headerBlock = rawFrame.slice(0, crlfSep);
      body = rawFrame.slice(crlfSep + 4);
    } else if (lfSep !== -1) {
      headerBlock = rawFrame.slice(0, lfSep);
      body = rawFrame.slice(lfSep + 2);
    }

    const rawLines = headerBlock.split(/\r?\n/);
    const command = (rawLines[0] ?? '').trim();
    if (!command) {
      continue;
    }

    const skipUnescape = command === 'CONNECTED';
    const headers: Record<string, string> = {};

    for (let i = 1; i < rawLines.length; i++) {
      const line = rawLines[i];
      if (!line) continue;
      const colonIdx = line.indexOf(':');
      if (colonIdx === -1) continue;
      const rawKey = line.slice(0, colonIdx);
      const rawVal = line.slice(colonIdx + 1);
      const key = skipUnescape ? rawKey : unescapeStompHeader(rawKey);
      const value = skipUnescape ? rawVal : unescapeStompHeader(rawVal);
      if (!(key in headers)) {
        headers[key] = value;
      }
    }

    frames.push({ command, headers, body });
  }

  return { frames, remainder: remaining, sawHeartbeat };
}

function decodeBase64UrlToString(input: string): string | null {
  try {
    const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
    const padLen = (4 - (normalized.length % 4)) % 4;
    const padded = normalized + '='.repeat(padLen);

    const bytes: number[] = [];
    for (let i = 0; i < padded.length; i += 4) {
      const c1 = BASE64_ALPHABET.indexOf(padded[i]);
      const c2 = BASE64_ALPHABET.indexOf(padded[i + 1]);
      const c3 = padded[i + 2] === '=' ? -1 : BASE64_ALPHABET.indexOf(padded[i + 2]);
      const c4 = padded[i + 3] === '=' ? -1 : BASE64_ALPHABET.indexOf(padded[i + 3]);

      if (c1 === -1 || c2 === -1 || (padded[i + 2] !== '=' && c3 === -1) || (padded[i + 3] !== '=' && c4 === -1)) {
        return null;
      }

      const triplet = (c1 << 18) | (c2 << 12) | ((c3 === -1 ? 0 : c3) << 6) | (c4 === -1 ? 0 : c4);
      bytes.push((triplet >> 16) & 0xff);
      if (c3 !== -1) bytes.push((triplet >> 8) & 0xff);
      if (c4 !== -1) bytes.push(triplet & 0xff);
    }

    let pctEncoded = '';
    for (let i = 0; i < bytes.length; i++) {
      pctEncoded += '%' + bytes[i].toString(16).padStart(2, '0');
    }
    return decodeURIComponent(pctEncoded);
  } catch {
    return null;
  }
}

/**
 * Mã hoá chuỗi UTF-16 JS sang `Uint8Array` UTF-8 thuần JS (giữ nguyên byte `0x00`
 * để tránh cắt chuỗi NUL khi đi qua cầu JNI/JSI của React Native Android).
 */
export function encodeUtf8ToBytes(text: string): Uint8Array {
  const bytes: number[] = [];
  for (let i = 0; i < text.length; i++) {
    let codePoint = text.charCodeAt(i);
    if (codePoint >= 0xd800 && codePoint <= 0xdbff && i + 1 < text.length) {
      const low = text.charCodeAt(i + 1);
      if (low >= 0xdc00 && low <= 0xdfff) {
        codePoint = 0x10000 + ((codePoint - 0xd800) << 10) + (low - 0xdc00);
        i++;
      }
    }
    if (codePoint < 0x80) {
      bytes.push(codePoint);
    } else if (codePoint < 0x800) {
      bytes.push(0xc0 | (codePoint >> 6), 0x80 | (codePoint & 0x3f));
    } else if (codePoint < 0x10000) {
      bytes.push(
        0xe0 | (codePoint >> 12),
        0x80 | ((codePoint >> 6) & 0x3f),
        0x80 | (codePoint & 0x3f)
      );
    } else {
      bytes.push(
        0xf0 | (codePoint >> 18),
        0x80 | ((codePoint >> 12) & 0x3f),
        0x80 | ((codePoint >> 6) & 0x3f),
        0x80 | (codePoint & 0x3f)
      );
    }
  }
  return new Uint8Array(bytes);
}

/**
 * Giải mã `Uint8Array` UTF-8 sang chuỗi JS thuần (hỗ trợ tiếng Việt & emoji).
 */
export function decodeUtf8FromBytes(bytes: Uint8Array): string {
  let out = '';
  let i = 0;
  while (i < bytes.length) {
    const b1 = bytes[i++];
    if (b1 < 0x80) {
      out += String.fromCharCode(b1);
    } else if ((b1 & 0xe0) === 0xc0 && i < bytes.length) {
      const b2 = bytes[i++];
      out += String.fromCharCode(((b1 & 0x1f) << 6) | (b2 & 0x3f));
    } else if ((b1 & 0xf0) === 0xe0 && i + 1 < bytes.length) {
      const b2 = bytes[i++];
      const b3 = bytes[i++];
      out += String.fromCharCode(((b1 & 0x0f) << 12) | ((b2 & 0x3f) << 6) | (b3 & 0x3f));
    } else if ((b1 & 0xf8) === 0xf0 && i + 2 < bytes.length) {
      const b2 = bytes[i++];
      const b3 = bytes[i++];
      const b4 = bytes[i++];
      let cp =
        ((b1 & 0x07) << 18) | ((b2 & 0x3f) << 12) | ((b3 & 0x3f) << 6) | (b4 & 0x3f);
      cp -= 0x10000;
      out += String.fromCharCode(0xd800 + (cp >> 10), 0xdc00 + (cp & 0x3ff));
    } else {
      out += '\ufffd';
    }
  }
  return out;
}

/**
 * Đọc `exp` (ms) từ JWT access token mà không phụ thuộc `Buffer` hay `atob`.
 */
export function decodeJwtExpMs(token: string): number | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3 || !parts[1]) return null;
  const decoded = decodeBase64UrlToString(parts[1]);
  if (!decoded) return null;
  try {
    const payload = JSON.parse(decoded) as { exp?: unknown };
    return typeof payload.exp === 'number' && Number.isFinite(payload.exp)
      ? payload.exp * 1000
      : null;
  } catch {
    return null;
  }
}

export function isJwtExpiringSoon(token: string, skewMs = 30_000): boolean {
  const expMs = decodeJwtExpMs(token);
  if (expMs === null) return false;
  return Date.now() + skewMs >= expMs;
}

/**
 * Suy ra URL WebSocket gốc `/ws` từ `API_BASE_URL` (hoặc override `EXPO_PUBLIC_WS_URL`).
 * Ví dụ: `http://127.0.0.1:8080/api` -> `ws://127.0.0.1:8080/ws` (hoặc `10.0.2.2` trên Android).
 */
export function resolveWebSocketUrl(
  apiBaseUrl: string,
  explicitWsUrl?: string,
  isAndroid = false
): string {
  const normalizeHost = (url: string) =>
    isAndroid
      ? url.replace(/localhost|127\.0\.0\.1/g, '10.0.2.2')
      : url.replace('localhost', '127.0.0.1');

  const toWsScheme = (url: string) =>
    url.replace(/^https:\/\//i, 'wss://').replace(/^http:\/\//i, 'ws://');

  if (explicitWsUrl && explicitWsUrl.trim()) {
    return toWsScheme(normalizeHost(explicitWsUrl.trim()));
  }

  const normalized = normalizeHost(apiBaseUrl.trim())
    .replace(/\/api\/?$/i, '')
    .replace(/\/+$/, '');

  return `${toWsScheme(normalized)}/ws`;
}
