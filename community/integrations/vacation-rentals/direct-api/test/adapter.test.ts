/**
 * What the adapter promises BizPlug, and what it must never do, checked against the stand-in for a host's booking
 * system (helpers.ts). Every call here is signed the way BizPlug signs it.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { payloadOf, verifyJws, type FetchLike, type Jwk } from "../../../kit/src/index.ts";
import { bookingPage, type Pacing } from "../src/app.ts";
import { reservedStays } from "../src/client.ts";
import { API, BASE, KEY, NOW, STAY, fakeHost, makeApp } from "./helpers.ts";

type App = ReturnType<typeof makeApp>;
/** A signed quote for `stay`, and the body /v1/book takes for it. */
async function quoteFor(app: App, token: string, stay: Record<string, unknown> = STAY) {
  const r = await app.bizplug.call("POST", "/v1/quote", { token, body: stay });
  assert.equal(r.status, 200, r.text);
  const jws = r.json.offer?.signature.jws as string;
  const body = (method: string) => ({ method, offer: jws, ...stay, guest: { name: "Ana Silva", email: "ana@example.com" } });
  return { answer: r.json, offer: r.json.offer?.offer as Record<string, any>, jws, body }; // eslint-disable-line @typescript-eslint/no-explicit-any
}

test("connect: the key is checked by reading the homes, and the token carries the connection, never the key", async () => {
  const app = makeApp();
  const r = await app.bizplug.call("POST", "/v1/connect", { body: { fields: { api_base: API, api_key: KEY } } });
  assert.equal(r.status, 200, r.text);
  assert.equal(r.json.label, "Own booking system: 2 homes, 2 left out");
  const token = r.json.connection_token as string;
  assert.match(token, /^dap_[A-Za-z0-9_-]+$/);
  assert.ok(!token.includes(KEY) && !token.includes("casa-azul"), "the address and key travel sealed");

  // BizPlug asks for the status right after connecting: answered from what was just read.
  const asked = app.host.calls.length;
  const status = await app.bizplug.call("GET", "/v1/status", { token });
  assert.deepEqual(status.json, { ok: true, label: "Own booking system: 2 homes, 2 left out", units: 2, billing: { state: "free" } });
  assert.equal(app.host.calls.length, asked);

  for (const fields of [
    {},
    { api_base: API },
    { api_base: API, api_key: "" },
    { api_base: API, api_key: "wrong-key" },
    { api_base: API, api_key: "bad key" },
    { api_key: KEY },
    { api_base: "http://api.casa-azul.example/api", api_key: KEY },
    { api_base: "https://user:pw@api.casa-azul.example/api", api_key: KEY },
    { api_base: "https://api.casa-azul.example/api?x=1", api_key: KEY },
    { api_base: "https://elsewhere.example/api", api_key: KEY },
    { api_base: API, api_key: KEY, currency: "dollars" },
    { api_base: API, api_key: KEY, property_ids: "1, villa" },
    { api_base: API, api_key: KEY, property_ids: "1, 999" },
    { api_base: API, api_key: KEY, property_ids: "1, 41" },
  ]) {
    const no = await app.bizplug.call("POST", "/v1/connect", { body: { fields } });
    assert.equal(no.status, 400, JSON.stringify(fields));
    assert.equal(no.json.error.code, "invalid_request");
  }
  // Naming the homes connects only those.
  const one = await app.connect({ property_ids: "30" });
  assert.deepEqual((await app.bizplug.call("GET", "/v1/units", { token: one })).json.units.map((u: { id: string }) => u.id), ["30"]);
});

test("units: each home as stay/1 offers it, text as plain text, photos in their order, https only", async () => {
  const app = makeApp();
  const token = await app.connect();
  const r = await app.bizplug.call("GET", "/v1/units", { token });
  assert.equal(r.status, 200);
  assert.deepEqual(r.json.units[0], {
    id: "1",
    name: "Villa Azul",
    max_guests: 16,
    bedrooms: 4,
    bathrooms: 4,
    description: "Villa Azul by Casa Azul & the sea .",
    photos: ["https://img.casa-azul.example/1-1/public", "https://img.casa-azul.example/1-2/public"],
    url: "https://casa-azul.example/homes/villa-azul/",
  });
  assert.deepEqual(r.json.units.map((u: { id: string }) => u.id), ["1", "30"], "the inactive home and the one without a guest count are left out");
  // The key travels only to the API, in its query.
  for (const c of app.host.calls.filter((c) => !c.path.includes("/ecbo/"))) assert.equal(c.query.get("apikey"), KEY);
});

test("calendar: a reserved night is closed whatever its rate; prices in cents, with the minimum stay", async () => {
  const app = makeApp();
  const token = await app.connect();
  const r = await app.bizplug.call("GET", "/v1/calendar?unit=1&from=2027-04-19&to=2027-04-24", { token });
  assert.equal(r.status, 200, r.text);
  assert.deepEqual(r.json, {
    unit: "1",
    currency: "USD",
    minor_unit: true,
    days: [
      { date: "2027-04-19", available: true, price: 30000, min_nights: 3 },
      { date: "2027-04-20", available: false, min_nights: 3 },
      { date: "2027-04-21", available: false, min_nights: 3 },
      { date: "2027-04-22", available: false, min_nights: 3 },
      { date: "2027-04-23", available: true, price: 30000, min_nights: 3 },
      { date: "2027-04-24", available: true, price: 36000, min_nights: 3 },
    ],
  });
  assert.equal(app.host.to("/ecbo/1")[0].query.get("apikey"), null, "the public feed is read without the key");
  const unknown = await app.bizplug.call("GET", "/v1/calendar?unit=41&from=2027-04-19&to=2027-04-24", { token });
  assert.deepEqual([unknown.status, unknown.json.error.code], [404, "not_found"]);
});

