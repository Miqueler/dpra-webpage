# The market SDKs

The SDKs for the market bot API live in their own repository:
**[Reivaxmar/DPRA-Stock](https://github.com/Reivaxmar/DPRA-Stock)**. It has
SDKs in TypeScript, Python and C++, a tutorial, example bots, and a sandbox:
a fake copy of the API that runs locally, for trying bots without spending
coins.

The brief they were built from is `DESC.md` in that repository. The
reference for the API itself is [guide/11-market-bots.md](../guide/11-market-bots.md)
in this one, because the API is part of this site.

## Keeping the site and the SDKs in step

The SDKs follow this site's `/api/v1`. When it changes:

- **Adding a field to an answer is safe.** The SDKs ignore fields they do
  not know. Tell the SDK repository, so it can add the field to its types.
- **Never rename or remove a field, or change what one means, under
  `/api/v1`.** Make `/api/v2` instead, and keep `/api/v1` until the SDKs
  have moved.
- **A new endpoint or error code** needs the SDKs' clients, their
  `docs/http-api.md`, and the sandbox (`sandbox/server.mjs`) updated.
- **The quote formulas** (`src/lib/market/quote.ts` and the trading
  functions in the database) are copied in every SDK. The values in
  `tests/fixtures/sdk-quotes.json` here and `testdata/quotes.json` there are
  the same file. `tests/sdk-quotes.test.ts` fails if the site's formulas
  stop matching them. Then update both files and the SDKs' quote functions
  together.

An earlier, TypeScript-only draft of an SDK was in this repository's `sdk/`
folder until commit 1742a9c.
