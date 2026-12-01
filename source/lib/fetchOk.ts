import HttpError from './HttpError.ts';

/** Like `fetch()`, but rejects with an `HttpError` if the response isn't OK */
export default async function fetchOk(
  input: URL | string,
  init?: RequestInit,
): Promise<Response> {
  const response = await fetch(input, init);
  if (!response.ok) {
    throw new HttpError(response.status);
  }

  return response;
}