test("quote: the website's own total, signed, with its parts only when they add up to it", async () => {
  const app = makeApp();
  const token = await app.connect();
  const q = await quoteFor(app, token);
  assert.equal(q.answer.state, "quoteable");
  const jwks = (await app.bizplug.browse("/.well-known/jwks.json")).json as { keys: Jwk[] };
  assert.ok(verifyJws(q.jws, jwks).ok);
  assert.deepEqual(payloadOf(q.jws), q.offer);
  const { offer_id, booking, ...rest } = q.offer;
  // 3 nights at 300 = 900, cleaning 440, taxes 13% of 1,340 = 174.20: 1,514.20.
  assert.deepEqual(rest, {
    kind: "verified_stay_offer",
    protocol_version: "0.1",
    canonical_domain: "direct-api.adapter.example",
    node_id: "direct-api",
    generated_at: "2027-03-01T12:00:00Z",
    valid_until: "2027-03-01T12:10:00Z",
    request: { check_in: "2027-04-12", check_out: "2027-04-15", guests: 6, unit: "1", adults: 4, children: 2 },
    agent_permission: { may_quote_as_official_direct_offer: true },
    property: { property_id: "1", name: "Villa Azul" },
    rules: { pets: false },
    availability: { available: true },
    price: {
      currency: "USD",
      agent_total: 151420,
      minor_unit: true,
      exact: true,
      adjustments: [
        { label: "Cleaning fee", amount: 44000 },
        { label: "State tax", amount: 8040 },
        { label: "County tax", amount: 1340 },
        { label: "Tourist tax", amount: 8040 },
      ],
    },
  });
  assert.deepEqual(booking.checkout, ["partner_link"]);
  assert.ok((booking.direct_booking_url as string).startsWith(`${BASE}/go/`));
  assert.ok(typeof offer_id === "string" && !offer_id.includes(KEY));

  // A week gets the weekly discount, as the website gives it.
  const week = await quoteFor(app, token, { ...STAY, check_in: "2027-05-03", check_out: "2027-05-10" });
  assert.deepEqual(week.offer.price.adjustments[0], { label: "Weekly discount", amount: -21600 });
  const sum = week.offer.price.adjustments.reduce((s: number, a: { amount: number }) => s + a.amount, 0);
  // Six nights at 300 and a Saturday at 360: 2,160.
  assert.equal(216000 + sum, week.offer.price.agent_total, "rent and its parts make the signed total");
});

test("quote: a stay the website will not take is signed unavailable with its reason; anything unclear is unknown", async () => {
  const app = makeApp();
  const token = await app.connect();
  const reason = async (stay: Record<string, unknown>) => {
    const q = await quoteFor(app, token, stay);
    assert.equal(q.answer.state, "unavailable", JSON.stringify(q.answer));
    assert.equal(q.offer.price, undefined);
    return q.offer.availability.reason;
  };
  assert.equal(await reason({ ...STAY, adults: 15, children: 2 }), "too_many_guests");
  assert.equal(await reason({ ...STAY, check_in: "2027-04-21", check_out: "2027-04-25" }), "dates_unavailable");
  assert.equal(await reason({ ...STAY, check_out: "2027-04-13" }), "below_minimum_stay");
  assert.equal(app.host.to("/quote").length, 1, "only the short stay needed the Quote API to say no");

  const answering = (status: number, body: unknown) => makeApp({ host: fakeHost({ now: () => NOW, on: (c) => (c.path.endsWith("/quote") ? Response.json(body, { status }) : undefined) }) });
  const cases: [number, unknown][] = [
    [400, { schema: 1, status: "error", error: "invalid_request", message: "Choose valid travel dates." }],
    [404, { schema: 1, status: "error", error: "property_not_found", message: "..." }],
    [200, { schema: 1, status: "quoted", propertyId: 30, checkIn: STAY.check_in, checkOut: STAY.check_out, currency: "USD", baseRent: 900, discount: null, cleaningFee: 440, taxes: { total: 0 }, total: 1340 }],
    [200, { schema: 1, status: "quoted", propertyId: 1, checkIn: STAY.check_in, checkOut: STAY.check_out, currency: "EUR", baseRent: 900, discount: null, cleaningFee: 440, taxes: { total: 0 }, total: 1340 }],
    [200, { schema: 1, status: "quoted", propertyId: 1, checkIn: STAY.check_in, checkOut: STAY.check_out, currency: "USD", baseRent: 900, discount: null, cleaningFee: 440, taxes: { total: 0 }, total: 1340.005 }],
  ];
  for (const [status, body] of cases) {
    const other = answering(status, body);
    const q = await other.bizplug.call("POST", "/v1/quote", { token: await other.connect(), body: STAY });
    assert.equal(q.json.state, "unknown", JSON.stringify(body));
    assert.equal(q.json.offer, undefined);
  }
  // A quote whose parts do not add up is still signed at its total, without the parts.
  const odd = answering(200, { schema: 1, status: "quoted", propertyId: 1, checkIn: STAY.check_in, checkOut: STAY.check_out, currency: "USD", baseRent: 900, discount: null, cleaningFee: 440, taxes: { state: 10, total: 10 }, total: 1400 });
  const q = await odd.bizplug.call("POST", "/v1/quote", { token: await odd.connect(), body: STAY });
  assert.equal(q.json.state, "quoteable");
  assert.deepEqual(q.json.offer.offer.price, { currency: "USD", agent_total: 140000, minor_unit: true, exact: true });
  // Garbage is never quoted.
  const garbage = makeApp({ host: fakeHost({ now: () => NOW, on: (c) => (c.path.endsWith("/quote") ? new Response("<html>oops</html>") : undefined) }) });
  const g = await garbage.bizplug.call("POST", "/v1/quote", { token: await garbage.connect(), body: STAY });
  assert.deepEqual([g.status, g.json.error.code], [503, "upstream_unavailable"]);
});

