/**
 * The stay/1 adapter for a host's own booking system (the contract: integrations/stay-1.md in
 * msg2ai/bizplug-plugins), one that offers the four calls described in src/client.ts on an address the host gives.
 *
 * One function for each call BizPlug makes; the kit does the rest (BizPlug's signature, the routes, the limits, the
 * error format). Nothing here needs a database: a connection travels sealed in its own token, a quote in its signed
 * offer. Guests book and pay on the host's own website: the only way to book is the link (`partner_link`), so
 * nothing is ever written to the host's system.
 *
 * Where each answer comes from:
 *   units     the listings call (kept for ten minutes)
 *   calendar  the rates call for the price and minimum stay of each night, the reserved-dates feed for which nights
 *             are taken (the rates may have a row for every day, booked or not)
 *   quote     the quote call: the website's own total (rent, discount, cleaning, taxes), signed as it is
 *
 * What the system answered is kept in this process's memory (app.ts `copies`): while it is fresh it is served as it
 * is, and while the system is slow or down its last good answer is served and read again behind the question. A quote
 * is never kept: the website's own total is asked for each time.
 */
import {
  AdapterError,
  MAX_UNITS,
  bad,
  cap,
  createKit,
  createStayApp,
  dayNumber,
  isoDay,
  json,
  isLocalHost,
  plain,
  priceable,
  publicHttps,
  toMinor,
  type AdapterModule,
  type Conn,
  type Env,
  type FetchLike,
  type Kv,
} from "../../../kit/src/index.ts";
import { loadConfig } from "./config.ts";
import { DirectClient, type Home, type RateDay } from "./client.ts";

/** What the host gave when it connected. Sealed inside the connection token BizPlug holds, kept nowhere else. */
export type Connection = {
  /** The host's booking system API, without a closing slash. */
  apiBase: string;
  /** The host's API key for it. */
  apiKey: string;
  /** The one currency the host prices in. */
  currency: string;
  /** Only these homes (their ids in the host's system). Unset: every active home that says how many it sleeps, the first 50. */
  homes?: number[];
};
type Connected = Conn<Connection>;

/**
 * How long the adapter works with what the booking system last answered. A system that answers as usual is asked
 * again each time a copy is older than its fresh time and nobody notices; a slow or failing one keeps being answered
 * from its last good copy for an hour, while the first question without a copy waits for the read.
 */
export type Pacing = {
  /** How long the homes' list is served as it is: it can be large. */
  listingMs: number;
  /** How long a home's reserved dates, and its rates for a range, are served as they are. */
  freshMs: number;
  /** How long a copy is served after the system stopped answering, or answering in time. Then the adapter fails, and BizPlug shows it. */
  goodMs: number;
  /** After a read failed, the system is left alone this long before it is asked again for the same answer. */
  restMs: number;
  /** How long a read may take that nobody is waiting for. */
  patientMs: number;
  /** How long a caller waits for an answer it has no copy of: a calendar must answer well inside the kit's 7.5 s. */
  waitMs: number;
  /** How long a caller waits for a fresh answer when it holds an older copy. */
  freshWaitMs: number;
  /** The same, for a quote: the website's own total is still to be asked for, and needs the time. */
  quoteFreshWaitMs: number;
  /** How long connecting waits for the homes: the kit gives it 18 seconds. */
  connectMs: number;
  /** All the waits of one call together, inside the 7.5 seconds the kit gives a read call. */
  budgetMs: number;
};
const PACING: Pacing = { listingMs: 10 * 60_000, freshMs: 2 * 60_000, goodMs: 60 * 60_000, restMs: 30_000, patientMs: 20_000, waitMs: 6_000, freshWaitMs: 5_000, quoteFreshWaitMs: 1_000, connectMs: 15_000, budgetMs: 6_500 };

export type Deps = { store?: Kv; fetch?: FetchLike; now?: () => number; pacing?: Partial<Pacing> };

/** The currency when the host names none. A quote in any other currency than the connection's is not signed. */
const DEFAULT_CURRENCY = "USD";
/** A quote can be booked for ten minutes (the contract allows fifteen at most). */
const OFFER_MS = 10 * 60_000;
/** A booking link forwards for this long after its quote. */
const LINK_MS = 24 * 3600_000;
/** The key is asked about again for /v1/status once this long has passed. */
const STATUS_MS = 60_000;
const MAX_REMEMBERED = 2_000;
/** At most this many home ids at connect. */
const MAX_NAMED = MAX_UNITS;
/** A failure is told on /v1/status for this long after the last one: later, nobody knows how the system is. */
const NEWS_MS = 10 * 60_000;

