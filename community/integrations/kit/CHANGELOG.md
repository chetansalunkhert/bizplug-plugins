# Changelog

The kit is copied, not installed: it is not on npm. This page says what changed between one copy and the next, and
what an adapter built on an older copy has to do. The version is also `KIT_VERSION` (`src/version.ts`) and
`package.json`.

- Until 1.0.0, a new **minor** version (0.x.0) may change what an adapter imports; its entry says how to follow under
  **For your adapter**. A **patch** version (0.x.y) never asks anything of an adapter.
- A contract has a version of its own (`stay/1`, `order/1`) and does not follow the kit's. A published contract never
  changes in a way an existing adapter would fail; a DRAFT one may, and its entry here says so.
- Every change to the kit adds to the newest entry, or starts a new one, in the same pull request.

## 0.3.1 (2026-12-18)

**Fixed**

- An unexpected error answers 503 again instead of dropping the connection (`listener`, `src/server.ts`). The check
  was `req.destroyed`, which is also true once a request has been read to its end, so every error after a request was
  read closed the connection without an answer. It is now `res.destroyed || !req.complete`, as the Guesty adapter had
  before the listeners moved into the kit; `test/server.test.ts` checks it with and without a body.

**For your adapter:** nothing to do. Copy `src/server.ts` from this version to have the fix.

## 0.3.0 (2026-12-16)

**Added**

- DRAFT [`market/1`](contracts/market-1.md) (`createMarketApp`, `readMarketSearch`, `readHistoryQuery`,
  `src/market.ts`): what a prediction market expects, read only, for the Market outlook activity. Its first adapter is
  [Kalshi](../markets/kalshi/README.md).
- `open` in `ContractRoutes` (`src/app.ts`), for a contract over public data that has no connection: every `/v1` call
  then needs BizPlug's signature, and there is no `/v1/connect`.

**For your adapter:** nothing to do. No other contract changed.

## 0.2.0 (2026-12-11)

The first version with a number of its own to follow.

**Added**

- `McpClient` (`src/mcp.ts`), for an adapter whose business system is an MCP server instead of a REST API: its tools
  listed (`tools`, `missing`) and called (`call`) over Streamable HTTP, in the 2026-07-28 shape without a handshake and
  in the earlier one with `initialize` and a session; answers as JSON or as an event stream; no redirect followed, a
  public https address only, an answer of at most 1 MB, BizPlug's deadlines. `McpRefused` and `McpToolError` for what
  the other side refuses. What it learned about a server is kept with `state`, `resume` and `remember`.
  `McpToolError` carries the failed tool's structured answer (`data`) beside its words.
  Run against real servers in both shapes: a public one (2026-07-28: tools listed, one called) and a Shopify store's
  (the handshake, calls, a tool's error).
- A folder for those adapters, [`mcp-servers/`](../mcp-servers/README.md), which is not an industry:
  `node kit/bin/new.ts <id> --industry mcp-servers`. Its page has the rules for such an adapter, which contract fits
  which kind of system, and the MCP servers worth an adapter.
- `KIT_VERSION`, this page, and a test that they and `package.json` agree.
- `identity/1` draft 0.2.0: a sign-in page for a person. `POST /v1/session` and `POST /v1/session/token` in
  `createIdentityApp` (an adapter gives `session: { open, result }` and its own page), `identitySessions`,
  `cleanProfile` and `PROFILE_FIELDS` (`src/identity-session.ts`), `profile` in the signed result,
  [example/identity-signin.ts](example/identity-signin.ts). The first adapter on it,
  [identity/oidc](../identity/oidc/README.md), ran against a stand-in provider only. `/v1/challenge` and
  `/v1/verify` are as they were; `IdentityAdapter` gained optional members only. BizPlug does not call `identity/1`.
- [COMPATIBILITY.md](COMPATIBILITY.md): which plug-in version calls which contract, and so which plug-ins an adapter
  on each kit version works with.
- [GUIDE.md](GUIDE.md#the-system-is-an-mcp-server): The system is an MCP server.
- DRAFT [`lead/1`](contracts/lead-1.md) (`createLeadApp`, `readLead`, `src/lead.ts`, `example/lead.ts`): a person
  who asked for something, handed to the business's own system once per lead id, nothing read back. BizPlug does
  not call it yet. A first adapter over Twenty's own MCP server: [`mcp-servers/twenty/`](../mcp-servers/twenty/README.md).
- [guides/](guides/README.md): a guide for each contract beside `stay/1`'s (`order/1`, `table/1`, `appt/1`, `quote/1`,
  `activity/1`, `rental/1`, `track/1`, `lead/1`), each from one command to a pull request, and a page that lists every
  guide with what every adapter shares (connecting, the store, testing, deploying, listing). Each starter's README
  names its own contract's guide.

**Changed**

- [architecture.svg](architecture.svg) shows every contract the kit serves and both ways to reach a business's
  system (its API, or its MCP server), where it showed `stay/1` and a booking system's API only.
  It names `lead/1` beside `payment/1` and `identity/1` as not called yet.

- The pages of `order/1`, `appt/1`, `quote/1`, `activity/1`, `rental/1` and `track/1` said "not served"; each now names
  the plug-in version that calls it.

- `bin/new.ts` ends by naming the contract's own guide, and the conformance command it prints connects with the
  stand-in's key (`--insecure-local --field api_key=<id>-key-good`). It said `--token <its token>`, which the demos of
  the starters after `stay/1` do not print, and left out `--insecure-local`, which an address on your own machine
  needs. [GUIDE.md](GUIDE.md#build-an-adapter-in-an-afternoon) says the same now.

**For your adapter:** nothing. No export was removed or changed.

**Plug-ins:** works with every plug-in version 0.1.0 did ([COMPATIBILITY.md](COMPATIBILITY.md)).

## 0.1.0 (2026-12-04 to 2026-12-10)

Everything before the kit had versions, in the order it came:

- What three `stay/1` adapters shared (Guesty, Hospitable, Lodgify), without a database each: BizPlug's signature,
  sealed connection tokens, signed offers, booking links and ids, the routes (`createStayApp`), the error format, a
  server (`run`, `main`), development mode with its own keys, a demo, and a store in memory, a file, Redis or MongoDB.
- `stay/1`'s money and stay checks (`money.ts`, `stay.ts`), a starter adapter and `bin/new.ts`.
- Adapters by industry: `community/integrations/<industry>/<id>`, and `--industry`.
- The DRAFT contracts and their apps: `order/1` and `table/1` (`createOrderApp`, `createTableApp`, pickup hours),
  `track/1` (`createTrackApp`), `quote/1` (`createQuoteApp`, `priceEstimate`), `rental/1` (`createRentalApp`),
  `appt/1` (`createApptApp`), `activity/1` (`createActivityApp`).
- One offer machinery for every contract after `stay/1` (`contractOffers`, `placeOnce`) and one local-time module
  (`zone.ts`).
- A starter for every contract (`starters/<contract>/`), and `bin/conform.ts`, which checks a running adapter as
  BizPlug would.
- DRAFT `payment/1` and `identity/1` (`createPaymentApp`, `createIdentityApp`, `issueCredential`, `delegate`,
  `present`), which BizPlug does not call yet.
- [GUIDE.md](GUIDE.md), the implementation guide, and the architecture diagram.
