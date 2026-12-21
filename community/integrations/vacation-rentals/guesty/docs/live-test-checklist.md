# Live-test checklist: Guesty

How to check this adapter against a real Guesty account. It covers the ten points of the README's "Not verified
against a live Guesty account", and four more found while reading Guesty's documentation (21 December 2026).

**Nothing here has been run yet.** "Guesty's docs" means [open-api-docs.guesty.com](https://open-api-docs.guesty.com)
as read on that day.

## Before you start

- [ ] An Open API client ID and secret. Guesty's quick start names the place as Integrations > Developer tools >
      OAuth applications. The secret is shown once.
- [ ] A **test listing** nobody can book for real, priced, with a cleaning fee and a **tax added on top** of the price.
- [ ] Guesty automations **off for that listing**, and an email address of your own to stand in for the guest.
- [ ] Node 22.18 or later, and `jq`.

Rules for the whole test:

- **No sandbox was found in Guesty's docs**, so this is a real account. Part A only reads. Part B makes real reservations:
  only on the test listing.
- **Five access tokens a day per client ID.** This checklist uses two: one for the adapter, one for `curl`.
- **This repository is public.** Never commit or paste a client ID, a secret, a token, a guest's details or a raw
  answer from the account. Record field names, status codes and "same / different" only.

## Set up

Terminal 1, in the adapter's folder. The file store keeps the access token across restarts:

```bash
STORE_URL=file:./.dev/guesty.db npm run dev
```

Terminal 2, same folder, **one line at a time**. The secret is typed when asked, not written in the command, so it stays
out of the shell's history. Pick open nights, long enough for the listing's minimum stay:

```bash
printf 'Client ID: ';     read -r  GUESTY_ID
printf 'Client secret: '; read -rs GUESTY_SECRET; echo
LISTING=<test listing id>
IN=<check-in, YYYY-MM-DD>
OUT=<check-out, YYYY-MM-DD>
API=https://open-api.guesty.com/v1
```

## Part A: read only

### A1. The adapter's own run

```bash
npm run play -- client_id="$GUESTY_ID" client_secret="$GUESTY_SECRET" listing_ids="$LISTING" --unit "$LISTING" --dates "$IN:$OUT"
```

- [ ] Every line says `ok`.
- [ ] Name, guest count, open nights and nightly prices are the ones Guesty shows.

Now a token for `curl`, to see Guesty's own answers. **Run this once:**

```bash
GT=$(curl -s https://open-api.guesty.com/oauth2/token \
  -d grant_type=client_credentials -d scope=open-api \
  --data-urlencode "client_id=$GUESTY_ID" --data-urlencode "client_secret=$GUESTY_SECRET" | jq -r .access_token)
g() { curl -s -H "Authorization: Bearer $GT" -H 'Accept: application/json' "$@"; }
```

### A2. Shapes of the answers (README point 1)

**`ids` on listings.** Guesty's docs say comma-separated. Use two listing ids:

```bash
g "$API/listings?ids=$LISTING,<another listing id>&fields=_id" | jq 'if type=="array" then {envelope:"array",count:length} else {envelope:keys,count:(.results|length)} end'
```

- [ ] `count` is 2. The adapter reads an array or `results`. *Otherwise:* `listings()` in `src/guesty.ts`.

**The calendar.** Guesty's docs show one day object; the adapter expects `{ data: { days } }`:

```bash
g "$API/availability-pricing/api/calendar/listings/$LISTING?startDate=$IN&endDate=$OUT&includeAllotment=true" \
  | jq '{type:type, keys:(if type=="object" then keys else null end), data:(if type=="object" then (.data | if type=="object" then keys else type end) else null end), day:((if type=="array" then . elif (.data|type)=="array" then .data else (.data.days // .days) end) | if type=="array" then (.[0]|keys) else null end)}'
```

- [ ] The days are in `data.days`, `data`, `days` or a plain array, and a day has `date`, `status`, `price`, `currency`
      and `minNights`. *Otherwise:* `calendar()` in `src/guesty.ts`. An unknown shape is read as **no days**, so every
      night shows as taken and **no error is shown**.
- [ ] A multi-unit listing, if there is one, has a number in `allotment`.

The reservations list is checked in B2.

### A3. The guest's total (README point 2)

The most important check: the adapter signs this total as the price. It adds up every line of `invoiceItems`.

```bash
g -X POST "$API/quotes" -H 'Content-Type: application/json' \
  -d "{\"listingId\":\"$LISTING\",\"checkInDateLocalized\":\"$IN\",\"checkOutDateLocalized\":\"$OUT\",\"source\":\"BizPlug\",\"guestsCount\":2,\"ignoreCalendar\":false,\"ignoreTerms\":false,\"ignoreBlocks\":false}" \
  | jq '.rates.ratePlans[] | (.money.money // .money) as $m | {plan:.ratePlan.name, notApplicable, currency:$m.currency, items:[$m.invoiceItems[]|{title,normalType,amount}], sum:([$m.invoiceItems[].amount]|add), subTotalPrice:$m.subTotalPrice, totalTaxes:$m.totalTaxes}'
```

- [ ] The adapter's quote in A1, `sum` here, and the guest's total in Guesty for the same stay and two guests are
      **equal to the cent**.
- [ ] The tax is one of the `items`. If it is only in `totalTaxes`, the adapter quotes **too little**.
- [ ] With several rate plans, the cheapest one that applies is one the guest may really book.
- [ ] *Otherwise:* `priceOf` and `pickRatePlan` in `src/mapping.ts`. **Do not let a business connect until this is right.**

### A4. Refusals and access tokens (README points 3 and 4)

**A refusal that is not about the token.** Repeat the A3 call for nights that are **taken**, with
`-o /dev/null -w '%{http_code}\n'` in place of the `jq` line, then once more to read the message.

- [ ] Record the status and the words. They must not count as a token problem: `isTokenError` in `src/guesty.ts`.

**A token that is refused.** Guesty's docs give both 401 and 403 for an expired token:

```bash
curl -s -w '\n%{http_code}\n' -H "Authorization: Bearer made-up" "$API/listings?limit=1"
```

- [ ] Record the status and the words. Do the same with `$GT` once it is over 24 hours old: the answers may differ.
- [ ] See "Known gap: 403" below.

**Two tokens at once.** The adapter's token was given first, `$GT` second:

```bash
npm run play -- client_id="$GUESTY_ID" client_secret="$GUESTY_SECRET" listing_ids="$LISTING" --unit "$LISTING" --hint off
```

- [ ] Still all `ok`, so the first token goes on working. The adapter does not depend on it, but another program with
      the same client ID would.
- [ ] **Last of all, after Part B:** renew the secret in Guesty and repeat. Record whether the token already given
      still works.

### A5. Lengths (README point 9)

```bash
printf %s "$GT" | wc -c; printf %s "$GUESTY_SECRET" | wc -c
```

- [ ] The secret is at most 500 characters, and A1 connected. Record both numbers.

## Part B: real reservations, on the test listing only

Stop here unless Part A is right, automations are off for the listing, and its owner has agreed.

### B1. The adapter's own booking

```bash
npm run play -- client_id="$GUESTY_ID" client_secret="$GUESTY_SECRET" listing_ids="$LISTING" --unit "$LISTING" --dates "$IN:$OUT" --hint off --book bizplug_checkout
```

This holds the stay and releases it at once, for "Test Guest", `guest@example.com`, without a phone.

- [ ] `held`, then `the hold was released again`, and **one** reservation in Guesty, cancelled.
- [ ] Guesty took a guest **without a phone** (README point 5).

Repeat with `--book host_confirms`. It makes an **inquiry that stays**: cancel it in Guesty by hand.

- [ ] `requested`, and one inquiry in Guesty.

### B2. A hold that ends by itself (README points 1, 5, 6, 7 and 8)

`play` releases its hold, so this one is made directly. `0.17` is Guesty's shortest hold (the docs list 0.17, 0.25,
0.5, 12 and more; 0.17 hours is about 10 minutes). The guest has a one-word name:

```bash
EMAIL=<your own address>
Q=$(g -X POST "$API/quotes" -H 'Content-Type: application/json' \
  -d "{\"listingId\":\"$LISTING\",\"checkInDateLocalized\":\"$IN\",\"checkOutDateLocalized\":\"$OUT\",\"source\":\"BizPlug\",\"guestsCount\":2}" | jq -r ._id)
R=$(g -X POST "$API/reservations-v3/quote" -H 'Content-Type: application/json' \
  -d "{\"quoteId\":\"$Q\",\"status\":\"reserved\",\"reservedUntil\":0.17,\"guest\":{\"firstName\":\"Test\",\"lastName\":\"-\",\"email\":\"$EMAIL\",\"phones\":[]},\"origin\":\"BizPlug\"}" \
  | tee /dev/stderr | jq -r '.reservationId // ._id')
echo "$R"
```

- [ ] Guesty took `lastName: "-"`. *Otherwise:* `book()` in `src/app.ts`.
- [ ] The id has at most 40 letters, digits, `_` or `-`. *Otherwise:* `RESERVATION_ID` in `src/guesty.ts`.

```bash
g "$API/reservations-v3?reservationIds%5B%5D=$R" | jq '{type:type, keys:(if type=="object" then keys else null end), first:((if type=="array" then . else (.reservations // .results // .data) end)[0] | {id:(._id // .reservationId), status})}'
g -w '\n%{http_code}\n' "$API/reservations-v3?reservationIds%5B%5D=000000000000000000000000"
```

