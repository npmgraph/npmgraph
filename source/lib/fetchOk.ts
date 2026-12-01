import HttpError from './HttpError.ts';

/** Like `fetch()`, but rejects with an `HttpError` if the response isn't OK */
export default async function fetchOk(
  input: URL | string,
  init?: RequestInit,
): Promise<Response> {
  // Created before awaiting, because the stack after `fetch()` doesn't show who made the request
  // eslint-disable-next-line unicorn/error-message
  const traceError = new Error();

  const response = await fetch(input, init);
  // eslint-disable-next-line byo/no-response-ok -- The only place that checks it
  if (response.ok) {
    return response;
  }

  const error = new HttpError(response.status);
  error.stack = traceError.stack;
  throw error;
}