test("partner_link: the guest is sent through a link only this adapter can make, to the home's page with the stay filled in", async () => {
  const app = makeApp();
  const token = await app.connect();
  const q = await quoteFor(app, token);
  const link = q.offer.booking.direct_booking_url as string;
  assert.deepEqual((await app.bizplug.call("POST", "/v1/book", { token, body: q.body("partner_link") })).json, { state: "redirect", url: link });
  const go = await app.bizplug.browse(link.slice(BASE.length));
  assert.equal(go.status, 302);
  assert.equal(
    go.headers.get("location"),
    "https://casa-azul.example/homes/villa-azul/?wpbs-start-month=4&wpbs-start-year=2027&wpbs-selection-start=2027-04-12&wpbs-selection-end=2027-04-15&guests=6",
  );
  // Nothing else books: the host takes bookings and payment on its own website.
  const other = await app.bizplug.call("POST", "/v1/book", { token, body: q.body("host_confirms") });
  assert.deepEqual([other.status, other.json.error.code], [400, "invalid_request"]);
  // A quote ends after ten minutes.
  app.time.advance(11 * 60_000);
  assert.equal((await app.bizplug.call("POST", "/v1/book", { token, body: q.body("partner_link") })).status, 400);
  assert.equal((await app.bizplug.call("DELETE", "/v1/connect", { token })).status, 200);
  assert.equal((await app.bizplug.browse(link.slice(BASE.length))).status, 404, "the link ends with the connection");
});

test("a key the system stops accepting is a 401 BizPlug shows the host; a slow or broken API is a 503", async () => {
  const app = makeApp();
  const token = await app.connect();
  app.host.revoke(KEY);
  app.time.advance(11 * 60_000);
  const units = await app.bizplug.call("GET", "/v1/units", { token });
  assert.deepEqual([units.status, units.json.error.code], [401, "unauthorized"]);

  const down = makeApp({ host: fakeHost({ now: () => NOW, on: (c) => (c.path.includes("/rates") ? new Response("down", { status: 502 }) : undefined) }) });
  const cal = await down.bizplug.call("GET", "/v1/calendar?unit=1&from=2027-04-19&to=2027-04-24", { token: await down.connect() });
  assert.deepEqual([cal.status, cal.json.error.code], [503, "upstream_unavailable"]);
});

test("a read that fails once is asked again; at most eight calls reach the API at once", async () => {
  let failures = 1;
  let inFlight = 0;
  let most = 0;
  const flaky = fakeHost({
    now: () => NOW,
    on: async (c) => {
      inFlight++;
      most = Math.max(most, inFlight);
      await new Promise((r) => setTimeout(r, 5));
      inFlight--;
      if (c.path.includes("/rates") && failures-- > 0) return new Response("busy", { status: 503 });
      return undefined;
    },
  });
  const app = makeApp({ host: flaky });
  const token = await app.connect();
  const cal = await app.bizplug.call("GET", "/v1/calendar?unit=1&from=2027-04-19&to=2027-04-24", { token });
  assert.equal(cal.status, 200, cal.text);
  assert.equal(app.host.to("/rates").length, 2, "the failed read was asked once more");
  const many = await Promise.all(Array.from({ length: 20 }, (_, i) => app.bizplug.call("GET", `/v1/calendar?unit=${i % 2 ? "1" : "30"}&from=2027-05-${String(i + 1).padStart(2, "0")}&to=2027-05-${String(i + 1).padStart(2, "0")}`, { token })));
  assert.ok(many.every((r) => r.status === 200));
  assert.ok(most <= 8, `at most eight at once (saw ${most})`);
});

/** One event of a feed, and a calendar around events. Every home, date and address here is made up. */
const event = (lines: string[]) => ["BEGIN:VEVENT", ...lines, "END:VEVENT"].join("\r\n");
const feedOf = (events: string[]) => ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Casa Azul//EN", ...events, "END:VCALENDAR", ""].join("\r\n");
const calendar = (text: string) => new Response(text, { headers: { "content-type": "text/calendar; charset=utf-8" } });
/** A reservation as a feed writes it: whole days, the end not included. */
const stayOf = (i: number, start: string, end: string, ...more: string[]) => event([`UID:${i}@casa-azul.example`, `DTSTART;VALUE=DATE:${start.replaceAll("-", "")}`, `DTEND;VALUE=DATE:${end.replaceAll("-", "")}`, ...more]);

