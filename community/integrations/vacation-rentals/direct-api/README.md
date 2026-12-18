# bizplug-direct-api

An adapter that serves a host's homes, open nights and prices from the host's **own booking system** to their
[BizPlug](https://www.bizplug.ai) plugin in ChatGPT and Claude. It speaks BizPlug's
[`stay/1`](https://github.com/msg2ai/bizplug-plugins/blob/main/integrations/stay-1.md) contract on one side and, on
the other, a booking system that offers the four calls below on an address the host gives when connecting.

In BizPlug's portal it is listed as **Custom API**: a host whose booking system is their own picks Custom API under
Property management systems (PMS), next to Guesty, Hospitable, Lodgify and the other listed systems, and gives the
address and key of their own API.

MIT licence. No database, no dependencies, no call to an AI. No guest data is kept, and nothing is written to the
host's system.

## The booking system's side

| Call | Used for |
| --- | --- |
| `GET {api_base}/listings?apikey=` | The homes: id (`sourceId`), name, guests it sleeps, bedrooms, bathrooms, summary, photos, the home's page (`directBookingUrl`), minimum stay, pets |
| `GET {api_base}/rates?apikey=&propertyid=&mindate=&maxdate=` | Each night's base price and minimum stay |
| `GET {api_base}/quote?apikey=&propertyid=&check_in=&check_out=` | The total the website charges for a stay, with its discount, cleaning fee and taxes |
| `GET {api_base}/ecbo/{propertyId}` | The reserved stays of that home, as iCalendar (no key; end date not included) |

The exact fields and error codes are in `src/client.ts`.

The adapter reads at most 2 MB of one answer. A larger one is refused as unreadable: the service it runs in serves
every adapter from one process, so a system that answers with an endless or a huge page must not use up the memory
they all share.

## What it answers BizPlug

| Call | Answered from |
| --- | --- |
| `GET /v1/units` | The listings call, read again every 10 minutes |
| `GET /v1/calendar` | The rates for each night's price and minimum stay; the reserved-dates feed for which nights are taken |
| `POST /v1/quote` | The quote call's total, signed as it is. Its parts go into the offer only when rent and parts make the total exactly |
| `POST /v1/book` | `partner_link` only: the guest books and pays on the host's website, on the home's page with the dates and guests filled in (WP Booking System parameters `wpbs-selection-start`, `wpbs-selection-end`, and `guests`) |

A stay is signed **unavailable** when the group is larger than the home sleeps (`too_many_guests`), a night is in
the reserved-dates feed (`dates_unavailable`), or the quote call refuses it under the booking rules
(`below_minimum_stay`, else `booking_rules`). It is **unknown** when the quote call does not accept the dates for
another reason, answers for another stay or currency, or gives a total that cannot be passed on exactly.

At most eight calls reach a booking system at once from one process, and a read that failed quickly (a 5xx, a
dropped connection) is asked once more while BizPlug is still waiting.

## Reserved dates

Each home's feed is read again every two minutes, so a new, changed or cancelled reservation shows the next time a
guest asks. Nobody uploads the dates as a file.

- A stay takes its nights from `DTSTART` up to, not including, `DTEND`. All-day dates (`DTSTART;VALUE=DATE` and
  `DTEND;VALUE=DATE`) are what the adapter expects; a date-time is read as the date it writes, whatever its zone or
  offset, and one written as 24:00 takes its own day too.
- An event with a `DURATION` takes the whole days and weeks it names; one with neither `DTEND` nor `DURATION` takes
  one day.
- An all-day event whose end is its own day, which the format forbids, takes that one night: a one-night stay written
  with an inclusive end looks exactly like that. A moment written twice takes none.
- An event marked `STATUS:CANCELLED` was cancelled: its nights are free.
- Two events over the same nights reserve them once.
- What cannot be read makes the whole feed unreadable, and the adapter answers 503 for that home's calendar and for
  any stay in it. A stay must never be read shorter than it is, nor a night offered on a calendar only partly
  understood:
  - a text that does not begin with `BEGIN:VCALENDAR` (an error page that mentions one), and a feed that stops before
    `END:VCALENDAR`, inside an event or between two, because the reservations after the cut are not known;
  - an event with no start, a date that is not one, an end before the start, a duration with hours in it, a second
    start, end or duration in the same event, or a duration beside an end;
  - a start or an end that is not read as one (a damaged name, a stray mark before it, a line glued to the one
    above), or found where it does not belong: at the calendar's own level, so its event lost its first line, or
    inside the event's alarm, where it would be lost;
  - anything inside an event but its alarm, a line that opens or closes a component and carries more on it, a line
    that closes what was not open, and any line inside a calendar that is not a property;
  - a recurring event (`RRULE` or `RDATE`), whose other occurrences are nights the feed does not list.

  BizPlug then uses the homes and dates the host published instead, and shows the error on the host's Integrations
  tile.

When the feed or the rates cannot be read (the system is down, answers slowly or in another form), BizPlug falls
back the same way: the plugin shows the host's published homes with the dates the host uploaded, and nothing is
priced from the adapter.

## Connecting

In the portal's **Custom API** form the host fills in: the API address (`api_base`, https), the API key, optionally
the currency (default USD) and the ids of the homes to offer (`property_ids`; BizPlug offers at most 50; empty: every
active home with a guest count). The address is the part the four calls have in common, before `/listings`,
`/rates`, `/quote` and `/ecbo`. All of it is sealed in the connection token BizPlug holds and kept nowhere else.

Connect checks the key and the homes by reading them, so a wrong address or key is refused with the reason.

## What has been checked, and what has not

- Before the adapter was merged it was run read-only against one booking system: connecting, the homes, a calendar,
  a quote equal to the website's total, the signature and the booking link all answered.
- BizPlug's own side of `stay/1` was run against this adapter in one process, on the stand-in: connecting, a month's
  calendar with exactly the reserved nights blocked, every rule above, a signed quote BizPlug accepts, an unavailable
  stay, and the booking link.
- `bizplug integration test` has not been run against the deployment, and no booking was completed through the link.
- **A slow booking system fails.** The adapter gives a call 4 seconds. BizPlug waits 8 seconds for a calendar and
  asks for the calendars of up to 20 homes at once, which the adapter reads eight calls at a time. Measured on a
  stand-in that answers every call after the same delay, with nothing cached yet: a call that takes 4 seconds or
  more always fails; 20 homes need every call under about 1.4 seconds, 12 homes under about 2.4 and 8 homes under
  about 3.7. One real system's read calls were sometimes slow (about 5 seconds). When a month fails, BizPlug uses the
  published homes and dates and shows the error on the Integrations tile.
- Connect it on a test plugin first and check its homes, open nights and prices against the website.

## Try it

Node 22.18 or later. Everything below runs on made-up homes and prices:

```bash
npm run demo     # connects, lists the homes, reads a calendar, quotes, books
npm test
```

## Settings

Only the kit's variables (its README: Deploy). Nothing about a host is configured here: each host's API address and
key come with their connection.
