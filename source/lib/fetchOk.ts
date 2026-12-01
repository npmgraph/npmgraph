import HttpError from './HttpError.ts';

/** Like `fetch()`, but rejects with an `HttpError` if the response isn't OK */
export default async function fetchOk(
  input: URL | string,
  init?: RequestInit,
): Promise<Response> {
  const response = await fetch(input, init);
  // eslint-disable-next-line byo/no-response-ok -- The only place that checks it
  if (response.ok) {
    return response;
  }

  throw new HttpError(response.status, undefined, response);
}