test("the reserved-dates feed: folded lines, date-times and a missing end are read; anything unreadable fails whole", () => {
  const ics = "BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nDTSTART;VALUE=DATE:20270420\r\nDTEND;VALUE=DATE:2027\r\n 0423\r\nEND:VEVENT\r\nBEGIN:VEVENT\r\nDTSTART:20270501T150000Z\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n";
  assert.deepEqual(reservedStays(ics), [
    { start: "2027-04-20", end: "2027-04-23" },
    { start: "2027-05-01", end: "2027-05-02" },
  ]);
  const good = stayOf(1, "2027-04-20", "2027-04-23");
  const unreadable = [
    event(["DTSTART;VALUE=DATE:soon"]),
    event(["SUMMARY:Reserved"]),
    event(["DTSTART;VALUE=DATE:20270420", "DTEND;VALUE=DATE:20270419"]),
    event(["DTSTART;VALUE=DATE:20270230"]),
    event(["DTSTART;VALUE=DATE:20270420", "DTSTART;VALUE=DATE:soon"]),
    event(["DTSTART;VALUE=DATE:20270420", "DURATION:PT4H"]),
    event(["DTSTART;VALUE=DATE:20270420", "DURATION:-P3D"]),
    event(["DTSTART;VALUE=DATE:20270420", "DURATION:P999999999D"]),
    event(["DTSTART;VALUE=DATE:20270420", "RRULE:FREQ=WEEKLY"]),
    event(["DTSTART;VALUE=DATE:20270420", "RDATE;VALUE=DATE:20270427"]),
    event(["DTSTART;VALUE=DATE:20270420", "BEGIN:VALARM", "ACTION:DISPLAY"]),
    // A start or an end that is not read as one would leave the stay one day, and its other nights offered.
    event(["DTSTART;VALUE=DATE:20270420", "\u200bDTEND;VALUE=DATE:20270423"]),
    event(["DTSTART;VALUE=DATE:20270420", "\u0000DTEND;VALUE=DATE:20270423"]),
    event(["DTSTART;VALUE=DATE:20270420", "DTENDX;VALUE=DATE:20270423"]),
    event(["DTSTART;VALUE=DATE:20270420", "DESCRIPTION:See you then", " DTEND;VALUE=DATE:20270423"]),
    // A second start, end or duration can only hide the first; a duration and an end never go together.
    event(["DTSTART;VALUE=DATE:20270420", "DTEND;VALUE=DATE:20270423", "DTSTART;VALUE=DATE:20270501", "DTEND;VALUE=DATE:20270505"]),
    event(["DTSTART;VALUE=DATE:20270420", "DTEND;VALUE=DATE:20270423", "DTEND;VALUE=DATE:20270430"]),
    event(["DTSTART;VALUE=DATE:20270420", "DURATION:P3D", "DURATION:P1D"]),
    event(["DTSTART;VALUE=DATE:20270420", "DURATION:P3D", "DTEND;VALUE=DATE:20270423"]),
    // Anything inside an event but its alarm may hide its end; an alarm closes as what it opened as.
    event(["DTSTART;VALUE=DATE:20270420", "BEGIN:X-FOO", "DTEND;VALUE=DATE:20270423", "END:X-FOO"]),
    event(["DTSTART;VALUE=DATE:20270420", "DTEND;VALUE=DATE:20270423", "BEGIN:VALARM", "END:VTODO"]),
    // A line that opens or closes a component and carries more on it lost its break.
    "BEGIN:VEVENT UID:2@casa-azul.example DTSTART;VALUE=DATE:20270420 DTEND;VALUE=DATE:20270423 END:VEVENT",
    "END:VEVENT BEGIN:VEVENT",
    // An event whose first line was lost leaves its dates at the calendar's own level, and its end with nothing open.
    "UID:2@casa-azul.example DTSTART;VALUE=DATE:20270420 DTEND;VALUE=DATE:20270423",
    "DTSTART;VALUE=DATE:20270420\r\nDTEND;VALUE=DATE:20270423\r\nEND:VEVENT",
    "END:VEVENT",
    // An end inside the event's alarm would be lost.
    event(["DTSTART;VALUE=DATE:20270420", "BEGIN:VALARM", "TRIGGER:-PT1H", "DTEND;VALUE=DATE:20270423", "END:VALARM"]),
    // A line inside a calendar that is not a property.
    "not a property at all",
  ];
  for (const bad of unreadable) assert.throws(() => reservedStays(feedOf([good, bad])), JSON.stringify(bad));
  // A feed that stops early may have lost an event's end, or the reservations after the cut.
  assert.throws(() => reservedStays(`${feedOf([good]).replace("END:VCALENDAR", "")}BEGIN:VEVENT\r\nDTSTART;VALUE=DATE:20270420\r\n`));
  assert.throws(() => reservedStays(feedOf([good]).replace("END:VCALENDAR", "")), "cut between two events");
  assert.throws(() => reservedStays("BEGIN:VCALENDAR\r\n"), "cut after its first line");
  assert.throws(() => reservedStays(feedOf([good]) + feedOf([stayOf(2, "2027-04-24", "2027-04-26")]).replace("END:VCALENDAR", "")), "a second calendar in the same text, cut short");
  // An error page that mentions a calendar is not one.
  for (const page of ["<html>Not found</html>", "<html><pre>BEGIN:VCALENDAR\nEND:VCALENDAR</pre></html>", "BEGIN:VCALENDAR"])
    assert.throws(() => reservedStays(page), page);
  // A feed with no event reserves nothing.
  assert.deepEqual(reservedStays(feedOf([])), []);
  assert.deepEqual(reservedStays(feedOf(["BEGIN:VTIMEZONE", "TZID:America/New_York", "BEGIN:DAYLIGHT", "DTSTART:19700308T020000", "RRULE:FREQ=YEARLY", "END:DAYLIGHT", "END:VTIMEZONE"])), []);
});

