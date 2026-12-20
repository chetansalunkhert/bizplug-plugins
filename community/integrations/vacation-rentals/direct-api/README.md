# bizplug-direct-api

An adapter that serves a host's homes, open nights and prices from the host's **own booking system** to their
[BizPlug](https://www.bizplug.ai) plugin in ChatGPT and Claude. It speaks BizPlug's
[`stay/1`](https://github.com/msg2ai/bizplug-plugins/blob/main/integrations/stay-1.md) contract on one side and, on
the other, a booking system that offers the four calls below on an address the host gives when connecting.

In BizPlug's portal it is listed as **Custom API**: a host whose booking system is their own picks Custom API under
Property management systems (PMS), next to Guesty, Hospitable, Lodgify and the other listed systems, and gives the
address and key of their own API.

MIT licence. No database, no dependencies, no call to an AI. No guest data is kept, and nothing is written to the
host's system. What the booking system answers is kept in the adapter's memory only, for as long as it is fresh and
for while the system is slow or down ("A slow or failing system", below).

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
| `GET /v1/units` | The listings call, kept for 10 minutes |
| `GET /v1/calendar` | The rates for each night's price and minimum stay, and the reserved-dates feed for which nights are taken; each kept for two minutes, and its last good answer kept while the system is slow or down |
| `POST /v1/quote` | The quote call's total, signed as it is, asked for each time and never kept. Its parts go into the offer only when rent and parts make the total exactly |
| `POST /v1/book` | `partner_link` only: the guest books and pays on the host's website, on the home's page with the dates and guests filled in (WP Booking System parameters `wpbs-selection-start`, `wpbs-selection-end`, and `guests`) |

A stay is signed **unavailable** when the group is larger than the home sleeps (`too_many_guests`), a night is in
the reserved-dates feed (`dates_unavailable`), or the quote call refuses it under the booking rules
(`below_minimum_stay`, else `booking_rules`). It is **unknown** when the quote call does not accept the dates for
another reason, answers for another stay or currency, or gives a total that cannot be passed on exactly.

At most eight calls reach one booking system at once from one process, a quote before the reads that wait, and a read
that failed quickly (a 5xx, a dropped connection) is asked once more. Each system has its own eight places, so a
business whose system hangs does not keep another's waiting.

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

## A slow or failing system

The adapter keeps what the booking system answered, in the memory of its own process only: each home's reserved
dates, its rates for a range, and the list of homes. Nothing is written anywhere, and nothing of a quote is kept:
the website's total is asked for each time.

- A copy is served as it is while it is two minutes old (the homes' list: ten minutes). Once it is older, it is
  served while it is read again, and the question waits up to 5 seconds for that read: a system that answers as
  usual gives a fresh answer, and a slow one leaves the copy served. A quote waits 1 second for each, because the
  website's total is still to be asked for.
- With no copy yet, the question waits up to 6 seconds for the read (connecting waits up to 15 for the homes). A
  read that is not done by then fails that question and goes on for up to 20 seconds: the next question is answered
  from the copy it made. So on a system that takes 5 seconds a call, the first question about many homes fails
  once, and every question after that is answered at once.
- When the system fails (a 5xx, no answer, an answer that cannot be read), its last good answer is served for an
  hour, and the system is left alone for 30 seconds before it is asked again. After that hour the adapter fails:
  BizPlug uses the homes and dates the host published, and shows the error on the Integrations tile.
- A refused key is never covered by an older answer: every copy read with that key is dropped, and the next call
  says the key was refused, so BizPlug asks the host to connect again. Copies are kept apart by key: a mistyped or
  refused key takes nothing from another connection to the same system.
- **Check the connection** asks the system again, at most once a minute, and reports what it says. While the system
  is not answering, its label says for how long, and that the plugin shows what the system said then. It says so of
  the reserved dates alone when only their feed is failing.

What a calendar shows while the system is down can be an hour old. A quote is not: its total comes from the website
each time, and the website refuses the dates it will not take.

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
- **A slow system.** Measured with BizPlug's own code asking the adapter, on a stand-in that answers every call
  after the same delay and offers 2 to 20 homes. Connecting answers in every case up to 5 seconds a call (before this
  change it failed from 6.5 seconds on). Once the adapter holds the system's answers, every question about a month
  already asked is answered in under 50 milliseconds, and so is a month asked again, whatever the delay. What can
  still fail is the first question that needs a read for which no copy exists. A month takes two calls for each home
  (its rates and its dates), eight at a time, and the question waits 6 seconds: so it fails from about 3 seconds a
  call with 8 homes, 2 seconds with 12 and 1.2 seconds with 20. A new month, while the dates are still fresh, takes
  one call for each home: about 6 seconds a call with 8 homes, 3 with 12 and 2 with 20. The question after it is
  answered at once. One real system's read calls were sometimes slow (about 5 seconds).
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
