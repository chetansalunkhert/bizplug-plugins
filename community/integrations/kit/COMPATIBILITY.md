# The kit's versions and the plug-ins' versions

Two things here have versions, and they move apart from each other:

- **The kit** (`KIT_VERSION`, [CHANGELOG.md](CHANGELOG.md)): what an adapter is built on.
- **A BizPlug plug-in** (0.77.0, 0.101.0...): what a business's customers use in ChatGPT and Claude. A published
  plug-in stays on its version until the business upgrades it.

They meet in one place only: a **contract** (`stay/1`, `order/1`). A plug-in's version decides which contracts BizPlug
calls for it. The kit's version decides which contracts an adapter can answer. So an adapter works with a plug-in
when the kit it is built on serves the contract that plug-in's version calls, and nothing else about either version
matters: a newer kit changes nothing a plug-in sees, and a newer plug-in calls an adapter the same way until a new
contract version exists.

## Which plug-in version calls which contract

A business connects the one contract its industry's engine sells by (a restaurant also `table/1`). Below a
contract's first plug-in version, a connected adapter is not called: the plug-in answers from what the business
published and sends requests by email, as before.

| Contract | Plug-ins call it from | Kit serves it from | Status |
| --- | --- | --- | --- |
| [`stay/1`](../../../integrations/stay-1.md) | 0.77.0 | 0.1.0 | Live |
| [`order/1`](contracts/order-1.md) | 0.99.0 | 0.1.0 | DRAFT |
| [`appt/1`](contracts/appt-1.md) | 0.100.0 | 0.1.0 | DRAFT |
| [`quote/1`](contracts/quote-1.md) | 0.101.0 | 0.1.0 | DRAFT |
| [`activity/1`](contracts/activity-1.md) | 0.101.0 | 0.1.0 | DRAFT |
| [`rental/1`](contracts/rental-1.md) | 0.101.0 | 0.1.0 | DRAFT |
| [`track/1`](contracts/track-1.md) | 0.101.0 | 0.1.0 | DRAFT |
| [`table/1`](contracts/table-1.md) | 0.102.0 | 0.1.0 | DRAFT |
| [`payment/1`](contracts/payment-1.md) | Not called | 0.1.0 | DRAFT 0.1.0 |
| [`identity/1`](contracts/identity-1.md) | Not called | 0.1.0; its sign-in page from 0.2.0 | DRAFT 0.2.0 |
| [`lead/1`](contracts/lead-1.md) | Not called | 0.2.0 | DRAFT 0.1.0 |
| [`market/1`](contracts/market-1.md) | 0.143.0, for the Market outlook activity (flag `marketOutlook`) | 0.3.0 | DRAFT 0.1.0 |

The plug-in versions are BizPlug's own (`src/lib/plugin-versions.ts` there, the flags `stayProvider`,
`orderProvider`, `apptProvider`, `quoteProvider`, `activityProvider`, `rentalProvider`, `trackProvider` and
`tableProvider`). When this was written, on 11 December 2026, the newest plug-in version was 0.123.0.

Within `order/1`, how an order is placed also depends on the plug-in's version: `host_confirms` from 0.99.0, and
`partner_link` (the business's own checkout page) from 0.124.0 (flag `orderCheckoutLink`), which was in review at
BizPlug on that date and not released. Below it, a quote that offers only `partner_link` is sent to the business
as a request by email. `bizplug_checkout` is not used for orders.

## Which kit version works with which plug-ins

| Kit | Works with plug-ins | What changed for a plug-in |
| --- | --- | --- |
| 0.3.1 | 0.77.0 and later, each for the contracts its version calls (above) | Nothing. An unexpected error in the adapter answers 503 again instead of dropping the connection. |
| 0.3.0 | 0.77.0 and later, each for the contracts its version calls (above) | Nothing for the contracts it had. `market/1` is new, for the Market outlook activity. |
| 0.2.0 | 0.77.0 and later, each for the contracts its version calls (above) | Nothing. `McpClient` is how an adapter reaches its own system; BizPlug calls the adapter as before. |
| 0.1.0 | 0.77.0 and later, each for the contracts its version calls (above) | |

## What keeps them compatible

- **A published contract never changes in a way an existing adapter would fail.** New behaviour is a new contract
  version (`stay/2`), which a new plug-in version calls and a new kit version serves; the old one goes on being
  called for adapters that list it.
- **A DRAFT contract may still change.** When one does, the kit that follows it is a new minor version, its
  changelog entry says what an adapter has to change, and a row is added here with the plug-in version that calls
  the changed form.
- **An adapter says which contract it speaks, not which kit it has.** Its listing names the contract
  (`"contract": "order/1"`), every call carries it (`BizPlug-Contract`), and BizPlug never asks for a kit version.
  `bin/conform.ts` checks a running adapter against the contract as BizPlug calls it today.

When a contract or the plug-in version that calls it changes, change this page in the same pull request as the kit's
version.