test("the reserved-dates feed: a cancelled reservation is not a stay; offsets, durations and lowercase names are read", () => {
  assert.deepEqual(
    reservedStays(
      feedOf([
        stayOf(1, "2027-04-20", "2027-04-23", "STATUS:CONFIRMED"),
        // Cancelled: its nights are free again, although another reservation starts in them.
        stayOf(2, "2027-04-22", "2027-04-25", "STATUS:CANCELLED"),
        stayOf(3, "2027-04-24", "2027-04-26"),
        // A date-time with an offset is read as the date it writes; a zone name is not converted either.
        event(["UID:4@casa-azul.example", "DTSTART:20270610T150000-0400", "DTEND:20270613T100000-0400"]),
        event(["UID:5@casa-azul.example", "dtstart;tzid=America/New_York:20270805T160000", "BEGIN:VALARM", "ACTION:DISPLAY", "TRIGGER:-PT1H", "DTSTART:20270101T000000Z", "END:VALARM", "dtend;tzid=America/New_York:20270807T100000"]),
        // A duration in whole days and weeks; the same reservation twice.
        stayOf(6, "2027-07-01", "2027-07-10"),
        event(["UID:7@casa-azul.example", "DTSTART;VALUE=DATE:20270701", "DURATION:P1W2D"]),
        event(["UID:7@casa-azul.example", "DTSTART;VALUE=DATE:20270901", "DURATION:P2W"]),
        // An end written as 24:00 is the end of that day, so the day itself is taken.
        event(["UID:8@casa-azul.example", "DTSTART;VALUE=DATE:20270910", "DTEND:20270911T240000Z"]),
        // A zone name in quotes with a colon in it; a value whose line was folded with more than one space.
        event(["UID:9@casa-azul.example", 'DTSTART;TZID="Etc:New_York":20271005T150000', "DTEND;VALUE=DATE:2027\r\n 1008"]),
        // A duration with a leading plus, and one whose time part is zero.
        event(["UID:10@casa-azul.example", "DTSTART;VALUE=DATE:20271101", "DURATION:+P3D"]),
        event(["UID:11@casa-azul.example", "DTSTART;VALUE=DATE:20271110", "DURATION:P1W2DT0H0M0S"]),
        // An all-day event that ends the day it starts takes that night; the same moment twice takes none.
        stayOf(12, "2027-12-01", "2027-12-01"),
        event(["UID:13@casa-azul.example", "DTSTART:20271210T100000Z", "DTEND:20271210T100000Z"]),
      ]),
    ),
    [
      { start: "2027-04-20", end: "2027-04-23" },
      { start: "2027-04-24", end: "2027-04-26" },
      { start: "2027-06-10", end: "2027-06-13" },
      { start: "2027-08-05", end: "2027-08-07" },
      { start: "2027-07-01", end: "2027-07-10" },
      { start: "2027-07-01", end: "2027-07-10" },
      { start: "2027-09-01", end: "2027-09-15" },
      { start: "2027-09-10", end: "2027-09-12" },
      { start: "2027-10-05", end: "2027-10-08" },
      { start: "2027-11-01", end: "2027-11-04" },
      { start: "2027-11-10", end: "2027-11-19" },
      { start: "2027-12-01", end: "2027-12-02" },
      { start: "2027-12-10", end: "2027-12-10" },
    ],
  );
});

test("calendar and quote: nights a cancelled reservation took are open again; a feed that cannot be read fails whole", async () => {
  // Villa Azul's feed: a reservation over 20 to 23 April was cancelled; another, over 22 to 24 April, stands.
  const app = makeApp({ host: fakeHost({ now: () => NOW, on: (c) => (c.path === "/api/ecbo/1" ? calendar(feedOf([stayOf(1, "2027-04-20", "2027-04-23", "STATUS:CANCELLED"), stayOf(2, "2027-04-22", "2027-04-24")])) : undefined) }) });
  // The website's own quote call knows the first reservation is cancelled too.
  app.host.reserved.set(1, [{ start: "2027-04-22", end: "2027-04-24" }]);
  const token = await app.connect();
  const cal = await app.bizplug.call("GET", "/v1/calendar?unit=1&from=2027-04-19&to=2027-04-24", { token });
  assert.equal(cal.status, 200, cal.text);
  assert.deepEqual(
    cal.json.days.map((d: { date: string; available: boolean }) => `${d.date} ${d.available ? "open" : "taken"}`),
    ["2027-04-19 open", "2027-04-20 open", "2027-04-21 open", "2027-04-22 taken", "2027-04-23 taken", "2027-04-24 open"],
  );
  assert.equal((await quoteFor(app, token, { ...STAY, check_in: "2027-04-19", check_out: "2027-04-22" })).answer.state, "quoteable", "the cancelled nights can be booked");
  assert.deepEqual((await quoteFor(app, token, { ...STAY, check_in: "2027-04-21", check_out: "2027-04-24" })).offer.availability, { available: false, reason: "dates_unavailable" });

  for (const text of [feedOf([stayOf(1, "2027-04-20", "2027-04-23", "RRULE:FREQ=WEEKLY")]), feedOf([stayOf(1, "2027-04-20", "2027-04-23")]).replace("END:VCALENDAR", ""), "<html>Not found</html>", "<html><pre>BEGIN:VCALENDAR\r\nEND:VCALENDAR</pre></html>", event(["DTSTART;VALUE=DATE:20270420", "\u200bDTEND;VALUE=DATE:20270423"])]) {
    const brokenFeed = makeApp({ host: fakeHost({ now: () => NOW, on: (c) => (c.path === "/api/ecbo/1" ? calendar(text) : undefined) }) });
    const t = await brokenFeed.connect();
    const c = await brokenFeed.bizplug.call("GET", "/v1/calendar?unit=1&from=2027-04-19&to=2027-04-24", { token: t });
    assert.deepEqual([c.status, c.json.error.code], [503, "upstream_unavailable"], "a calendar is never answered from a feed only partly understood");
    const q = await brokenFeed.bizplug.call("POST", "/v1/quote", { token: t, body: { ...STAY, check_in: "2027-04-20", check_out: "2027-04-22" } });
    assert.deepEqual([q.status, q.json.error.code], [503, "upstream_unavailable"], "and no stay is priced on it");
  }
});

