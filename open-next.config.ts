import { defineCloudflareConfig } from "@opennextjs/cloudflare";

/**
 * No incremental-cache override here: this app has no ISR
 * (`export const revalidate`) anywhere today, so there's nothing for one to
 * cache. If a page adds ISR later, add an R2 bucket and wire up
 * `@opennextjs/cloudflare/overrides/incremental-cache/r2-incremental-cache`
 * (see https://opennext.js.org/cloudflare/caching) — until then this stays
 * the plain default, which keeps a Cloudflare R2 bucket from being required
 * just to deploy.
 */
export default defineCloudflareConfig();
