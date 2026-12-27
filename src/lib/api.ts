import { auth } from './firebase.ts';
import type { ChatMessage, ToolTraceEntry } from '../types.ts';

// Hold local JWT tokens strictly in JS memory (never localStorage) for security.
let inMemoryToken: string | null = null;

export function setAuthToken(token: string | null) {
  inMemoryToken = token;
}

export function getInMemoryToken(): string | null {
  return inMemoryToken;
}

export async function getActiveBearerToken(): Promise<string | null> {
  if (inMemoryToken) return inMemoryToken;
  await auth.authStateReady();
  if (auth.currentUser) {
    return auth.currentUser.getIdToken();
  }
  return null;
}

export class ApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function apiFetch<T = unknown>(
  url: string,
  init: RequestInit = {},
  options: { requireAuth?: boolean } = {}
): Promise<T> {
  const headers = new Headers(init.headers);
  const token = await getActiveBearerToken();
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  } else if (options.requireAuth) {
    throw new ApiError('Please sign in to continue.', 401, 'AUTH_REQUIRED');
  }
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, { ...init, headers });
  const text = await res.text();
  let json: Record<string, unknown> = {};
  try {
    json = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    // Non-JSON response fallback
  }

  if (!res.ok) {
    throw new ApiError(
      typeof json['error'] === 'string' ? json['error'] : `Request failed (${res.status})`,
      res.status,
      typeof json['code'] === 'string' ? json['code'] : undefined
    );
  }

  return json as T;
}

export interface ChatStreamHandlers {
  onSession?: (sessionId: string) => void;
  onStatus?: (message: string) => void;
  onTool?: (entry: ToolTraceEntry) => void;
  onDelta?: (delta: string) => void;
  onDone?: (payload: { sessionId: string; message: ChatMessage; cart: unknown }) => void;
  onError?: (error: string) => void;
}

export async function streamGenieChat(
  message: string,
  sessionId: string | undefined,
  handlers: ChatStreamHandlers
): Promise<void> {
  const token = await getActiveBearerToken();
  if (!token) {
    handlers.onError?.('Please sign in to chat with Twiggy Genie.');
    return;
  }

  const res = await fetch('/api/chat', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ message, sessionId }),
  });

  if (!res.ok || !res.body) {
    const errText = await res.text().catch(() => '');
    handlers.onError?.(errText || `Chat request failed (${res.status})`);
    return;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const blocks = buffer.split('\n\n');
    buffer = blocks.pop() ?? '';

    for (const block of blocks) {
      const lines = block.split('\n');
      let eventType = 'message';
      let dataStr = '';
      for (const line of lines) {
        if (line.startsWith('event:')) eventType = line.slice(6).trim();
        if (line.startsWith('data:')) dataStr += line.slice(5).trim();
      }
      if (!dataStr) continue;
      try {
        const parsed = JSON.parse(dataStr) as Record<string, unknown>;
        if (eventType === 'session' && typeof parsed['sessionId'] === 'string') {
          handlers.onSession?.(parsed['sessionId']);
        } else if (eventType === 'status' && typeof parsed['message'] === 'string') {
          handlers.onStatus?.(parsed['message']);
        } else if (eventType === 'tool') {
          handlers.onTool?.(parsed as unknown as ToolTraceEntry);
        } else if (eventType === 'delta' && typeof parsed['text'] === 'string') {
          handlers.onDelta?.(parsed['text']);
        } else if (eventType === 'done') {
          handlers.onDone?.(
            parsed as unknown as { sessionId: string; message: ChatMessage; cart: unknown }
          );
        } else if (eventType === 'error' && typeof parsed['error'] === 'string') {
          handlers.onError?.(parsed['error']);
        }
      } catch {
        // Ignore malformed SSE chunk
      }
    }
  }
}
