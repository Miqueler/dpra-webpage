/** The error codes the API answers with. */
export type ApiErrorCode =
  | "unauthorized"
  | "forbidden"
  | "not_found"
  | "bad_request"
  | "rate_limited"
  | "invalid_shares"
  | "unknown_company"
  | "insufficient_coins"
  | "not_enough_shares"
  | "too_large"
  | "market_closed"
  | "failed";

/** A request the API refused, or that could not reach it. */
export class DpraApiError extends Error {
  constructor(
    /** The API's error code, or "network" if the request never got an answer. */
    readonly code: ApiErrorCode | "network",
    message: string,
    /** The HTTP status; 0 for a network error. */
    readonly status: number,
    /** For rate_limited: seconds until the key may ask again. */
    readonly retryAfter: number | null = null,
  ) {
    super(message);
    this.name = "DpraApiError";
  }
}
