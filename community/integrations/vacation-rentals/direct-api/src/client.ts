/**
 * The client for a host's own booking system: one that offers these four calls on an https address the host gives
 * when connecting (`api_base`), with the host's API key in the query (`apikey`).
 *
 *   GET {api_base}/listings?apikey=            [ { sourceId, name, alias, sleeps, bedrooms, bathrooms, isActive,
 *                                                  directBookingUrl, Summary, Photos: [ { Photo, URL } ], Rules,
 *                                                  MinNightsStay, ... } ]   every home
 *   GET {api_base}/rates?apikey=&propertyid=&mindate=&maxdate=
 *                                              [ { PropertyId, Date, Price, MinNights } ]   both dates included;
 *                                                  Price is the base nightly rate in the major unit. Every day may
 *                                                  have a row, booked or not: availability is not read from it.
 *   GET {api_base}/quote?apikey=&propertyid=&check_in=&check_out=
 *                                              { schema: 1, status: "quoted", propertyId, checkIn, checkOut, nights,
 *                                                  currency, baseRent, discount: { type, amount } | null,
 *                                                  rentAfterDiscount, cleaningFee, taxes: { <name>: amount, total },
 *                                                  total, roundingAdjustment }
 *                                              errors: { schema: 1, status: "error", error, message } with
 *                                                  400 invalid_request (dates it will not take: a booked or past
 *                                                  night), 401 invalid_api_key, 404 property_not_found,
 *                                                  409 stay_unavailable (the stay breaks a booking rule, such as the
 *                                                  minimum stay)
 *   GET {api_base}/ecbo/{propertyId}           iCalendar of the reserved stays (no key): DTSTART;VALUE=DATE and
 *                                                  DTEND;VALUE=DATE, the end not included. An event marked
 *                                                  STATUS:CANCELLED was cancelled, so its nights are free
 *
 * The quote is the price the host's own website charges, so it is signed as it is and never added up here.
 */
import { AdapterError, dayNumber, isoDay, type FetchLike } from "../../../kit/src/index.ts";

/** BizPlug waits 8 seconds for a read call; the kit answers 503 a little before that. The home list can be large. */
const LIST_TIMEOUT_MS = 6_000;
const READ_TIMEOUT_MS = 4_000;
/** A failed read is tried again only when it failed within this long: the second try must fit in BizPlug's 8 s. */
const RETRY_WITHIN_MS = 2_500;
/**
 * At most this many calls to one booking system at once, from this process. BizPlug asks for up to 20 calendars at
 * the same moment, two calls each; a host's own server may not take a burst of 40.
 */
const MAX_IN_FLIGHT = 8;
/**
 * The most this adapter reads of one answer (a home's feed is a few kilobytes; fifty homes with their photos, a few
 * hundred). The service this runs in serves every adapter from one process, so a system that answers with an endless
 * or a huge page is cut off here rather than using up memory they all share.
 */
const MAX_ANSWER_BYTES = 2_000_000;
const RECONNECT = "The booking system refused the saved API key; connect again with a valid key.";

/** An answer's body as text, read no further than MAX_ANSWER_BYTES. */
async function textOf(res: Response): Promise<string> {
  if (!res.body) return "";
  const reader = res.body.getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_ANSWER_BYTES) {
      await reader.cancel().catch(() => undefined);
      throw new AdapterError("upstream_unavailable", "The booking system's answer was too large.");
    }
    parts.push(value);
  }
  // The bytes are joined before they are decoded, so that a character is not cut in two between two parts.
  return Buffer.concat(parts).toString("utf8");
}

/** The calls running to each booking system, and those waiting for one to end. A system with neither is not kept. */
const lanes = new Map<string, { running: number; waiting: (() => void)[] }>();
/**
 * Runs `task` when fewer than MAX_IN_FLIGHT calls to `system` are running; the others wait their turn in order, and
 * one that is `urgent` goes before them. Each system has its own places: this process serves every business, and one
 * whose system hangs must not keep the others waiting.
 */
export async function gate<T>(system: string, task: () => Promise<T>, urgent = false): Promise<T> {
  const lane = lanes.get(system) ?? { running: 0, waiting: [] };
  lanes.set(system, lane);
  // A call that ends hands its place to the next one waiting, so the count does not change then.
  if (lane.running >= MAX_IN_FLIGHT) await new Promise<void>((go) => (urgent ? lane.waiting.unshift(go) : lane.waiting.push(go)));
  else lane.running++;
  try {
    return await task();
  } finally {
    const next = lane.waiting.shift();
    if (next) next();
    else if (--lane.running === 0) lanes.delete(system);
  }
}

