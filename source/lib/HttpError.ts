export default class HttpError extends Error {
  code: number;
  response?: Response;

  constructor(
    code: number,
    message = `HTTP Error ${code}`,
    response?: Response,
  ) {
    super(message);
    this.code = code;
    this.response = response;
  }
}