test("an answer is read no further than two megabytes: a larger one is refused with the reason, and one just under is read", async () => {
  // A good calendar with one long padding property, as long as asked for.
  const padded = (n: number) => `BEGIN:VCALENDAR\r\n${stayOf(1, "2027-04-20", "2027-04-23")}\r\nX-PAD:${"a".repeat(n)}\r\nEND:VCALENDAR\r\n`;
  const feedOf_ = (n: number) => makeApp({ host: fakeHost({ now: () => NOW, on: (c) => (c.path === "/api/ecbo/1" ? calendar(padded(n)) : undefined) }) });
  const under = await feedOf_(1_900_000);
  const cal = await under.bizplug.call("GET", "/v1/calendar?unit=1&from=2027-04-19&to=2027-04-24", { token: await under.connect() });
  assert.deepEqual(cal.json.days.map((d: { available: boolean }) => d.available), [true, false, false, false, true, true]);
  const over = await feedOf_(2_100_000);
  const c = await over.bizplug.call("GET", "/v1/calendar?unit=1&from=2027-04-19&to=2027-04-24", { token: await over.connect() });
  assert.deepEqual([c.status, c.json.error.code], [503, "upstream_unavailable"]);
  assert.match(c.json.error.message, /too large/);
  // The adapter's memory is every adapter's in the service it runs in, so a list of homes too large is refused at connect, with the reason.
  const bigList = makeApp({ host: fakeHost({ now: () => NOW, on: (c) => (c.path === "/api/listings" ? Response.json([{ padding: "a".repeat(2_100_000) }]) : undefined) }) });
  const no = await bigList.bizplug.call("POST", "/v1/connect", { body: { fields: { api_base: API, api_key: KEY } } });
  assert.equal(no.status, 400);
  assert.match(no.json.error.message, /too large/);
});

test("the booking page: the home's page with the WP Booking System date parameters and the guests", () => {
  assert.equal(
    bookingPage("https://casa-azul.example/homes/villa-azul/", { check_in: "2027-02-07", check_out: "2027-02-10", adults: 4, children: 2 }),
    "https://casa-azul.example/homes/villa-azul/?wpbs-start-month=2&wpbs-start-year=2027&wpbs-selection-start=2027-02-07&wpbs-selection-end=2027-02-10&guests=6",
  );
  assert.equal(bookingPage("http://casa-azul.example/homes/villa-azul/", { check_in: "2027-02-07", check_out: "2027-02-10", adults: 1, children: 0 }), null);
});

// ---- a slow or failing booking system: the adapter works from what the system last said ----

/** The adapter's waits, short enough to test: a caller gives up after 80 ms; a copy is fresh for two minutes and good for an hour. */
const QUICK: Partial<Pacing> = { waitMs: 80, freshWaitMs: 80, connectMs: 2_000, patientMs: 5_000, budgetMs: 5_000, listingMs: 10 * 60_000, freshMs: 2 * 60_000, goodMs: 60 * 60_000, restMs: 30_000 };
const sleep = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms));
/** The stand-in, able to answer late (`mood.delay` milliseconds) or not at all (`mood.down`). */
function moodyHost(now: () => number) {
  const base = fakeHost({ now });
  const mood = { delay: 0, down: false };
  const fetch: FetchLike = async (url, init) => {
    if (mood.down) return new Response("down", { status: 500 });
    if (mood.delay) await sleep(mood.delay);
    return base.fetch(url, init);
  };
  return { ...base, fetch, mood };
}
const CAL = "/v1/calendar?unit=1&from=2027-04-19&to=2027-04-24";
async function nightsOf(app: App, token: string) {
  const r = await app.bizplug.call("GET", CAL, { token });
  return { status: r.status, text: r.text, nights: (r.json.days ?? []).map((d: { available: boolean }) => (d.available ? "open" : "taken")).join(" ") };
}

test("a slow system: a question the adapter has no copy for waits a little and fails; the next is answered from the copy", async () => {
  const host = moodyHost(() => NOW);
  host.mood.delay = 150;
  const app = makeApp({ host, pacing: QUICK });
  const token = await app.connect();
  const first = await nightsOf(app, token);
  assert.deepEqual([first.status, /did not answer in time/.test(first.text)], [503, true], "the rates and the dates were not read yet");
  await app.quiet();
  const asked = app.host.calls.length;
  const second = await nightsOf(app, token);
  assert.equal(second.status, 200, second.text);
  assert.equal(second.nights, "open taken taken taken open open");
  assert.equal((await nightsOf(app, token)).status, 200, "the same month again");
  assert.equal(app.host.calls.length, asked, "answered from the copies, without asking the system");
  // Another home: its rates and dates were never read, so the first question waits and fails, and the next is answered.
  const other = "/v1/calendar?unit=30&from=2027-04-19&to=2027-04-24";
  assert.equal((await app.bizplug.call("GET", other, { token })).status, 503);
  await app.quiet();
  assert.equal((await app.bizplug.call("GET", other, { token })).status, 200);
});

test("an older copy is read again: a system that answers as usual gives the fresh answer, a slow one the copy meanwhile", async () => {
  const host = moodyHost(() => NOW);
  const app = makeApp({ host, pacing: QUICK });
  const token = await app.connect();
  assert.equal((await nightsOf(app, token)).nights, "open taken taken taken open open");
  // Three minutes later a reservation was cancelled. The system answers at once, so the question waits for that.
  app.time.advance(3 * 60_000);
  host.reserved.set(1, []);
  assert.equal((await nightsOf(app, token)).nights, "open open open open open open", "the fresh answer");
  // A new reservation, and now the system is slow: the copy is served at once, and the read goes on behind the question.
  app.time.advance(3 * 60_000);
  host.mood.delay = 150;
  host.reserved.set(1, [{ start: "2027-04-19", end: "2027-04-21" }]);
  assert.equal((await nightsOf(app, token)).nights, "open open open open open open", "the copy, three minutes old, rather than no answer");
  await app.quiet();
  assert.equal((await nightsOf(app, token)).nights, "taken taken open open open open", "what the system says now");
  // A quote is never kept: the website's total is asked for each time.
  host.mood.delay = 0;
  const stay = { ...STAY, check_in: "2027-04-22", check_out: "2027-04-26" };
  assert.equal((await quoteFor(app, token, stay)).answer.state, "quoteable");
  assert.equal((await quoteFor(app, token, stay)).answer.state, "quoteable");
  assert.equal(app.host.to("/quote").length, 2, "asked again for the same stay");
});