/** One home as the listings call writes it (only what the adapter uses). */
export type Home = {
  id: number;
  name: string;
  active: boolean;
  sleeps: number | null;
  bedrooms?: number;
  bathrooms?: number;
  summary: string;
  page: string | null;
  photos: string[];
  minNights?: number;
  pets?: boolean;
};
/** One day of a home's rates: the base nightly price (in the major unit) and the minimum stay. */
export type RateDay = { price: unknown; minNights: unknown };
/** A complete stay quote, as the quote call answers it. */
export type Quote = {
  propertyId: unknown;
  checkIn: unknown;
  checkOut: unknown;
  currency: unknown;
  baseRent: unknown;
  discount: { type: unknown; amount: unknown } | null;
  cleaningFee: unknown;
  taxes: Record<string, unknown>;
  total: unknown;
  roundingAdjustment: unknown;
};
/** The quote call said no: why, in its own words. */
export type QuoteRefusal = { refused: "invalid_dates" | "breaks_rules" | "no_property" };

const record = (v: unknown): v is Record<string, unknown> => Boolean(v) && typeof v === "object" && !Array.isArray(v);
/** An answer that is not in the form this file describes is never guessed at: the call fails, and BizPlug falls back. */
const broken = (what: string) => new AdapterError("upstream_unavailable", `The booking system's ${what} was not in the expected form.`);
const idOf = (v: unknown): number | null => {
  const n = typeof v === "string" && /^\d{1,9}$/.test(v) ? Number(v) : v;
  return Number.isSafeInteger(n) && (n as number) > 0 ? (n as number) : null;
};
const whole = (v: unknown): number | undefined => {
  const n = typeof v === "string" && /^\d{1,4}$/.test(v) ? Number(v) : v;
  return Number.isInteger(n) && (n as number) >= 0 ? (n as number) : undefined;
};
/** The common HTML entities of a text field, as characters (the kit's `plain` removes tags, not entities). */
const entities = (s: string) =>
  s.replace(/&(amp|lt|gt|quot|#39|apos|nbsp);/g, (_, e: string) => ({ amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", apos: "'", nbsp: " " })[e] ?? "");
const https = (v: unknown) => (typeof v === "string" && /^https:\/\/[^\s]+$/.test(v) ? v : null);

/** One home of the listings call, or null when it has no id or name. */
export function homeOf(v: unknown): Home | null {
  if (!record(v)) return null;
  const id = idOf(v.sourceId);
  const name = typeof v.alias === "string" && v.alias.trim() ? v.alias : v.name;
  if (id === null || typeof name !== "string" || !name.trim()) return null;
  const sleeps = whole(v.sleeps);
  const photos = Array.isArray(v.Photos)
    ? v.Photos.filter(record)
        .sort((a, b) => (Number(a.Photo) || 0) - (Number(b.Photo) || 0))
        .map((p) => https(p.URL))
        .filter((u): u is string => u !== null)
    : [];
  const rules = record(v.Rules) ? v.Rules : {};
  return {
    id,
    name: name.trim(),
    active: v.isActive !== false,
    sleeps: sleeps && sleeps > 0 ? sleeps : null,
    ...(whole(v.bedrooms) !== undefined ? { bedrooms: whole(v.bedrooms) } : {}),
    ...(whole(v.bathrooms) !== undefined ? { bathrooms: whole(v.bathrooms) } : {}),
    summary: typeof v.Summary === "string" ? entities(v.Summary) : "",
    page: https(v.directBookingUrl),
    photos,
    ...(whole(v.MinNightsStay) ? { minNights: whole(v.MinNightsStay) } : {}),
    ...(rules.Pets === "Y" ? { pets: true } : rules.Pets === "N" ? { pets: false } : {}),
  };
}

/** The host's API address, and how to reach it. */
export type ClientDeps = { api: string; fetch: FetchLike };

export class DirectClient {
  private readonly deps: ClientDeps;
  private readonly apiKey: string;
  constructor(deps: ClientDeps, apiKey: string) {
    this.deps = deps;
    this.apiKey = apiKey;
  }

  /**
   * One GET. It ends in one of three ways:
   *   - the answer, its status and its text;
   *   - the key was refused: `unauthorized` (401);
   *   - it is not known what the system would say: no answer in time, a 5xx.
   * Other 4xx answers are returned to the caller, which reads them (the Quote API says no with a 4xx).
   */
  private async get(path: string, query: [string, string][], keyed: boolean, timeoutMs = READ_TIMEOUT_MS, urgent = false): Promise<{ status: number; text: string }> {
    const started = Date.now();
    try {
      return await gate(this.deps.api, () => this.once(path, query, keyed, timeoutMs), urgent);
    } catch (e) {
      // Every call here only reads, so one that failed quickly (a 5xx, a dropped connection) is asked once more
      // while BizPlug is still waiting. A refused key, or a call that already used its time, is not.
      if (!(e instanceof AdapterError) || e.code !== "upstream_unavailable" || Date.now() - started > RETRY_WITHIN_MS) throw e;
      return gate(this.deps.api, () => this.once(path, query, keyed, Math.min(timeoutMs, READ_TIMEOUT_MS)), urgent);
    }
  }

  private async once(path: string, query: [string, string][], keyed: boolean, timeoutMs: number): Promise<{ status: number; text: string }> {
    const q = new URLSearchParams(keyed ? [["apikey", this.apiKey], ...query] : query).toString();
    let res: Response;
    try {
      res = await this.deps.fetch(`${this.deps.api}${path}${q ? `?${q}` : ""}`, {
        method: "GET",
        headers: { accept: keyed ? "application/json" : "text/calendar" },
        signal: AbortSignal.timeout(timeoutMs),
        // Never followed: the key is in the address and must not travel to another one.
        redirect: "manual",
      });
    } catch {
      throw new AdapterError("upstream_unavailable", "The booking system did not answer in time.");
    }
    if (res.status === 401 || res.status === 403) throw new AdapterError("unauthorized", RECONNECT);
    if (res.status >= 500 || res.status < 200 || (res.status >= 300 && res.status < 400)) throw new AdapterError("upstream_unavailable", `The booking system answered ${res.status}.`);
    try {
      return { status: res.status, text: await textOf(res) };
    } catch (e) {
      if (e instanceof AdapterError) throw e;
      throw new AdapterError("upstream_unavailable", "The booking system did not finish its answer.");
    }
  }

  private async getJson(path: string, query: [string, string][], timeoutMs?: number, urgent = false): Promise<{ status: number; body: unknown }> {
    const r = await this.get(path, query, true, timeoutMs, urgent);
    try {
      return { status: r.status, body: JSON.parse(r.text) };
    } catch {
      throw new AdapterError("upstream_unavailable", "The booking system's answer was not JSON.");
    }
  }

  /** Every home of the business. A home without an id or a name is left out. */
  async homes(timeoutMs = LIST_TIMEOUT_MS): Promise<Home[]> {
    const r = await this.getJson("/listings", [], timeoutMs);
    if (r.status !== 200 || !Array.isArray(r.body)) throw broken("list of homes");
    return r.body.map(homeOf).filter((h): h is Home => h !== null);
  }

  /** The days of one home, `from` to `to` (both included), by date. A day the API left out is not in it. */
  async rates(id: number, from: string, to: string, timeoutMs = READ_TIMEOUT_MS): Promise<Map<string, RateDay>> {
    const r = await this.getJson("/rates", [["propertyid", String(id)], ["mindate", from], ["maxdate", to]], timeoutMs);
    if (r.status !== 200 || !Array.isArray(r.body)) throw broken("rates");
    const days = new Map<string, RateDay>();
    for (const d of r.body) {
      if (!record(d) || idOf(d.PropertyId) !== id || typeof d.Date !== "string") continue;
      days.set(d.Date.slice(0, 10), { price: d.Price, minNights: d.MinNights });
    }
    return days;
  }

  /** The complete price of one stay, or why the system will not price it. A guest waits for it: it goes before the reads of a month. */
  async quote(id: number, checkIn: string, checkOut: string, timeoutMs = READ_TIMEOUT_MS): Promise<Quote | QuoteRefusal> {
    const r = await this.getJson("/quote", [["propertyid", String(id)], ["check_in", checkIn], ["check_out", checkOut]], timeoutMs, true);
    const b = record(r.body) ? r.body : {};
    if (r.status === 200 && b.status === "quoted") {
      if (!record(b.taxes)) throw broken("quote");
      const d = b.discount;
      return {
        propertyId: b.propertyId,
        checkIn: b.checkIn,
        checkOut: b.checkOut,
        currency: b.currency,
        baseRent: b.baseRent,
        discount: record(d) ? { type: d.type, amount: d.amount } : null,
        cleaningFee: b.cleaningFee,
        taxes: b.taxes,
        total: b.total,
        roundingAdjustment: b.roundingAdjustment ?? 0,
      };
    }
    if (r.status === 409 && b.error === "stay_unavailable") return { refused: "breaks_rules" };
    if (r.status === 404 && b.error === "property_not_found") return { refused: "no_property" };
    if (r.status === 400 && b.error === "invalid_request") return { refused: "invalid_dates" };
    throw broken("quote");
  }

  /** The reserved stays of one home (its iCalendar feed, which needs no key). */
  async reserved(id: number, timeoutMs = READ_TIMEOUT_MS): Promise<{ start: string; end: string }[]> {
    const r = await this.get(`/ecbo/${id}`, [], false, timeoutMs);
    if (r.status !== 200) throw broken("calendar of reserved dates");
    return reservedStays(r.text);
  }
}

/**
 * The reserved stays of an iCalendar text: one { start, end } per VEVENT, dates as YYYY-MM-DD, `end` not included.
 * A date-time is read as the date it writes, whatever its zone or offset (24:00 is the end of its day, so the day is
 * taken). An event without an end takes one day, and one with a DURATION the whole days it names. An event marked
 * cancelled (STATUS:CANCELLED) is left out: a cancelled reservation is not a stay.
 *
 * What cannot be read makes the whole feed unreadable, because a stay must never be read shorter than it is, nor a
 * night offered on a calendar only partly understood:
 *   - a text that does not begin with BEGIN:VCALENDAR (an error page that mentions it), and a feed that stops before
 *     END:VCALENDAR, inside an event or between two, since the reservations after the cut are not known;
 *   - an event with no start, a date that is not one, an end before its start, a duration with hours in it, a second
 *     start, end or duration in the same event, or a duration beside an end;
 *   - a start or an end that is not read as one (a damaged name, a stray mark before it, a line glued to the one
 *     above), or found where it does not belong (at the calendar's own level, so its event lost its first line;
 *     inside the event's alarm, where it would be lost): left alone it would make the stay one day or drop it;
 *   - anything inside an event but its alarm, a line that opens or closes a component and carries more on it, a line
 *     that closes what was not open, and any line inside a calendar that is not a property;
 *   - a recurring event (RRULE, RDATE), whose other occurrences are nights the feed does not list.
 */
export function reservedStays(ics: string): { start: string; end: string }[] {
  const unreadable = () => broken("calendar of reserved dates");
  /** A property's name, whatever its case (RFC 5545 reads names without one). */
  const nameOf = (line: string) => /^([A-Za-z0-9-]+)/.exec(line)?.[1].toUpperCase() ?? "";
  /** What follows the colon that ends the parameters; one inside quotes belongs to a parameter's value. */
  const valueOf = (line: string) => {
    for (let i = 0, quoted = false; i < line.length; i++) {
      if (line[i] === '"') quoted = !quoted;
      else if (line[i] === ":" && !quoted) return line.slice(i + 1).trim();
    }
    return "";
  };
  // A byte-order mark goes, then lines folded by RFC 5545 (a line break, then a space or a tab) are joined, and empty
  // lines are skipped.
  const lines = ics.replace(/^\uFEFF/, "").replace(/\r\n[ \t]|\n[ \t]|\r[ \t]/g, "").split(/\r\n|\n|\r/).map((line) => line.trim()).filter(Boolean);
  const first = lines[0] ?? "";
  if (nameOf(first) !== "BEGIN" || valueOf(first).toUpperCase() !== "VCALENDAR") throw unreadable();
  /** A date value with its spaces gone: a line folded with more than one space keeps them, and a date has none. */
  const squeezed = (value: string) => value.replace(/\s+/g, "");
  /** A DATE or DATE-TIME value as the date it writes; null for anything else, a 30 February included. */
  const dateOf = (value: string) => {
    const v = squeezed(value);
    const m = /^(\d{4})(\d{2})(\d{2})(T\d{6}(?:Z|[+-]\d{4})?)?$/i.exec(v);
    if (!m) return null;
    const date = `${m[1]}-${m[2]}-${m[3]}`;
    if (Number.isNaN(dayNumber(date))) return null;
    // 24:00 is midnight at the end of the day, which is the next day's first moment.
    return m[4] && /^T24/i.test(m[4]) ? isoDay(dayNumber(date) + 1) : date;
  };
  /**
   * A DURATION value (P3D, +P1W2D) as whole days; null when it is not a number of nights: hours, minutes or seconds
   * in it, or nothing in it at all.
   */
  const daysOf = (value: string) => {
    const v = squeezed(value);
    const m = /^\+?P(?:(\d+)W)?(?:(\d+)D)?(?:T(\d+H)?(\d+M)?(\d+S)?)?$/i.exec(v);
    if (!m) return null;
    const time = [m[3], m[4], m[5]];
    if (time.some((t) => t !== undefined && parseInt(t, 10) !== 0)) return null;
    const days = m[1] !== undefined || m[2] !== undefined;
    const clock = /T/i.test(v);
    // "P" alone, and "PT" with nothing in it, are not durations.
    return (!days && !clock) || (clock && time.every((t) => t === undefined)) ? null : 7 * Number(m[1] ?? 0) + Number(m[2] ?? 0);
  };
  const out: { start: string; end: string }[] = [];
  /** The components open at this line, the innermost last (RFC 5545 §3.4). */
  const open: string[] = [];
  let event: { start?: string; end?: string; duration?: number; status?: string; wholeDays?: boolean } | null = null;
  let ended = false;
  for (const line of lines) {
    const name = nameOf(line);
    const value = valueOf(line).toUpperCase();
    // A line that opens or closes a component names it and nothing else: more on it is a line that lost its break,
    // and what follows on it may be a reservation.
    if ((name === "BEGIN" || name === "END") && /\s/.test(value)) throw unreadable();
    // Inside a calendar every line is a property, a name, a colon and a value: anything else has lost its shape.
    if (open.length && !line.includes(":")) throw unreadable();
    if (name === "BEGIN") {
      if (value === "VCALENDAR") {
        open.length = 0;
        ended = false;
      }
      // An event holds nothing but its alarm (RFC 5545 §3.6.1): anything else in it could be hiding its end.
      else if (open.includes("VEVENT") && value !== "VALARM") throw unreadable();
      open.push(value);
      if (value === "VEVENT") event = { wholeDays: true };
      // Another component of a calendar (a time zone, a to-do) holds no reservation of its own.
    } else if (name === "END") {
      if (value === "VCALENDAR") {
        // The calendar ended inside an event: that event's own end was lost.
        if (event) throw unreadable();
        ended = true;
        open.length = 0;
      }
      // Nothing open, or another component open: this line's own partner was lost.
      else if (open.pop() !== value) throw unreadable();
      if (value === "VEVENT" && event) {
        if (!event.start) throw unreadable();
        if (event.status !== "CANCELLED") {
          // RFC 5545: a DURATION or a DTEND, never both.
          if (event.duration !== undefined && event.end !== undefined) throw unreadable();
          let end = event.end ?? isoDay(dayNumber(event.start) + Math.max(1, event.duration ?? 0));
          // RFC 5545 forbids an all-day event that ends the day it starts. A one-night stay written with an inclusive
          // end looks exactly like that, so that night is taken rather than none.
          if (event.wholeDays && end === event.start) end = isoDay(dayNumber(event.start) + 1);
          if (!(dayNumber(end) >= dayNumber(event.start))) throw unreadable();
          out.push({ start: event.start, end });
        }
        event = null;
      }
    } else if (event) {
      if (open[open.length - 1] === "VEVENT") {
        if (name === "DTSTART" || name === "DTEND") {
          // RFC 5545: a start and an end are each there once; a second one could only hide the first.
          if (event[name === "DTSTART" ? "start" : "end"] !== undefined) throw unreadable();
          const date = dateOf(value);
          if (!date) throw unreadable();
          event[name === "DTSTART" ? "start" : "end"] = date;
          event.wholeDays = Boolean(event.wholeDays) && !/T/i.test(squeezed(value));
        } else if (name === "DURATION") {
          if (event.duration !== undefined) throw unreadable();
          const days = daysOf(value);
          if (days === null) throw unreadable();
          event.duration = days;
        } else if (name === "STATUS") event.status = value;
        // A recurring event reserves nights the feed does not list, so none of it is read.
        else if (name === "RRULE" || name === "RDATE") throw unreadable();
        // A start or an end that was not read as one would leave the stay shorter than it is.
        else if (/DT(?:START|END)/i.test(line)) throw unreadable();
      }
      // The event's alarm is open. An alarm has no end of its own, so one in it could only be the event's, misplaced,
      // and would be lost.
      else if (/DTEND/i.test(line)) throw unreadable();
    } else if (open[open.length - 1] === "VCALENDAR" && /DT(?:START|END)/i.test(line)) {
      // A start or an end at the calendar's own level: the event it belonged to lost its first line.
      throw unreadable();
    }
  }
  // A feed that stopped early may have lost an event's end, or the reservations after the cut.
  if (!ended || event) throw unreadable();
  return out;
}
