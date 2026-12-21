# Live-test checklist: Lodgify

How to check this adapter against a real Lodgify account. It covers the fourteen points of the README's "Not verified
against a live Lodgify account", and a few more found while comparing the adapter with a third party's copy of
Lodgify's reference (21 December 2026).

**Nothing here has been run on a real account yet.**

## Before you start

- [ ] An account whose plan includes the **Public API**. Ask Lodgify first: we have not confirmed which plans, or
      whether a trial, include it. Ask at the same time about registering as a provider (README point 13).
- [ ] Its API key. Lodgify's help centre is said to place it under Settings > Public API: note where it really is.
- [ ] A **test property** nobody can book for real, with a nightly rate, a cleaning fee, a **tax added on top** and a
      **refundable security deposit**, and a **different rate on one date**.
- [ ] A **test booking made by hand** in Lodgify on that property, three nights long, with free nights on both sides.
- [ ] Automatic messages **off for that property**, and an email address of your own to stand in for the guest.
- [ ] Node 22.18 or later, and `jq`.

Rules for the whole test:

- **This is a real account.** Part A only reads. Part B puts enquiries in the host's inbox: only on the test property.
- **This repository is public.** Never commit or paste an API key, a token, a guest's details or a raw answer from the
  account. Record field names, status codes and "same / different" only.

## Set up

Terminal 1, in the adapter's folder:

```bash
npm run dev
```

Terminal 2, same folder, **one line at a time**. The key is typed when asked, not written in the command, so it stays
out of the shell's history:

```bash
printf 'API key: '; read -rs LODGIFY_KEY; echo
API=https://api.lodgify.com
l() { curl -s -H "X-ApiKey: $LODGIFY_KEY" -H 'Accept: application/json' "$@"; }
```

The property and room type ids:

```bash
l "$API/v2/properties?page=1&size=50" | jq '.items[] | {id, name, is_active, currency_code, rooms: [.rooms[]? | {id, name}]}'
```

Pick free nights, long enough for the shortest stay, and fill in the dates of the booking you made by hand:

```bash
PROP=<property id>
ROOM=<room type id>
IN=<check-in, YYYY-MM-DD>
OUT=<check-out, YYYY-MM-DD>
BOOKED_IN=<the test booking's check-in>
BOOKED_OUT=<the test booking's check-out>
```

A quote the way the adapter asks for it, as `q <check-in> <check-out> <adults> <children>`. The last line is the status:

```bash
q() { l -G -w '\n%{http_code}\n' "$API/v1/quote/$PROP" -d "arrival=$1" -d "departure=$2" -d "roomTypes%5B0%5D.Id=$ROOM" -d "roomTypes%5B0%5D.guest_breakdown.adults=$3" -d "roomTypes%5B0%5D.guest_breakdown.children=$4"; }
```

## Part A: read only

### A1. The adapter's own run

```bash
npm run play -- api_key="$LODGIFY_KEY" property_ids="$PROP" --unit "$PROP-$ROOM" --dates "$IN:$OUT"
```

- [ ] Every line says `ok`. `the adapter cannot say (...)` gives the reason: go to the check it names.
- [ ] Name, guest count, open nights and nightly prices are the ones Lodgify shows. **No open days although nights
      are free** points to A3.

### A2. Properties and rooms (README points 8 and 9)

```bash
l "$API/v2/properties/$PROP/rooms" | jq '.[] | {id, max_people, units, bedrooms, bathrooms, pets_allowed, adults_only}'
```

- [ ] `max_people` is a number and counts adults and children together. A room type without one is not offered.
- [ ] `is_active` is true for the properties a guest can book, and false for one that is not on a website.
- [ ] With a room type that has `units` above 1: when one unit is booked, the night still shows as free.

### A3. Nightly prices (README point 6)

**A likely surprise.** Our notes say `price_per_day` is a plain number. The third party's copy shows an object with an
amount and a currency.

```bash
l "$API/v1/rates/calendar?houseId=$PROP&roomTypeId=$ROOM&startDate=$IN&endDate=$OUT" | jq '{entries: length, sample: (.[:3] | map({date, is_default, prices: [.prices[]? | {min_stay, max_stay, price_type: (.price_per_day | type), price_per_day}]})), defaults: ([.[] | select(.is_default) | .date])}'
```

- [ ] `price_type` is `number`. *Otherwise:* `ratesOf` in `src/mapping.ts`. With an object, the calendar has **no
      prices**, and BizPlug blocks a day without one.
- [ ] The default rate has no `date`. *Otherwise* the adapter takes it for that date only, and a day without its own
      rate cannot be quoted.
- [ ] Repeat for the date with its own rate: that rate **replaces** the default and is not added to it.
- [ ] The tier with the lowest `min_stay` is the price and shortest stay Lodgify shows. Record what 0 or no
      `min_stay` means.

### A4. The day a guest leaves (README points 1 and 7)

