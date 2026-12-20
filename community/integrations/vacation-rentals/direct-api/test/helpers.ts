/**
 * A stand-in for a host's booking system that answers `fetch` with the four calls src/client.ts describes (their
 * shapes, error codes and a quote that adds rent, discount, cleaning and taxes), and the adapter wired to it, with
 * BizPlug's side played by the kit's caller. Every home, address and price here is made up. No network and no
 * account: `npm test` and `npm run demo` run on this.
 */
import { generateKeyPairSync, randomBytes } from "node:crypto";
import { DAY_MS, MemoryKv, createCaller, dayNumber, isoDay, type Env, type FetchLike, type Kv } from "../../../kit/src/index.ts";
import { createAdapter, type Pacing } from "../src/app.ts";

export const NOW = Date.parse("2027-03-01T12:00:00Z");
export const BASE = "https://direct-api.adapter.example";
export const API = "https://api.casa-azul.example/api";
export const KEY = "host-key-good";
/** Monday to Thursday in Villa Azul: three nights. */
export const STAY = { unit: "1", check_in: "2027-04-12", check_out: "2027-04-15", adults: 4, children: 2 };

export type Call = { path: string; query: URLSearchParams };

/** Amounts in cents here; the API answers dollars. */
const HOMES = [
  { id: 1, name: "Villa Azul", alias: "Villa Azul", sleeps: 16, bedrooms: 4, bathrooms: 4, nightly: 30000, cleaning: 44000, min: 3, active: true, page: "https://casa-azul.example/homes/villa-azul/" },
  { id: 30, name: "Garden House", alias: "Garden House", sleeps: 20, bedrooms: 6, bathrooms: 5, nightly: 52500, cleaning: 69100, min: 3, active: true, page: "https://casa-azul.example/homes/garden-house/" },
  { id: 41, name: "Old Cottage", alias: null, sleeps: 8, bedrooms: 3, bathrooms: 2, nightly: 20000, cleaning: 20000, min: 3, active: false, page: "https://casa-azul.example/homes/old-cottage/" },
  { id: 44, name: "Dune Loft (no count)", alias: "", sleeps: null, bedrooms: 3, bathrooms: 2, nightly: 20000, cleaning: 20000, min: 3, active: true, page: null },
];
/** Three made-up taxes on the rent after its discount plus the cleaning fee: 6%, 1% and 6%. */
const TAX = { state: 600, county: 100, tourist: 600 };

