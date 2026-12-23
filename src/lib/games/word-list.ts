import "server-only";
import fs from "node:fs/promises";
import path from "node:path";

/**
 * Loads a dictionary from public/words/, as plain data rather than a module
 * import. The two word-list files alone are over 20MB raw, and Cloudflare
 * Workers bundle every statically-`import()`-ed module straight into the
 * single deployable script — three of them, for the RSC, SSR and server
 * chunks — which blew well past the 64MB Worker size limit (guide/13). As a
 * static asset under public/, a file isn't in that bundle at all; this reads
 * it at the moment it's actually needed.
 *
 * On Cloudflare this goes through the ASSETS binding (a local lookup, not a
 * real network call). Everywhere else — Vercel, local dev, tests — Workers
 * bindings don't exist, so it falls back to reading the file straight off
 * disk, which is exactly as fast as the `import()` this replaces.
 */
export async function loadWordList(relativePath: string): Promise<string> {
  try {
    const { getCloudflareContext } = await import("@opennextjs/cloudflare");
    const assets = getCloudflareContext().env.ASSETS;
    if (assets) {
      const response = await assets.fetch(new Request(new URL(relativePath, "https://assets.local")));
      if (response.ok) return JSON.parse(await response.text()) as string;
    }
  } catch {
    // Not running on Cloudflare (or ASSETS isn't bound): fall through to the filesystem.
  }
  const text = await fs.readFile(path.join(process.cwd(), "public", relativePath), "utf8");
  return JSON.parse(text) as string;
}