/** `work`'s answer, or `upstream_unavailable` once `ms` has passed. The work itself goes on: a copy it makes is kept. */
function within<T>(ms: number, work: Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new AdapterError("upstream_unavailable", "The booking system did not answer in time.")), ms);
    work.then(
      (value) => (clearTimeout(timer), resolve(value)),
      (e) => (clearTimeout(timer), reject(e)),
    );
  });
}

/** One home as stay/1 can offer it. */
export type Unit = Home & { sleeps: number };
type Listing = { units: Unit[]; leftOut: { id: number; why: "inactive" | "guests" }[]; missing: number[] };

/** The nights a feed reserves: a night is taken when a stay starts on it or before it, and ends after it. */
type Reserved = { has: (night: string) => boolean };
/**
 * A feed's stays as its reserved nights. They are kept as they are and not spread out one night each: two stays that
 * say the same nights reserve them once, and one long stay costs no more than a short one.
 */
const reservedOfStays = (stays: { start: string; end: string }[]): Reserved => {
  const ranges = stays.map((s) => ({ from: dayNumber(s.start), to: dayNumber(s.end) })).filter((s) => s.to > s.from);
  return { has: (night) => { const n = dayNumber(night); return ranges.some((s) => s.from <= n && n < s.to); } };
};

/**
 * The website's booking page for a stay: the home's page with the dates and guests filled in, in the parameters of
 * the WP Booking System plug-in for WordPress (wpbs-*) and a `guests` count.
 */
export function bookingPage(page: string, stay: { check_in: string; check_out: string; adults: number; children: number }): string | null {
  const url = publicHttps(page, 1000);
  if (!url) return null;
  const [year, month] = stay.check_in.split("-");
  url.searchParams.set("wpbs-start-month", String(Number(month)));
  url.searchParams.set("wpbs-start-year", year);
  url.searchParams.set("wpbs-selection-start", stay.check_in);
  url.searchParams.set("wpbs-selection-end", stay.check_out);
  url.searchParams.set("guests", String(stay.adults + stay.children));
  return url.toString();
}

/** A tax's name as the Quote API writes it ("state", "county", "tourist") as a label. */
const taxLabel = (key: string) => `${key.charAt(0).toUpperCase()}${key.slice(1).replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase()} tax`;

