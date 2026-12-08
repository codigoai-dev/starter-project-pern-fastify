import type { FastifyRequest } from 'fastify';

// What a page loader receives. A loader returns the page's data; it is sent to the browser.
export type Context = {
  params: Record<string, string>;
  query: Record<string, unknown>;
  user: unknown;
  req: FastifyRequest;
};

// Throw from a loader or API handler to show an error page: throw new HttpError(404).
export class HttpError extends Error {
  status: 401 | 403 | 404;
  constructor(status: 401 | 403 | 404) {
    super(`HTTP ${status}`);
    this.status = status;
  }
}