```bash
l "$API/v1/availability/$PROP/$ROOM?periodStart=$BOOKED_IN&periodEnd=$BOOKED_OUT" | jq '.[] | {period_start, period_end, is_available, available, total_units}'
echo "booked from $BOOKED_IN, leaving $BOOKED_OUT"
```

- [ ] Record which is true: the closed period ends **on the last night** (one day before the guest leaves), or **on
      the day the guest leaves**. The adapter does not know, so it never quotes a stay that needs the last day of a
      closed period. *Then settle it:* `edge` in `src/mapping.ts`.
- [ ] Do the same for nights **blocked by hand** without a booking: the answer may differ.
- [ ] The dates are the property's own days, not moved by a time zone. Try a property far from UTC if there is one.

### A5. The guest's total (README points 3, 4, 5, 9 and 14)

The most important check: the adapter signs this total as the exact price.

```bash
q "$IN" "$OUT" 2 0 | sed '$d' | jq 'if type=="array" then map({plan: .rate_type.name, currency, rent, discount, fees: [.fees[]? | {type, name, value}], add_ons: [.add_ons[]? | .value], taxes, security_deposit, reservation_deposit, total, warnings: [.warnings[]?.type]}) else {code, message} end'
```

- [ ] The adapter's quote in A1, `total` here, and what a guest pays on the business's own Lodgify site for the same
      stay and two guests are **equal to the cent**.
- [ ] **The refundable deposit.** Is `security_deposit` inside `total`? The adapter accepts both, and when it is inside
      it is part of the price the guest is told. Compare with how Lodgify's own site shows it. *If that misleads a
      guest:* `readQuote` in `src/mapping.ts`.
- [ ] The tax is in `taxes` and in `total`.
- [ ] A normal quote has **no `warnings`**. If a good quote carries one (even `Unknown`), the adapter refuses it.
- [ ] With a discount or promotion set on the property: record whether `rent` is before or after `discount`.
- [ ] One entry comes back. With several, the adapter quotes **nothing**: record how many, and which one the site uses.
- [ ] `q "$IN" "$OUT" 1 1` and `q "$IN" "$OUT" 2 0`: with a fee per extra guest set, record whether a child counts.
- [ ] *Otherwise:* `readQuote` in `src/mapping.ts`. **Do not let a business connect until this is right.**

### A6. Stays Lodgify should refuse (README point 2)

Set each limit on the test property, then run `q` with a stay that breaks **only that one**. Lodgify's docs do not say
whether it answers an error, a warning or simply a price.

| Stay | What to run | Status, `code` or `warnings` | Still priced? |
| --- | --- | --- | --- |
| Taken nights | `q "$BOOKED_IN" "$BOOKED_OUT" 2 0` | | |
| Shorter than the shortest stay | | | |
| Longer than the longest stay | | | |
| More guests than `max_people` | | | |
| Less than the advance notice, set in days | | | |
| Less than the advance notice, set in hours | | | |
| Past the booking window | | | |
| Inside the preparation time after a booking | | | |
| A day closed for arrival | | | |
| Children in an adults-only property | | | |

- [ ] Run the adapter for the same stays with `play --dates`. **Where Lodgify still gives a price, the adapter must
      not quote.** `play` always asks for at most two adults, so the guest rows need BizPlug or a test.
