import type { Host } from './host';
import { SessionEnded, type Session } from './session';

/** What the person may do on the platform (`GET me`): operations as `target.name`. */
export type Rights = {
  allowed: string[];
  /** Held, and refused to this session until it proves a second factor. */
  awaitingSecondFactor: string[];
};

/** A refusal of a route, in its own words when it gave some (RFC 9457). */
export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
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

  private async get<T>(path: string): Promise<T> {
    let response = await this.send(path, await this.session.token());
    // Refused before its end: revoked, or the clocks disagree. Renewed once; a second refusal is an answer.
    if (response.status === 401) {
      response = await this.send(path, await this.session.token({ renewed: true }));
    }
    if (response.status === 401) {
      throw new SessionEnded('The routes refuse a token just renewed.');
    }
    if (!response.ok) {
      throw new ApiError(response.status, await messageOf(response));
    }
    return (await response.json()) as T;
  }

  private send(path: string, token: string): Promise<Response> {
    // No cookie: the token alone says who calls.
    return fetch(this.base + path, { credentials: 'omit', headers: { Authorization: `Bearer ${token}` } });
  }
}

async function messageOf(response: Response): Promise<string> {
  try {
    const problem = (await response.json()) as { title?: string; detail?: string };
    return problem.detail || problem.title || `HTTP ${response.status}`;
  } catch {
    return `HTTP ${response.status}`;
  }
}