test("a system that stops answering: its last good answer serves for an hour, then the adapter fails, and the Test button says so", async () => {
  const host = moodyHost(() => NOW);
  const app = makeApp({ host, pacing: { ...QUICK, goodMs: 30 * 60_000 } });
  const token = await app.connect();
  assert.equal((await nightsOf(app, token)).status, 200);
  host.mood.down = true;
  app.time.advance(3 * 60_000);
  const kept = await nightsOf(app, token);
  assert.equal(kept.status, 200, kept.text);
  assert.equal(kept.nights, "open taken taken taken open open", "the last good answer, while the system is down");
  await app.quiet();
  const asked = app.host.calls.length;
  assert.equal((await nightsOf(app, token)).status, 200);
  assert.equal(app.host.calls.length, asked, "a system that just failed is left alone for a while");
  // The Test button asks again and reports what it found. Asked again at once, it says how long the system has been silent.
  app.time.advance(2 * 60_000);
  const test = await app.bizplug.call("GET", "/v1/status", { token });
  assert.deepEqual([test.status, test.json.error.code], [503, "upstream_unavailable"]);
  const again = await app.bizplug.call("GET", "/v1/status", { token });
  assert.equal(again.status, 200);
  assert.match(again.json.label, /2 homes.*; not answering for 2 minutes, showing what it said then/);
  // Half an hour after the system stopped, nothing older is served: the plugin falls back to what the host published.
  app.time.advance(30 * 60_000);
  const gone = await app.bizplug.call("GET", CAL, { token });
  assert.deepEqual([gone.status, gone.json.error.code], [503, "upstream_unavailable"]);
  // Back again: the first question waits for the read, and everything is as it was.
  host.mood.down = false;
  const back = await nightsOf(app, token);
  assert.equal(back.status, 200, back.text);
  assert.equal(back.nights, "open taken taken taken open open");
});

test("a refused key is never papered over with an older answer", async () => {
  const host = moodyHost(() => NOW);
  const app = makeApp({ host, pacing: QUICK });
  const token = await app.connect();
  assert.equal((await nightsOf(app, token)).status, 200);
  app.host.revoke(KEY);
  app.time.advance(3 * 60_000);
  const cal = await app.bizplug.call("GET", CAL, { token });
  assert.deepEqual([cal.status, cal.json.error.code], [401, "unauthorized"], "the rates need the key, and its refusal is shown");
  await app.quiet();
  // The dates need no key, but every copy of a system whose key was refused is gone: the next call says it again.
  const units = await app.bizplug.call("GET", "/v1/units", { token });
  assert.deepEqual([units.status, units.json.error.code], [401, "unauthorized"]);
});

// ---- what a review of the copies found ----

/** A promise and the function that ends it: a call held until the test lets it go. */
function held() {
  let release = () => {};
  const until = new Promise<void>((ok) => (release = ok));
  return { until, release };
}
const monthOf = (m: number) => `/v1/calendar?unit=1&from=2027-${String(m).padStart(2, "0")}-01&to=2027-${String(m).padStart(2, "0")}-28`;

test("a system that hangs keeps no other business waiting: each has its own eight places", async () => {
  const hang = held();
  const stuck = makeApp({ pacing: QUICK, host: fakeHost({ now: () => NOW, on: async (c) => (/rates|ecbo/.test(c.path) ? (await hang.until, undefined) : undefined) }) });
  const base = fakeHost({ now: () => NOW });
  const OTHER = "https://api.garden.example/api";
  const well = makeApp({ pacing: QUICK, host: { ...base, fetch: (url, init) => base.fetch(url.replace(OTHER, API), init) } });
  const stuckToken = await stuck.connect();
  const token = await well.connect({ api_base: OTHER });
  const asked = await Promise.all(Array.from({ length: 10 }, (_, i) => stuck.bizplug.call("GET", monthOf(i + 1), { token: stuckToken })));
  assert.ok(asked.every((r) => r.status === 503));
  assert.equal((await nightsOf(well, token)).status, 200);
  assert.equal((await quoteFor(well, token)).answer.state, "quoteable");
  hang.release();
  await stuck.quiet();
});

test("a quote goes before the reads that wait for a place", async () => {
  const host = moodyHost(() => NOW);
  const app = makeApp({ host, pacing: QUICK });
  const token = await app.connect();
  assert.equal((await nightsOf(app, token)).status, 200);
  host.mood.delay = 40;
  const months = Array.from({ length: 10 }, (_, i) => [monthOf(i + 1), monthOf(i + 1).replace("unit=1", "unit=30")]).flat();
  const asked = months.map((m) => app.bizplug.call("GET", m, { token }));
  await sleep(10);
  assert.equal((await quoteFor(app, token)).answer.state, "quoteable");
  await Promise.all(asked);
  await app.quiet();
  const order = host.calls.map((c) => c.path.replace("/api", ""));
  assert.ok(order.length - order.indexOf("/quote") > 5, `the quote was asked for before the last reads (${order.join(" ")})`);
});