- [ ] Known today: a **longest stay, preparation time and days closed for arrival** are not checked by the adapter. If
      Lodgify prices them too, they need a fix. Notice, booking window and adults-only are the change in
      [#142](https://github.com/msg2ai/bizplug-plugins/pull/142): until it is merged they are not checked either.

The settings themselves:

```bash
l "$API/v2/rates/settings?houseId=$PROP" | jq 'del(.fees, .taxes, .promotions)'
```

- [ ] With **no** limit set in Lodgify, record the value of each field: 0, -1, `null` or absent. #142 reads 0 or less
      as no limit.
- [ ] Set the notice in days, then in hours. Record whether only one field changes, or both. #142 reads them as two
      separate limits, not added together.
- [ ] The check-in and check-out hours are the ones Lodgify shows.

### A7. A refused key and the rate limit (README points 10 and 12)

```bash
curl -s -w '\n%{http_code}\n' -H 'X-ApiKey: made-up' "$API/v2/properties?page=1&size=1"
l -o /dev/null -D - "$API/v2/properties?page=1&size=1" | grep -iE '^(HTTP|retry-after|x-rate|ratelimit)'
```

- [ ] A made-up key answers **401**, which the adapter reads as "connect the account again". Record a 403 too: with
      Lodgify's own error it is read as "check the key", without it as a 503.
- [ ] Record any rate-limit headers. **Do not force a 429**: the limit may be shared by everything on the account.
- [ ] Note whether Lodgify offers a read-only key. Creating an enquiry needs one that can write.

## Part B: real enquiries, on the test property only

Stop here unless Part A is right, automatic messages are off for the property, and its owner has agreed.

### B1. The adapter's own request

```bash
npm run play -- api_key="$LODGIFY_KEY" property_ids="$PROP" --unit "$PROP-$ROOM" --dates "$IN:$OUT" --hint off --book host_confirms
```

It is sent for "Test Guest", `guest@example.com`, without a phone, and it **stays in the inbox**.

- [ ] `requested`, then `the same quote booked again answers the same booking`, and **one** enquiry in Lodgify.
- [ ] The host sees the dates, the guests, the name, the email and the text "BizPlug plug-in: booking request. Quoted
      ...". If that text is not shown, the host does not see the price the guest was given.
- [ ] The nights are still free: an enquiry holds nothing.

### B2. Names, messages and the host's answer (README point 11)

Made directly, to see Lodgify's own answers, with your address and a one-word name:

```bash
EMAIL=<your own address>
E=$(l -X POST "$API/v1/reservation/enquiry" -H 'Content-Type: application/json' -d "{\"arrival\":\"$IN\",\"departure\":\"$OUT\",\"property_id\":$PROP,\"room_type_id\":$ROOM,\"guest_breakdown\":{\"adults\":2,\"children\":0},\"guest\":{\"guest_name\":{\"first_name\":\"Test\"},\"email\":\"$EMAIL\"},\"source_text\":\"BizPlug live test\"}")
echo "$E"
```

- [ ] The answer is a plain number, and Lodgify took a first name alone. *Otherwise:* `createEnquiry` in
      `src/lodgify.ts` and `book()` in `src/app.ts`.
- [ ] Record whether anything reached `$EMAIL`, and whether the host was told about the enquiry.

What the adapter reads to tell the guest what the host decided:

```bash
state() { l "$API/v1/reservation/enquiry/$1" | jq '{status, is_deleted, upgraded_booking_id}'; }
state "$E"
```

- [ ] **New:** `Open`, no `upgraded_booking_id`.
- [ ] **Declined** in Lodgify: `status` is `Declined`.
- [ ] A second enquiry, **accepted** as a booking: `upgraded_booking_id` is a number. Then
      `l "$API/v1/reservation/booking/<that number>" | jq '{status, is_deleted}'` says `Booked`.
- [ ] A third, **moved to the trash**: it still answers, with `is_deleted` true. A 404 would be told to the guest as
      an error, not as declined.
- [ ] *Otherwise:* `bookingState` in `src/app.ts`.

### B3. The booking link (README point 14)

Open the property's page on the business's own site, choose dates and guests, and copy the address. Replace the values
by `{property_id}`, `{check_in}`, `{check_out}`, `{adults}` and so on (README, "How guests book"):

```bash
PAGE='<that address, with the placeholders>'
npm run play -- api_key="$LODGIFY_KEY" property_ids="$PROP" booking_url="$PAGE" --unit "$PROP-$ROOM" --dates "$IN:$OUT" --hint off --book partner_link
```

- [ ] Open the address it prints: the page shows the same property, dates, guests and **the same total**.
- [ ] Write the form of the address down (without the business's name): it can help other hosts fill in the field.

## Also to check

- [ ] **BizPlug's conformance test**, against the adapter on your machine, with the token `play` prints at the end of
      A1: `npx @bizplug/cli integration test http://127.0.0.1:8787 --insecure-local --token <token>`.
- [ ] **The menu path** to the API key: put it in the `help` of `api_key` in `listing/lodgify.json` and the published
      `community/integrations/lodgify.json`, which do not say where it is.

## Clean up

- [ ] Every test enquiry and booking is declined or in the trash, and the nights are open.
- [ ] `unset LODGIFY_KEY`, stop the adapter, and delete `.dev/`.
- [ ] Automatic messages, prices and settings are as the owner had them.

## Results

| Check | README point | Date | Right? | What Lodgify really did (no key, no guest details) |
| --- | --- | --- | --- | --- |
| A1 The adapter's own run | | | | |
| A2 Properties and rooms | 8, 9 | | | |
| A3 Price format, default rate | 6 | | | |
| A4 The day a guest leaves | 1, 7 | | | |
| A5 The guest's total | 3, 9, 14 | | | |
| A5 Security deposit | 3 | | | |
| A5 Several plans, children | 4, 5 | | | |
| A6 Stays to refuse | 2 | | | |
| A6 What 0 means, days and hours | 2 | | | |
| A7 Refused key, rate limit | 10, 12 | | | |
| B1 One request, seen by the host | 11 | | | |
| B2 Name, messages, statuses | 11 | | | |
| B3 The booking link | 14 | | | |
| Registered as a provider | 13 | | | |
| Menu path | 10 | | | |
| Conformance test | | | | |

When a point is right, take it out of the README's list. When it is wrong, fix the code, and change the stand-in in
`test/helpers.ts` to the real shape, with made-up values.