/** `on` may answer any call itself (an error, a slow answer, another shape). */
export function fakeHost(opts: { now?: () => number; keys?: string[]; on?: (c: Call) => Response | undefined | Promise<Response | undefined> } = {}) {
  const now = opts.now ?? Date.now;
  const keys = new Set(opts.keys ?? [KEY]);
  const calls: Call[] = [];
  /** Reserved stays by home: start included, end not. */
  const reserved = new Map<number, { start: string; end: string }[]>([[1, [{ start: "2027-04-20", end: "2027-04-23" }]]]);
  const ok = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  const fail = (status: number, error: string, message: string) => ok({ schema: 1, status: "error", error, message }, status);
  const home = (id: unknown) => HOMES.find((h) => String(h.id) === String(id));
  /** Saturdays cost a fifth more. */
  const rate = (h: (typeof HOMES)[number], day: number) => (new Date(day * DAY_MS).getUTCDay() === 6 ? Math.round(h.nightly * 1.2) : h.nightly);
  const taken = (id: number, day: number) => (reserved.get(id) ?? []).some((s) => day >= dayNumber(s.start) && day < dayNumber(s.end));
  const dollars = (cents: number) => cents / 100;

  const fetch: FetchLike = async (url, init) => {
    const u = new URL(url);
    const call: Call = { path: u.pathname, query: u.searchParams };
    calls.push(call);
    const custom = await opts.on?.(call);
    if (custom) return custom;
    if (init.method !== "GET" || !url.startsWith(`${API}/`)) return new Response("Not found", { status: 404 });
    const p = u.pathname.replace(/^\/api/, "");

    const feed = /^\/ecbo\/(\d+)$/.exec(p);
    if (feed) {
      const events = (reserved.get(Number(feed[1])) ?? []).map((s, i) =>
        ["BEGIN:VEVENT", `UID:${i}@casa-azul.example`, `DTSTART;VALUE=DATE:${s.start.replaceAll("-", "")}`, `DTEND;VALUE=DATE:${s.end.replaceAll("-", "")}`, "SUMMARY:Reserved", "END:VEVENT"].join("\r\n"),
      );
      return new Response(["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Casa Azul//EN", ...events, "END:VCALENDAR", ""].join("\r\n"), { headers: { "content-type": "text/calendar; charset=utf-8" } });
    }
    if (!keys.has(u.searchParams.get("apikey") ?? "")) return fail(401, "invalid_api_key", "A valid API key is required.");

    if (p === "/listings") {
      return ok(
        HOMES.map((h) => ({
          directBookingUrl: h.page,
          alias: h.alias,
          sourceId: h.id,
          name: h.name,
          bedrooms: h.bedrooms,
          bathrooms: h.bathrooms,
          sleeps: h.sleeps,
          isActive: h.active,
          MinNightsStay: h.min,
          Summary: `<p>${h.name} by Casa Azul &amp; the <b>sea</b>.</p>`,
          Photos: [
            { Photo: 2, Caption: null, URL: `https://img.casa-azul.example/${h.id}-2/public` },
            { Photo: 1, Caption: null, URL: `https://img.casa-azul.example/${h.id}-1/public` },
            { Photo: 3, Caption: null, URL: "http://insecure.example/3.jpg" },
          ],
          Rules: { Pets: "N", Smoking: "N", Parties: "N" },
                  })),
      );
    }
    if (p === "/rates") {
      const h = home(u.searchParams.get("propertyid"));
      const from = dayNumber(u.searchParams.get("mindate"));
      const to = dayNumber(u.searchParams.get("maxdate"));
      if (!h || Number.isNaN(from) || Number.isNaN(to)) return ok([]);
      const days = [];
      for (let d = from; d <= to; d++) days.push({ PropertyId: h.id, Date: isoDay(d), Price: dollars(rate(h, d)), MinNights: h.min });
      return ok(days);
    }
    if (p === "/quote") {
      const h = home(u.searchParams.get("propertyid"));
      if (!h || !h.active) return fail(404, "property_not_found", "Property not found or unavailable for quoting.");
      const from = dayNumber(u.searchParams.get("check_in"));
      const to = dayNumber(u.searchParams.get("check_out"));
      if (Number.isNaN(from) || Number.isNaN(to) || to <= from || from * DAY_MS < now()) return fail(400, "invalid_request", "Choose valid travel dates.");
      for (let d = from; d < to; d++) if (taken(h.id, d)) return fail(400, "invalid_request", "Choose valid travel dates.");
      const nights = to - from;
      if (nights < h.min) return fail(409, "stay_unavailable", "The requested stay does not meet the property availability or booking rules.");
      let base = 0;
      for (let d = from; d < to; d++) base += rate(h, d);
      const discount = nights >= 30 ? { type: "monthly", amount: Math.round(base * 0.25) } : nights >= 7 ? { type: "weekly", amount: Math.round(base * 0.1) } : null;
      const after = base - (discount?.amount ?? 0);
      const taxed = after + h.cleaning;
      const taxes = { state: Math.round((taxed * TAX.state) / 10_000), county: Math.round((taxed * TAX.county) / 10_000), tourist: Math.round((taxed * TAX.tourist) / 10_000) };
      const taxTotal = taxes.state + taxes.county + taxes.tourist;
      return ok({
        schema: 1,
        status: "quoted",
        propertyId: h.id,
        checkIn: isoDay(from),
        checkOut: isoDay(to),
        nights,
        currency: "USD",
        baseRent: dollars(base),
        discount: discount ? { type: discount.type, amount: dollars(discount.amount) } : null,
        rentAfterDiscount: dollars(after),
        cleaningFee: dollars(h.cleaning),
        taxes: { state: dollars(taxes.state), county: dollars(taxes.county), tourist: dollars(taxes.tourist), total: dollars(taxTotal) },
        total: dollars(taxed + taxTotal),
        generatedAt: new Date(now()).toISOString(),
        roundingAdjustment: 0,
      });
    }
    return new Response("Not found", { status: 404 });
  };

  /** The calls made so far to paths that contain `part`. */
  const to = (part: string) => calls.filter((c) => c.path.includes(part));
  return { fetch, calls, to, reserved, revoke: (key: string) => keys.delete(key) };
}

/** The key that plays BizPlug's in these tests. */
const bizplugKey = generateKeyPairSync("ed25519").privateKey;

/** One deployment's two secrets. */
export const secrets = (): Env => ({
  ADAPTER_SIGNING_KEY: generateKeyPairSync("ed25519").privateKey.export({ format: "der", type: "pkcs8" }).toString("base64"),
  CONNECTION_SECRET_KEY: randomBytes(32).toString("base64"),
});

/** A clock tests move by hand. */
export function clock(start = NOW) {
  let t = start;
  return { now: () => t, advance: (ms: number) => (t += ms) };
}

/** The adapter on the stand-in, and `bizplug` to call it as BizPlug does: every request signed, nothing on the network. `pacing` shortens the adapter's waits (app.ts `Pacing`). */
export function makeApp(opts: { env?: Env; store?: Kv; host?: ReturnType<typeof fakeHost>; time?: ReturnType<typeof clock>; pacing?: Partial<Pacing> } = {}) {
  const time = opts.time ?? clock();
  const host = opts.host ?? fakeHost({ now: time.now });
  const memory = new MemoryKv(time.now);
  const store = opts.store ?? memory;
  const trusted = createCaller({ baseUrl: BASE, listing: "direct-api", key: bizplugKey, kid: "bizplug-test" });
  const env: Env = { ADAPTER_BASE_URL: BASE, ...secrets(), BIZPLUG_KEYS_JSON: JSON.stringify(trusted.jwks), ...opts.env };
  const made = createAdapter(env, { store, fetch: host.fetch, now: time.now, pacing: opts.pacing });
  const bizplug = createCaller({ baseUrl: BASE, listing: made.cfg.listingId, key: bizplugKey, kid: "bizplug-test", handle: made.handle, now: time.now });
  /** Connects the host and answers its connection token. */
  const connect = async (fields: Record<string, string> = {}) => {
    const r = await bizplug.call("POST", "/v1/connect", { body: { fields: { api_base: API, api_key: KEY, ...fields } } });
    if (r.status !== 200) throw new Error(`connect answered ${r.status}: ${r.text}`);
    return r.json.connection_token as string;
  };
  return { ...made, env, host, store, memory, time, bizplug, connect };
}
