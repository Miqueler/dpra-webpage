/**
 * How many news items the market page shows. Lives here, not in
 * MarketBoard.tsx, because that file is "use client" — a server component
 * importing a named export from a client module doesn't get the real value,
 * it gets an unusable client-reference proxy. Used to break market/page.tsx's
 * initial query silently: .limit() on the proxy serialized to the literal
 * string "function() { throw ... }", which PostgREST couldn't parse, so it
 * ignored the limit and returned every row in the table.
 */
export const NEWS_LIMIT = 25;
