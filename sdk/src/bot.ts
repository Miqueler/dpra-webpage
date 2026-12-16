import type { DpraMarket } from "./client.js";
import { DpraApiError } from "./errors.js";

export type BotOptions = {
  client: DpraMarket;
  /** Called on each turn: look at the market and trade. */
  tick: (client: DpraMarket, turn: number) => unknown | Promise<unknown>;
  /** Milliseconds between turns: 60 000 by default. The market moves once a minute. */
  every?: number;
  /** Stops after this many turns; runs until stopped by default. */
  turns?: number;
  /** Stops the bot when aborted. */
  signal?: AbortSignal;
  /**
   * Called when a turn throws; the bot goes on to the next turn. By default
   * it logs the error, and stops on a key that is wrong or deleted.
   */
  onError?: (error: unknown, turn: number) => void | "stop" | Promise<void | "stop">;
};

/**
 * Runs `tick` every minute (or `every` ms) until stopped. A turn that fails
 * does not stop the bot: the next one comes as usual.
 *
 *   await runBot({ client: market, tick: async (m) => { ... } });
 */
export async function runBot(options: BotOptions) {
  const every = options.every ?? 60_000;
  const onError =
    options.onError ??
    ((error: unknown) => {
      console.error("[dpra bot]", error instanceof Error ? error.message : error);
      if (error instanceof DpraApiError && error.code === "unauthorized") return "stop" as const;
    });

  for (let turn = 1; options.turns === undefined || turn <= options.turns; turn += 1) {
    if (options.signal?.aborted) return;
    const started = Date.now();
    try {
      await options.tick(options.client, turn);
    } catch (error) {
      if ((await onError(error, turn)) === "stop") return;
    }
    if (options.turns !== undefined && turn >= options.turns) return;
    await wait(Math.max(0, every - (Date.now() - started)), options.signal);
  }
}

function wait(ms: number, signal?: AbortSignal) {
  return new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        resolve();
      },
      { once: true },
    );
  });
}
