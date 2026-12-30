import type { Host } from './host';
import { SessionEnded, type Session } from './session';

/** What the person may do on the platform (`GET me`): operations of the base, as `target.name`. */
export type Rights = {
  allowed: string[];
  /** Held, and refused to this session until it proves a second factor. */
  awaitingSecondFactor: string[];
  /** Whether the application has several compartments: with one, no screen speaks of them. */
  manyCompartments: boolean;
};

/** A refusal of a route, in its own words when it gave some (RFC 9457). */
export class ApiError extends Error {
  readonly status: number;
  /** What was refused, in a word that does not change: `Search.Invalid`. */
  readonly code: string | undefined;

  constructor(status: number, message: string, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export class Api {
  private readonly base: string;
  private readonly session: Session;

  constructor(host: Host, session: Session) {
    this.base = host.apiBase;
    this.session = session;
  }

  rights(): Promise<Rights> {
    return this.get<Rights>('/me');
  }

  async get<T>(path: string, signal?: AbortSignal): Promise<T> {
    return (await (await this.call('GET', path, undefined, signal)).json()) as T;
  }

  async post<T>(path: string, body?: unknown): Promise<T> {
    return answerOf<T>(await this.call('POST', path, body));
  }

  async put<T>(path: string, body?: unknown): Promise<T> {
    return answerOf<T>(await this.call('PUT', path, body));
  }

  async delete(path: string): Promise<void> {
    await this.call('DELETE', path);
  }

  private async call(method: string, path: string, body?: unknown, signal?: AbortSignal): Promise<Response> {
    const request: RequestInit = { method, body: body === undefined ? undefined : JSON.stringify(body), signal };
    let response = await this.send(path, await this.session.token(), request);
    // Refused before its end: revoked, or the clocks disagree. Renewed once; a second refusal is an answer.
    if (response.status === 401) {
      response = await this.send(path, await this.session.token({ renewed: true }), request);
    }
    if (response.status === 401) {
      throw new SessionEnded('The routes refuse a token just renewed.');
    }
    if (!response.ok) {
      throw await refusalOf(response);
    }
    return response;
  }

  private send(path: string, token: string, request: RequestInit): Promise<Response> {
    // No cookie: the token alone says who calls.
    const headers: Record<string, string> = { Authorization: `Bearer ${token}` };
    if (request.body) {
      headers['Content-Type'] = 'application/json';
    }
    return fetch(this.base + path, { ...request, credentials: 'omit', headers });
  }
}

/** What a write answers: often nothing. */
async function answerOf<T>(response: Response): Promise<T> {
  return (response.status === 204 ? undefined : await response.json()) as T;
}

async function refusalOf(response: Response): Promise<ApiError> {
  try {
    const { title, detail, code } = (await response.json()) as { title?: string; detail?: string; code?: string };
    return new ApiError(response.status, detail || title || `HTTP ${response.status}`, code);
  } catch {
    return new ApiError(response.status, `HTTP ${response.status}`);
  }
}