export function createAdapter(env: Env, deps: Deps = {}) {
  const cfg = loadConfig(env);
  const kit = createKit<Connection>(cfg, deps);
  const pacing: Pacing = { ...PACING, ...deps.pacing };
  const client = (c: { apiBase: string; apiKey: string }) => new DirectClient({ api: c.apiBase, fetch: kit.fetch }, c.apiKey);

  // ---------- what the host's system last said ----------

  /** Reads in flight. `quiet()` waits for them, so that tests and the demo leave nothing running behind them. */
  const busy = new Set<Promise<unknown>>();
  /**
   * How each system answers, for /v1/status to say so: since when it has been failing (`since`, its first failure
   * after it last answered), its latest failure, and the turn it last answered in. The calls that need the key and
   * the reserved dates, which do not, are counted apart: one can be down while the other answers.
   */
  const health = new Map<string, { answered: number; since?: number; latest: number }>();
  /** Reads are numbered as they start and answer, so that one that fails late is known to be older than an answer. */
  let turn = 0;
  function note(of: string, change: (h: { answered: number; since?: number; latest: number }) => void) {
    const h = health.get(of) ?? { answered: 0, latest: 0 };
    if (!health.has(of) && health.size >= MAX_REMEMBERED) health.delete(health.keys().next().value!);
    health.set(of, h);
    change(h);
  }
  const answered = (of: string) =>
    note(of, (h) => {
      h.answered = ++turn;
      h.since = undefined;
    });
  /** A read that started before the system's last answer says nothing new when it fails. */
  const failed = (of: string, began: number) =>
    note(of, (h) => {
      if (h.answered > began) return;
      h.since ??= kit.now();
      h.latest = kit.now();
    });
  /** For how long it has been failing; undefined when it is not, or when the last failure is too old to tell. */
  const failingFor = (of: string): number | undefined => {
    const h = health.get(of);
    return h?.since !== undefined && kit.now() - h.latest < NEWS_MS ? kit.now() - h.since : undefined;
  };
  /** Every set of copies, so that a refused key can empty them all for a system. */
  const shelves: { forget: (system: string) => void }[] = [];

  /**
   * The booking system's last good answers to one kind of question, in this process's memory only. A copy is served
   * as it is while it is fresh; once it is older it is served while it is read again, so a slow system still answers
   * at once; and when the system fails, the copy serves for an hour instead of the plugin falling back to the dates
   * the host uploaded. Nothing is kept of a quote: the website's total is asked for each time.
   *
   * `system` is a booking system as one key sees it (`systemOf`); `part` names what is counted apart in `health`.
   */
  function copies<T>(part = "") {
    type Copy = { at: number; value?: T; reading?: Promise<T>; failedAt?: number };
    const map = new Map<string, Copy>();
    const drop = (key: string) => map.delete(key);
    const forget = (system: string) => {
      for (const key of [...map.keys()]) if (key.startsWith(`${system} `)) map.delete(key);
    };
    shelves.push({ forget });
    /** Makes room for one more: the oldest goes, but never one being read, or the next question would read it twice. */
    function makeRoom() {
      for (const [key, copy] of map) {
        if (map.size < MAX_REMEMBERED) return;
        if (!copy.reading) map.delete(key);
      }
    }
    /**
     * One read for everybody: started if none is running, shared while it runs. It is given all the time it needs;
     * who waits for it, and for how long, is for `get` to say.
     */
    function start(key: string, system: string, read: (timeoutMs: number) => Promise<T>): Promise<T> {
      let copy = map.get(key);
      if (copy?.reading) return copy.reading;
      if (!copy) {
        makeRoom();
        copy = { at: -Infinity };
        map.set(key, copy);
      }
      const mine = copy;
      const began = ++turn;
      // The read starts in a microtask, so `reading` is set before any of this can run.
      const reading: Promise<T> = Promise.resolve()
        .then(() => read(pacing.patientMs))
        .then(
          (value: T) => {
            mine.value = value;
            mine.at = kit.now();
            mine.failedAt = undefined;
            answered(system + part);
            return value;
          },
          (e: unknown) => {
            // A refused key is never papered over with an older answer: every copy read with it goes, so the next call says it.
            if (e instanceof AdapterError && e.code === "unauthorized") for (const shelf of shelves) shelf.forget(system);
            else {
              failed(system + part, began);
              mine.failedAt = kit.now();
            }
            throw e;
          },
        )
        .finally(() => {
          if (mine.reading === reading) mine.reading = undefined;
          busy.delete(reading);
        });
      mine.reading = reading;
      busy.add(reading);
      return reading;
    }
    /**
     * The system's answer to the question `key` stands for.
     *   - A copy younger than `freshMs` is returned at once.
     *   - An older one, up to `goodMs`, is returned while it is read again. The caller waits `freshWaitMs` for that
     *     read, so a system that answers as usual gives a fresh answer, and a slow or failing one leaves the copy
     *     served.
     *   - With no copy, the caller waits `waitMs` for a read. One that is not done by then fails this call and goes
     *     on: the next question is answered from the copy it makes.
     * `strict` (the Test button) wants the truth of the system: a read that fails or is not done in time is reported.
     * A refused key is always reported.
     */
    async function get(key: string, system: string, read: (timeoutMs: number) => Promise<T>, o: { freshMs: number; waitMs: number; freshWaitMs?: number; strict?: boolean }): Promise<T> {
      const copy = map.get(key);
      if (copy?.value !== undefined) {
        const age = kit.now() - copy.at;
        if (age < o.freshMs) return copy.value;
        // A system that just failed is left alone for a while; the copy serves meanwhile.
        if (age < pacing.goodMs && copy.failedAt !== undefined && kit.now() - copy.failedAt < pacing.restMs && !o.strict) return copy.value;
      }
      const reading = start(key, system, read);
      // No copy, or none the adapter will serve any longer: what the system says now is the answer, or the call fails.
      if (copy?.value === undefined || kit.now() - copy.at >= pacing.goodMs || o.strict) return within(o.waitMs, reading);
      // An older copy: wait a little for a fresh answer; a slow or failing system leaves the copy served.
      const refused = (e: unknown): boolean => {
        if (e instanceof AdapterError && e.code === "unauthorized") throw e;
        return false;
      };
      const fresh = await within(Math.min(o.freshWaitMs ?? pacing.freshWaitMs, o.waitMs), reading.then(() => true, refused)).catch(refused);
      return fresh ? (map.get(key)?.value ?? copy.value) : copy.value;
    }
    return { get, drop };
  }

  /** What a caller of one read call may still wait after `t0`: its whole wait, or what is left of the call's budget. */
  const leftMs = (t0: number) => Math.min(pacing.waitMs, pacing.budgetMs - (Date.now() - t0));

  const listings = copies<Listing>();
  const DATES = " dates";
  const feeds = copies<Reserved>(DATES);
  const rates = copies<Map<string, RateDay>>();
  type Access = { apiBase: string; apiKey: string };
  /**
   * A booking system as one key sees it, under a name that does not show the key. Copies are kept by it, so a key that
   * is refused (or mistyped in the portal) takes only what was read with it, and never sees what another key read.
   */
  const systemOf = (conn: Access) => kit.secrets.name(conn.apiBase, conn.apiKey);
  const listingKey = (conn: Access & { id: string }) => `${systemOf(conn)} homes ${conn.id}`;

  /** Waits until no read is running. */
  async function quiet(): Promise<void> {
    while (busy.size) await Promise.allSettled([...busy]);
  }

  /** The homes a connection can offer: the named ones, or every active one that says how many it sleeps. */
  async function readListing(api: { apiBase: string; apiKey: string }, only: number[] | undefined, timeoutMs: number): Promise<Listing> {
    const all = await client(api).homes(timeoutMs);
    const chosen = only ? only.map((id) => all.find((h) => h.id === id)).filter((h): h is Home => Boolean(h)) : all;
    const missing = only ? only.filter((id) => !all.some((h) => h.id === id)) : [];
    const units: Unit[] = [];
    const leftOut: Listing["leftOut"] = [];
    for (const h of chosen) {
      if (!h.active) leftOut.push({ id: h.id, why: "inactive" });
      // A unit must say how many guests it takes.
      else if (!h.sleeps) leftOut.push({ id: h.id, why: "guests" });
      else if (units.length < MAX_UNITS) units.push({ ...h, sleeps: h.sleeps });
    }
    return { units, leftOut, missing };
  }

  /**
   * The homes of a connection. They are read under the connection's own key, so the status BizPlug asks for at
   * once after connecting is answered from them. `strict` (the Test button) asks the system again and reports what
   * it says instead of serving its older answer.
   */
  function listingOf(conn: Connected, strict = false, waitMs = pacing.waitMs, freshWaitMs = pacing.freshWaitMs): Promise<Listing> {
    return listings.get(listingKey(conn), systemOf(conn), (t) => readListing(conn, conn.homes, t), { freshMs: strict ? 0 : pacing.listingMs, waitMs, freshWaitMs, ...(strict ? { strict: true } : {}) });
  }
  async function unitOf(conn: Connected, unit: string, waitMs = pacing.waitMs, freshWaitMs = pacing.freshWaitMs) {
    const found = /^\d{1,9}$/.test(unit) ? (await listingOf(conn, false, waitMs, freshWaitMs)).units.find((u) => String(u.id) === unit) : undefined;
    if (!found) throw new AdapterError("not_found", "No such unit on this connection.");
    return found;
  }

  /**
   * The nights taken in a home's feed, and its rates for a range: each read again once it is two minutes old, so a
   * new, changed or cancelled reservation shows at the next question without anyone uploading a file. Both are
   * kept by system and home, whichever connection with the same key asked.
   */
  const reservedOf = (conn: Connected, home: number, waitMs = pacing.waitMs, freshWaitMs = pacing.freshWaitMs) =>
    feeds.get(`${systemOf(conn)} dates ${home}`, systemOf(conn), (t) => client(conn).reserved(home, t).then(reservedOfStays), { freshMs: pacing.freshMs, waitMs, freshWaitMs });
  const ratesFor = (conn: Connected, home: number, from: string, to: string, waitMs = pacing.waitMs) =>
    rates.get(`${systemOf(conn)} rates ${home} ${from} ${to}`, systemOf(conn), (t) => client(conn).rates(home, from, to, t), { freshMs: pacing.freshMs, waitMs });

  /** When the key was last seen to work, for each connection: /v1/status asks again after a minute. */
  const checked = new Map<string, number>();
  const minutes = (ms: number) => Math.max(1, Math.round(ms / 60_000));
  const labelOf = (l: Listing, notAnsweringFor?: number, what = "") => {
    const n = l.units.length;
    const out = l.leftOut.length ? `, ${l.leftOut.length} left out` : "";
    const m = notAnsweringFor === undefined ? "" : `; ${what}not answering for ${minutes(notAnsweringFor)} minute${minutes(notAnsweringFor) === 1 ? "" : "s"}, showing what it said then`;
    return cap(`Own booking system: ${n} home${n === 1 ? "" : "s"}${out}${m}`, 120);
  };

  // ---------- connecting ----------

  /** The host's API address: https, no user, port, query or fragment; http only on this machine in development. */
  function apiBaseOf(v: string): string | null {
    let u: URL | null = publicHttps(v, 500);
    if (!u && cfg.local) {
      try {
        const x = new URL(v);
        if (x.protocol === "http:" && isLocalHost(x.hostname)) u = x;
      } catch {
        /* not an address */
      }
    }
    return u && !u.search && !u.hash ? `${u.origin}${u.pathname.replace(/\/+$/, "")}` : null;
  }

  /** stay/1 §10, `fields`: the API address and key, checked by reading the homes before a token is handed out. */
  async function connect(body: Record<string, unknown>) {
    const f = body.fields && typeof body.fields === "object" ? (body.fields as Record<string, unknown>) : {};
    const text = (k: string) => (typeof f[k] === "string" ? (f[k] as string).trim() : "");
    const apiBase = apiBaseOf(text("api_base"));
    if (!apiBase) throw bad("api_base must be the booking system's https API address, such as https://api.example.com/api.");
    const currency = (text("currency") || DEFAULT_CURRENCY).toUpperCase();
    if (!/^[A-Z]{3}$/.test(currency) || !priceable(currency)) throw bad("currency must be a three-letter currency code whose amounts can be passed on exactly, such as USD.");
    const apiKey = text("api_key");
    // Printable characters only: the key goes into an address.
    if (!apiKey || apiKey.length > 256 || /[^\x21-\x7e]/.test(apiKey)) throw bad("An API key is required.");
    let homes: number[] | undefined;
    if (text("property_ids")) {
      const parts = text("property_ids").split(/[\s,]+/).filter(Boolean);
      if (parts.length > MAX_NAMED || parts.some((p) => !/^\d{1,9}$/.test(p))) throw bad(`property_ids must be the homes' ids (numbers), at most ${MAX_NAMED}, separated by commas.`);
      homes = [...new Set(parts.map(Number))];
    }
    // The homes are read under the connection's own key, so that the status BizPlug asks for at once is answered
    // from them. A system that is slow to list its homes is given the time connecting has.
    const id = kit.tokens.newId();
    const key = listingKey({ apiBase, apiKey, id });
    const giveUp = () => listings.drop(key);
    let found: Listing;
    try {
      found = await listings.get(key, systemOf({ apiBase, apiKey }), (t) => readListing({ apiBase, apiKey }, homes, t), { freshMs: pacing.listingMs, waitMs: pacing.connectMs });
    } catch (e) {
      giveUp();
      if (e instanceof AdapterError && e.code === "unauthorized") throw bad("The booking system does not accept this API key.");
      if (e instanceof AdapterError && e.code === "upstream_unavailable") throw bad(`The booking system at that address could not be read: ${e.message}`);
      throw e;
    }
    // A connection that could never quote is refused now, with the reason, rather than left to fail in a chat.
    if (found.missing.length) {
      giveUp();
      throw bad(`There is no home with id ${found.missing.join(", ")}.`);
    }
    if (homes && found.leftOut.length) {
      giveUp();
      throw bad(`These homes cannot be offered: ${found.leftOut.map((l) => `${l.id} (${l.why === "inactive" ? "not active" : "no guest count"})`).join(", ")}.`);
    }
    if (!found.units.length) {
      giveUp();
      throw bad("There is no active home that says how many guests it sleeps.");
    }
    const conn: Connected = { id, apiBase, apiKey, currency, ...(homes ? { homes } : {}) };
    let token: string;
    try {
      token = kit.tokens.issue(conn);
    } catch (e) {
      giveUp();
      throw e;
    }
    checked.set(conn.id, kit.now());
    return json(200, { connection_token: token, label: labelOf(found) });
  }

  // ---------- reading ----------

  /**
   * stay/1 §8: the Test button. At most once a minute the system is asked again, and what it says is reported, so a
   * key that stopped working shows. While the system is not answering, or only its reserved dates are not, the label
   * says for how long.
   */
  async function status(conn: Connected) {
    const t0 = Date.now();
    const due = kit.now() - (checked.get(conn.id) ?? 0) >= STATUS_MS;
    // Noted now, when the system is asked, and not once it answered: a system that fails is not asked again on every press.
    if (due) {
      if (checked.size >= MAX_REMEMBERED) checked.delete(checked.keys().next().value!);
      checked.set(conn.id, kit.now());
    }
    const found = await listingOf(conn, due, leftMs(t0));
    const silent = failingFor(systemOf(conn));
    const label = silent !== undefined ? labelOf(found, silent) : labelOf(found, failingFor(systemOf(conn) + DATES), "reserved dates ");
    return json(200, { ok: found.units.length > 0, label, units: found.units.length, billing: { state: "free" } });
  }

  /** stay/1 §4: what a guest can book. Text is plain text. */
  async function units(conn: Connected) {
    const found = await listingOf(conn);
    return json(200, {
      units: found.units.map((u) => ({
        id: String(u.id),
        name: plain(u.name, 120),
        max_guests: u.sleeps,
        ...(u.bedrooms !== undefined ? { bedrooms: u.bedrooms } : {}),
        ...(u.bathrooms !== undefined ? { bathrooms: u.bathrooms } : {}),
        ...(plain(u.summary, 1000) ? { description: plain(u.summary, 1000) } : {}),
        ...(u.photos.length ? { photos: u.photos.slice(0, 20) } : {}),
        ...(u.page ? { url: u.page } : {}),
      })),
    });
  }

  /**
   * stay/1 §5: one entry for every day asked about, in order. A night is open only when the feed does not have it
   * reserved and the rates give it a price. Both come from the system's last good answer when it is slow or down.
   */
  async function calendar(conn: Connected, url: URL) {
    const t0 = Date.now();
    const range = kit.read.calendar(url);
    const unit = await unitOf(conn, range.unit, leftMs(t0));
    const [rates, taken] = await Promise.all([ratesFor(conn, unit.id, range.from, range.to, leftMs(t0)), reservedOf(conn, unit.id, leftMs(t0))]);
    const days = range.dates.map((date) => {
      const r = rates.get(date);
      const price = r ? toMinor(r.price, conn.currency) : null;
      const min = r && Number.isInteger(r.minNights) && (r.minNights as number) > 1 ? { min_nights: r.minNights as number } : {};
      return !taken.has(date) && price !== null && price > 0 ? { date, available: true, price, ...min } : { date, available: false, ...min };
    });
    return json(200, { unit: String(unit.id), currency: conn.currency, minor_unit: true, days });
  }

  /**
   * stay/1 §6: the website's own total for the stay, signed. The Quote API prices the stay as the website does; its
   * total is signed as it is, and its parts are passed on only when they add up to it exactly.
   */
  async function quote(conn: Connected, body: Record<string, unknown>) {
    const t0 = Date.now();
    const stay = kit.read.stay(body);
    const unit = await unitOf(conn, stay.unit, leftMs(t0), pacing.quoteFreshWaitMs);
    const draft = { ...kit.offers.draft(conn, stay, { validMs: OFFER_MS }), property: { property_id: String(unit.id), name: plain(unit.name, 120) } };
    const rules = unit.pets !== undefined ? { rules: { pets: unit.pets } } : {};
    const page = unit.page ? bookingPage(unit.page, stay) : null;
    const checkout = page ? ["partner_link"] : [];
    const unavailable = (reason: string) => json(200, { state: "unavailable", offer: kit.offers.sign({ ...draft, ...rules, availability: { available: false, reason }, booking: { checkout } }) });
    if (stay.adults + stay.children > unit.sleeps) return unavailable("too_many_guests");

    const nights: string[] = [];
    for (let d = dayNumber(stay.check_in); d < dayNumber(stay.check_out); d++) nights.push(isoDay(d));
    const taken = await reservedOf(conn, unit.id, leftMs(t0), pacing.quoteFreshWaitMs);
    if (nights.some((n) => taken.has(n))) return unavailable("dates_unavailable");

    // The website's own total, asked for now: what is left of the call's budget is this call's, its retry included.
    const left = Math.max(1, pacing.budgetMs - (Date.now() - t0));
    const q = await within(left, client(conn).quote(unit.id, stay.check_in, stay.check_out, left));
    if ("refused" in q) {
      if (q.refused === "breaks_rules") return unavailable(unit.minNights && nights.length < unit.minNights ? "below_minimum_stay" : "booking_rules");
      return json(200, { state: "unknown", reason: q.refused === "no_property" ? "The home cannot be quoted right now." : "The booking system did not accept these dates." });
    }
    // The answer must be for this home and these dates, in dollars, with an exact total: never guessed or rounded.
    if (Number(q.propertyId) !== unit.id || q.checkIn !== stay.check_in || q.checkOut !== stay.check_out)
      return json(200, { state: "unknown", reason: "The booking system answered for another stay." });
    if (q.currency !== conn.currency) return json(200, { state: "unknown", reason: "The booking system priced the stay in another currency." });
    const total = toMinor(q.total, conn.currency);
    if (total === null || total <= 0) return json(200, { state: "unknown", reason: "The booking system gave a total that cannot be passed on exactly." });

    // The parts on top of the rent: the discount, cleaning and each tax. Shown only when rent and parts make the total.
    const rent = toMinor(q.baseRent, conn.currency);
    const parts: { label: string; amount: number | null }[] = [];
    if (q.discount && q.discount.amount) {
      const off = toMinor(q.discount.amount, conn.currency);
      const kind = q.discount.type === "weekly" ? "Weekly discount" : q.discount.type === "monthly" ? "Monthly discount" : "Discount";
      parts.push({ label: kind, amount: off === null ? null : -Math.abs(off) });
    }
    if (q.cleaningFee) parts.push({ label: "Cleaning fee", amount: toMinor(q.cleaningFee, conn.currency) });
    for (const [k, v] of Object.entries(q.taxes)) if (k !== "total" && v) parts.push({ label: taxLabel(k), amount: toMinor(v, conn.currency) });
    if (q.roundingAdjustment) parts.push({ label: "Rounding", amount: toMinor(q.roundingAdjustment, conn.currency) });
    const exactParts = rent !== null && parts.every((p) => p.amount !== null) && rent + parts.reduce((s, p) => s + (p.amount as number), 0) === total;
    const adjustments = exactParts ? parts.map((p) => ({ label: p.label, amount: p.amount as number })) : [];

    // The guest gets a link on this adapter's host that forwards to the home's page: only this adapter can make one.
    const link = page ? kit.links.mint(conn, page, kit.now() + LINK_MS) : undefined;
    return json(200, {
      state: "quoteable",
      offer: kit.offers.sign({
        ...draft,
        ...rules,
        availability: { available: true },
        price: { currency: conn.currency, agent_total: total, minor_unit: true, exact: true, ...(adjustments.length ? { adjustments } : {}) },
        booking: { checkout, ...(link ? { direct_booking_url: link } : {}) },
      }),
    });
  }

  // ---------- booking ----------

  /** stay/1 §7.1: the guest books and pays on the website; the only answer is the link of the quote. */
  async function book(conn: Connected, body: Record<string, unknown>) {
    const stay = kit.read.stay(body);
    // Throws unless the offer carries this adapter's signature, was made for this very connection and says "available".
    const { offer } = kit.offers.read(conn, body.offer);
    const quoted = offer as { booking: { checkout: string[]; direct_booking_url?: string } };
    if (!kit.offers.sameStay(offer, stay)) throw bad("The stay is not the one quoted.");
    if (body.method !== "partner_link") throw bad("method must be partner_link: guests book and pay on the host's website.");
    if (!quoted.booking.checkout.includes("partner_link") || !quoted.booking.direct_booking_url) throw bad("This quote has no booking link.");
    if (kit.offers.validUntil(offer) <= kit.now()) throw bad("The quote has expired; ask for a new one.");
    return json(200, { state: "redirect", url: quoted.booking.direct_booking_url });
  }

  const handle = createStayApp<Connection>(kit, {
    connect,
    // After DELETE /v1/connect: the kit has ended the token on every instance; this forgets what was read for it.
    disconnected: (conn) => {
      listings.drop(listingKey(conn));
      checked.delete(conn.id);
    },
    status,
    units,
    calendar,
    quote,
    book,
  });
  return { handle, cfg, kit, quiet };
}

/** The adapter as a server runs it, alone or beside others (the kit's server.ts). */
export const adapter: AdapterModule = { id: "direct-api", create: (env, deps) => createAdapter(env, deps) };
