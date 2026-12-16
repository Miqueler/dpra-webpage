import { DpraApiError, type ApiErrorCode } from "./errors.js";
import type {
  Company,
  History,
  Language,
  Leader,
  Market,
  Me,
  NewsItem,
  OrderResult,
  Portfolio,
  Side,
  Trade,
} from "./types.js";

export type ClientOptions = {
  /** A key from /games/market/bots on the site: "dpra_...". */
  apiKey: string;
  /** The site's address, such as "https://dpra.example.com". */
  baseUrl: string;
  /** Language of company names and headlines. English by default. */
  lang?: Language;
  /**
   * How many times to try again after a rate limit (waiting as the server
   * asks) or a server or network failure. Orders are never sent twice. 2 by default.
   */
  retries?: number;
  /** Another fetch, for tests or older runtimes. */
  fetch?: typeof fetch;
};

type Query = Record<string, string | number | undefined>;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * A connection to the DPRA stock market for one citizen's key.
 *
 *   const market = new DpraMarket({ apiKey: process.env.DPRA_API_KEY!, baseUrl: "https://dpra.example.com" });
 *   const { companies } = await market.market();
 *   await market.buy("TLSC", 5);
 */
export class DpraMarket {
  readonly baseUrl: string;
  private readonly apiKey: string;
  private readonly lang: Language;
  private readonly retries: number;
  private readonly fetcher: typeof fetch;

  constructor(options: ClientOptions) {
    if (!/^dpra_[0-9a-f]{64}$/i.test(options.apiKey?.trim() ?? "")) {
      throw new Error("apiKey must be a DPRA API key (dpra_ and 64 hex digits): make one at /games/market/bots.");
    }
    if (!options.baseUrl) throw new Error("baseUrl is needed: the site's address.");
    this.apiKey = options.apiKey.trim();
    this.baseUrl = options.baseUrl.replace(/\/+$/, "");
    this.lang = options.lang ?? "en";
    this.retries = options.retries ?? 2;
    this.fetcher = options.fetch ?? globalThis.fetch.bind(globalThis);
  }

  /** A client from the DPRA_API_KEY and DPRA_URL environment variables. */
  static fromEnv(options: Partial<ClientOptions> = {}) {
    const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
    return new DpraMarket({ apiKey: env.DPRA_API_KEY ?? "", baseUrl: env.DPRA_URL ?? "", ...options });
  }

  // -- Account ---------------------------------------------------------------

  /** Whose key this is, their coins, and whether the key may trade. */
  me() {
    return this.get<Me>("/me");
  }

  /** The citizen's coins and shares, valued at what selling them would bring in. */
  portfolio() {
    return this.get<Portfolio>("/portfolio");
  }

  /** The citizen's own trades, newest first. Pass the last id as `before` for older ones. */
  async trades(options: { limit?: number; before?: number } = {}) {
    return (await this.get<{ trades: Trade[] }>("/trades", options)).trades;
  }

  // -- The market ------------------------------------------------------------

  /** Every company and its price, and whether trading is open. */
  market() {
    return this.get<Market>("/market", { lang: this.lang });
  }

  /** Every company and its price. */
  async companies() {
    return (await this.market()).companies;
  }

  /** One company. */
  company(symbol: string) {
    return this.get<Company>(`/market/${encodeURIComponent(symbol)}`, { lang: this.lang });
  }

  /** A company's prices over the last `hours` hours (24 by default, up to 8784), oldest first. */
  history(symbol: string, options: { hours?: number } = {}) {
    return this.get<History>(`/market/${encodeURIComponent(symbol)}/history`, options);
  }

  /** The latest news, newest first; one company's with `symbol`. Pass the last id as `before` for older news. */
  async news(options: { symbol?: string; limit?: number; before?: number } = {}) {
    return (await this.get<{ news: NewsItem[] }>("/news", { ...options, lang: this.lang })).news;
  }

  /** The citizens who have made the most from the market. */
  async leaderboard(options: { limit?: number } = {}) {
    return (await this.get<{ leaders: Leader[] }>("/leaderboard", options)).leaders;
  }

  // -- Trading ---------------------------------------------------------------

  /** Buys shares at once at the market price. Needs a key with trading on. */
  buy(symbol: string, shares: number) {
    return this.order(symbol, "buy", shares);
  }

  /** Sells shares at once at the market price. Needs a key with trading on. */
  sell(symbol: string, shares: number) {
    return this.order(symbol, "sell", shares);
  }

  order(symbol: string, side: Side, shares: number) {
    return this.request<OrderResult>("POST", "/orders", undefined, { symbol, side, shares });
  }

  // -- Plumbing --------------------------------------------------------------

  private get<T>(path: string, query?: Query) {
    return this.request<T>("GET", path, query);
  }

  private async request<T>(method: "GET" | "POST", path: string, query?: Query, body?: unknown): Promise<T> {
    const url = new URL(`${this.baseUrl}/api/v1${path}`);
    for (const [name, value] of Object.entries(query ?? {})) {
      if (value !== undefined) url.searchParams.set(name, String(value));
    }

    for (let attempt = 0; ; attempt += 1) {
      let response: Response;
      try {
        response = await this.fetcher(url, {
          method,
          headers: {
            authorization: `Bearer ${this.apiKey}`,
            accept: "application/json",
            ...(body === undefined ? {} : { "content-type": "application/json" }),
          },
          body: body === undefined ? undefined : JSON.stringify(body),
        });
      } catch (cause) {
        // An order may have arrived even if the answer did not: never send it again.
        if (method === "GET" && attempt < this.retries) {
          await sleep(1000 * 2 ** attempt);
          continue;
        }
        throw new DpraApiError("network", `Could not reach ${url.origin}: ${String(cause)}`, 0);
      }

      if (response.ok) return (await response.json()) as T;

      const payload = (await response.json().catch(() => null)) as { error?: string; message?: string } | null;
      const retryAfter = Number(response.headers.get("retry-after")) || null;
      const error = new DpraApiError(
        (payload?.error as ApiErrorCode | undefined) ?? "failed",
        payload?.message ?? `${method} ${path} answered ${response.status}`,
        response.status,
        retryAfter,
      );
      // A rate-limited order was refused before anything happened: safe to send again.
      const retry = response.status === 429 || (response.status >= 500 && response.status !== 503 && method === "GET");
      if (!retry || attempt >= this.retries) throw error;
      await sleep(response.status === 429 ? (retryAfter ?? 5) * 1000 : 1000 * 2 ** attempt);
    }
  }
}