- [ ] The first answers this reservation with `status` `reserved`. *Otherwise:* `reservation()` in `src/guesty.ts`.
- [ ] The second, an id that does not exist: record the status and the shape. An empty list reads as `released` for a
      hold and `declined` for a request; an error becomes a 503.

Wait 15 minutes, then ask for `$R` again and repeat the calendar call of A2.

- [ ] The reservation is no longer `reserved`, and its nights are `available` again. *Otherwise,* a hold BizPlug fails
      to release would block the nights: cancel it by hand, and do not offer `bizplug_checkout`.
- [ ] Also check the 12 hours the adapter really uses: make one more with `12` and look at its end time in Guesty,
      then cancel it.

### B3. Guest messages (README point 10)

- [ ] With automations off, nothing reached `$EMAIL`.
- [ ] Turn on **one** automation, limited to the test listing, and repeat B2. Record whether a reservation made, and
      one cancelled, through the API triggers it, and whether it can be filtered on the origin `BizPlug`.
- [ ] Ask Guesty's support whether the API can keep automations from running. Their docs do not say.

## Also to check

- [ ] **Known gap: 403.** Guesty's docs give, for an expired token, a 403 with "You don't have permission to access,
      please contact Guesty support." The adapter asks for a new token only on a **401** whose words it knows. Tried on
      21 December 2026 with made-up answers: on that 403 it asked for no new token, and did not tell the business to
      connect again. It renews a token five minutes early, so this matters when Guesty ends one sooner. Decide on the
      fix with the real answer from A4: a 403 can also mean the application lacks a permission.
- [ ] **Confirming and recording the payment.** `play` does not do this. On a hold made as in B2, with `12`:
      `PUT $API/reservations-v3/$R/status` with `{"status":"confirmed"}`, then `POST $API/payments/record` with
      `{"reservationId":"<id>","amount":1,"paymentMethod":{"method":"OTHER"},"note":"BizPlug test"}`. Both are accepted
      and the payment shows in Guesty. Cancel the reservation afterwards.
- [ ] **The menu path.** Note where the account really shows Open API applications. `listing/guesty.json`, the
      published `community/integrations/guesty.json` and the README say Integrations > Guesty Open API.
- [ ] **BizPlug's conformance test**, against the adapter on your machine, with the token `play` prints at the end of
      A1: `npx @bizplug/cli integration test http://127.0.0.1:8787 --insecure-local --token <token>`.

## Clean up

- [ ] Every test reservation and inquiry is cancelled in Guesty, and the nights are open.
- [ ] `unset GUESTY_ID GUESTY_SECRET GT`, stop the adapter, and delete `.dev/`.
- [ ] Automations are as the owner had them.

## Results

| Check | README point | Date | Right? | What Guesty really did (no secrets, no guest details) |
| --- | --- | --- | --- | --- |
| A1 The adapter's own run | | | | |
| A2 `ids`, calendar shape | 1 | | | |
| A3 The guest's total | 2 | | | |
| A4 Refusals, token refused | 3 | | | |
| A4 Two tokens, renewed secret | 4 | | | |
| A5 Lengths | 9 | | | |
| B1 No phone, hold, inquiry | 5 | | | |
| B2 One-word name | 5 | | | |
| B2 A hold ends by itself | 6 | | | |
| B2 Reservation id | 7 | | | |
| B2 Reservations list, unknown id | 1, 8 | | | |
| B3 Guest messages | 10 | | | |
| 403 | | | | |
| Confirm and payment | | | | |
| Menu path | | | | |
| Conformance test | | | | |

When a point is right, take it out of the README's list and remove its `[verify]` in the code. When it is wrong, fix
the code, and change the recorded answers in `test/fixtures/` to the real shape, with made-up values.