test("a quote stays inside its budget, and older homes and dates do not take the time its total needs", async () => {
  let slow = false;
  let never = false;
  const hang = held();
  const host = fakeHost({
    now: () => NOW,
    on: async (c) => {
      if (slow && !c.path.endsWith("/quote")) await sleep(350);
      if (slow && c.path.endsWith("/quote")) await sleep(60);
      if (never && c.path.endsWith("/quote")) await hang.until;
      return undefined;
    },
  });
  const app = makeApp({ host, pacing: { ...QUICK, waitMs: 300, freshWaitMs: 300, quoteFreshWaitMs: 40, budgetMs: 400 } });
  const token = await app.connect();
  assert.equal((await nightsOf(app, token)).status, 200);
  app.time.advance(11 * 60_000);
  slow = true;
  assert.equal((await quoteFor(app, token)).answer.state, "quoteable", "every call was answered, so there is a quote");
  await app.quiet();
  // A total that does not come ends with the adapter's own words, in time, and not with the kit's cut-off.
  slow = false;
  never = true;
  const t0 = Date.now();
  const q = await app.bizplug.call("POST", "/v1/quote", { token, body: STAY });
  const took = Date.now() - t0;
  assert.deepEqual([q.status, q.json.error.message], [503, "The booking system did not answer in time."]);
  assert.ok(took < 800, `answered in ${took} ms`);
  hang.release();
});

test("a refused key takes only what was read with it: another connection to the same system keeps its copies", async () => {
  const app = makeApp({ pacing: QUICK, host: fakeHost({ now: () => NOW, keys: [KEY, "host-key-other"] }) });
  const token = await app.connect();
  const other = await app.connect({ api_key: "host-key-other" });
  assert.equal((await nightsOf(app, token)).status, 200);
  const asked = () => app.host.calls.filter((c) => c.query.get("apikey") === KEY || c.path.includes("/ecbo/")).length;
  const before = asked();
  // A key mistyped in the portal.
  assert.equal((await app.bizplug.call("POST", "/v1/connect", { body: { fields: { api_base: API, api_key: "mistyped" } } })).status, 400);
  assert.equal((await nightsOf(app, token)).status, 200);
  assert.equal(asked(), before, "served from its copies");
  // The other connection's key is withdrawn. It is refused, also for a month the first connection has a copy of.
  app.host.revoke("host-key-other");
  assert.equal((await app.bizplug.call("GET", CAL, { token: other })).status, 401);
  await app.quiet();
  const now = asked();
  assert.equal((await nightsOf(app, token)).status, 200);
  assert.equal(asked(), now, "still served from its copies");
});

test("the Test button counts from the first failure, whatever the reserved dates do, and tells when only they fail", async () => {
  let down = /^$/;
  const host = fakeHost({ now: () => NOW, on: (c) => (down.test(c.path) ? new Response("down", { status: 500 }) : undefined) });
  const app = makeApp({ host, pacing: QUICK });
  const token = await app.connect();
  const label = async () => {
    await app.bizplug.call("GET", "/v1/status", { token });
    const r = await app.bizplug.call("GET", "/v1/status", { token });
    assert.equal(r.status, 200, r.text);
    return r.json.label as string;
  };
  await nightsOf(app, token);
  down = /listings|rates|quote/;
  app.time.advance(3 * 60_000);
  await nightsOf(app, token);
  app.time.advance(3 * 60_000);
  await nightsOf(app, token);
  assert.match(await label(), /left out; not answering for 3 minutes/, "the dates answered meanwhile");
  down = /ecbo/;
  app.time.advance(3 * 60_000);
  await nightsOf(app, token);
  app.time.advance(3 * 60_000);
  await nightsOf(app, token);
  assert.match(await label(), /left out; reserved dates not answering for 3 minutes, showing what it said then$/);
  down = /^$/;
  app.time.advance(3 * 60_000);
  await nightsOf(app, token);
  assert.equal(await label(), "Own booking system: 2 homes, 2 left out");
});

test("a read nobody waits for any more, failing late, does not say that a system that answered since is silent", async () => {
  const hang = held();
  let homes: "ok" | "held" | "down" = "ok";
  const host = fakeHost({
    now: () => NOW,
    on: async (c) => {
      if (!c.path.endsWith("/listings") || homes === "ok") return undefined;
      if (homes === "held") await hang.until;
      return new Response("down", { status: 500 });
    },
  });
  const app = makeApp({ host, pacing: { ...QUICK, connectMs: 50 } });
  const token = await app.connect();
  homes = "held";
  assert.equal((await app.bizplug.call("POST", "/v1/connect", { body: { fields: { api_base: API, api_key: KEY } } })).status, 400);
  assert.equal((await nightsOf(app, token)).status, 200, "the system answers");
  homes = "down";
  hang.release();
  await app.quiet();
  assert.equal((await app.bizplug.call("GET", "/v1/status", { token })).json.label, "Own booking system: 2 homes, 2 left out");
});

test("an answer being read is not dropped to make room: the next question shares the read", async () => {
  const hang = held();
  const first = monthOf(1);
  const host = fakeHost({ now: () => NOW, on: async (c) => (c.query.get("mindate") === "2027-01-01" ? (await hang.until, undefined) : undefined) });
  const app = makeApp({ host, pacing: { ...QUICK, waitMs: 5_000 } });
  const token = await app.connect();
  const waiting = app.bizplug.call("GET", first, { token });
  await sleep(5);
  const day = (n: number) => new Date(Date.UTC(2027, 0, 2 + n)).toISOString().slice(0, 10);
  const others = await Promise.all(Array.from({ length: 2_000 }, (_, n) => app.bizplug.call("GET", `/v1/calendar?unit=1&from=${day(n)}&to=${day(n)}`, { token })));
  assert.ok(others.every((r) => r.status === 200));
  const again = app.bizplug.call("GET", first, { token });
  await sleep(5);
  hang.release();
  assert.deepEqual([(await waiting).status, (await again).status], [200, 200]);
  assert.equal(host.calls.filter((c) => c.query.get("mindate") === "2027-01-01").length, 1);
});
