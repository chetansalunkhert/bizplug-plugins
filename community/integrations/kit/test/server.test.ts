import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "node:http";
import { after, test } from "node:test";
import { harbourAdapter } from "../example/adapter.ts";
import { createCaller, devKeys, listener, loadPrivateKey, run, type Env, type Running } from "../src/index.ts";
import { bizplugKey, env } from "./helpers.ts";

const dirs: string[] = [];
const running: Running[] = [];
const tmp = () => {
  const d = mkdtempSync(join(tmpdir(), "kit-server-"));
  dirs.push(d);
  return d;
};
after(async () => {
  await Promise.all(running.map((r) => r.close()));
  dirs.forEach((d) => rmSync(d, { recursive: true, force: true }));
});
const start = async (adapters: Parameters<typeof run>[0], options: Parameters<typeof run>[1]) => {
  const r = await run(adapters, { quiet: true, port: 0, ...options });
  running.push(r);
  return r;
};

test("development mode over real HTTP: nothing set, and BizPlug's part played with the development key", async () => {
  const dir = tmp();
  // The port is not known before listening, so the address is given; everything else is made up by development mode.
  const probe = await start([harbourAdapter()], { env: {}, argv: ["--dev"], devDir: dir });
  await probe.close();
  const r = await start([harbourAdapter()], { env: { ADAPTER_BASE_URL: `http://127.0.0.1:${probe.port}` }, argv: ["--dev"], devDir: dir, port: probe.port });
  const base = `http://127.0.0.1:${r.port}`;
  assert.equal(r.store.kind, "memory");
  assert.deepEqual(await (await fetch(`${base}/`)).json(), { adapter: "harbour-example", contract: "stay/1", jwks_url: `${base}/.well-known/jwks.json` });

  const bizplug = createCaller({ baseUrl: base, listing: "harbour-example", key: loadPrivateKey(devKeys(dir).BIZPLUG_DEV_SIGNING_KEY), kid: "bizplug-dev" });
  assert.equal((await bizplug.call("POST", "/v1/connect", { body: { fields: { key: "demo-key" } }, signature: false })).status, 401);
  const connected = await bizplug.call("POST", "/v1/connect", { body: { fields: { key: "demo-key" } } });
  assert.equal(connected.status, 200);
  const token = connected.json.connection_token;
  assert.equal((await bizplug.call("GET", "/v1/units", { token })).json.units.length, 2);
  // What `bizplug integration test` sends is accepted too, here and only here.
  assert.equal((await bizplug.call("GET", "/v1/status", { token, signature: "test" })).status, 200);
  // A stranger's signature is not, development mode or not.
  const stranger = createCaller({ baseUrl: base, listing: "harbour-example", key: bizplugKey, kid: "bizplug-dev" });
  assert.equal((await stranger.call("GET", "/v1/status", { token })).status, 401);

  // What node:http refuses before the adapter is asked.
  assert.equal((await fetch(`${base}/v1/status`, { method: "PUT" })).status, 405);
  const big = await fetch(`${base}/v1/quote`, { method: "POST", body: "x".repeat(1024 * 1024 + 10) }).catch(() => null);
  assert.ok(big === null || big.status === 413);
});

test("several adapters in one process: one address, one pair of keys, one store, and nothing shared between them", async () => {
  const shared: Env = env({ ADAPTER_BASE_URL: "http://127.0.0.1:1", ADAPTER_TEST_MODE: "on" });
  const probe = await start([harbourAdapter({ id: "alpha" }), harbourAdapter({ id: "bravo" })], { env: shared });
  await probe.close();
  const root = `http://127.0.0.1:${probe.port}`;
  const r = await start([harbourAdapter({ id: "alpha" }), harbourAdapter({ id: "bravo" })], { env: { ...shared, ADAPTER_BASE_URL: root }, port: probe.port });
  assert.deepEqual(r.apps.map((a) => [a.id, a.cfg.baseUrl.toString(), a.cfg.listingId]), [["alpha", `${root}/alpha`, "alpha"], ["bravo", `${root}/bravo`, "bravo"]]);
  assert.deepEqual(await (await fetch(`${root}/`)).json(), { adapters: [{ id: "alpha", base_url: `${root}/alpha`, contract: "stay/1" }, { id: "bravo", base_url: `${root}/bravo`, contract: "stay/1" }] });
  assert.equal((await fetch(`${root}/charlie/v1/status`)).status, 404);
  assert.equal((await fetch(`${root}/v1/status`)).status, 404);

  const caller = (id: string) => createCaller({ baseUrl: `${root}/${id}`, listing: id, key: bizplugKey, kid: "bizplug-test" });
  const alpha = caller("alpha");
  const bravo = caller("bravo");
  const token = (await alpha.call("POST", "/v1/connect", { body: { fields: { key: "demo-key" } } })).json.connection_token;
  assert.equal((await alpha.call("GET", "/v1/status", { token })).status, 200);
  assert.equal((await bravo.call("GET", "/v1/status", { token })).status, 401, "the other adapter cannot open the token, though the secret key is the same");
  // A signature BizPlug made for one adapter is not accepted by the other.
  const forAlpha = alpha.signature("GET", "/v1/status");
  assert.equal((await fetch(`${root}/bravo/v1/status`, { headers: { authorization: `Bearer ${token}`, "bizplug-signature": forAlpha } })).status, 401);
  // The same key set serves both: one signing key.
  const keys = async (id: string) => (await (await fetch(`${root}/${id}/.well-known/jwks.json`)).json()).keys[0].x;
  assert.equal(await keys("alpha"), await keys("bravo"));
});

test("ADAPTERS picks which of them run; a name it does not have stops the start", async () => {
  const shared: Env = env({ ADAPTER_BASE_URL: "http://127.0.0.1:1" });
  const r = await start([harbourAdapter({ id: "alpha" }), harbourAdapter({ id: "bravo" })], { env: { ...shared, ADAPTERS: "bravo" } });
  assert.deepEqual(r.apps.map((a) => a.id), ["bravo"]);
  assert.equal(r.apps[0].cfg.baseUrl.pathname, "/bravo", "its address is the same whether or not the others run");
  await assert.rejects(run([harbourAdapter({ id: "alpha" })], { env: { ...shared, ADAPTERS: "alpha, zulu" }, quiet: true, port: 0 }), /ADAPTERS names zulu/);
  await assert.rejects(run([harbourAdapter()], { env: {}, quiet: true, port: 0 }), /ADAPTER_BASE_URL is not set.*npm run dev/);
});

test("among several adapters, the one that will not start is named, and a failed start leaves the store closed", async () => {
  const shared: Env = env({ ADAPTER_BASE_URL: "http://127.0.0.1:1" });
  const picky: Parameters<typeof run>[0][number] = {
    id: "picky",
    create() {
      throw new Error("PICKY_CLIENT_ID is not set");
    },
  };
  await assert.rejects(run([harbourAdapter({ id: "alpha" }), picky], { env: shared, quiet: true, port: 0 }), /^Error: picky: PICKY_CLIENT_ID is not set$/);
  // Alone, there is nobody to tell it from: the message is the adapter's own.
  await assert.rejects(run([picky], { env: shared, quiet: true, port: 0 }), /^Error: PICKY_CLIENT_ID is not set$/);
  // The store a failed start opened is closed again: with a file store, the file can be removed and opened anew.
  const dir = tmp();
  const withFile = { ...shared, STORE_URL: `file:${join(dir, "kv.db")}` };
  await assert.rejects(run([harbourAdapter({ id: "alpha" }), picky], { env: withFile, quiet: true, port: 0 }), /picky/);
  const ok = await start([harbourAdapter({ id: "alpha" })], { env: withFile });
  assert.equal(ok.store.kind, "file");
});

test("served with others, an adapter whose own settings are missing is skipped with a log line; named in ADAPTERS or alone, it stops the start", async () => {
  const shared: Env = env({ ADAPTER_BASE_URL: "http://127.0.0.1:1" });
  // Like Jobber: an OAuth app's id and secret and a store that survives a restart, or it will not start.
  const oauth: Parameters<typeof run>[0][number] = {
    id: "oauthy",
    needs: { env: ["OAUTHY_CLIENT_ID", "OAUTHY_CLIENT_SECRET"], durableStore: true },
    create(e, deps) {
      if (!e.OAUTHY_CLIENT_ID || !e.OAUTHY_CLIENT_SECRET) throw new Error("Set OAUTHY_CLIENT_ID and OAUTHY_CLIENT_SECRET");
      if (!deps.store.durable) throw new Error("set STORE_URL");
      return harbourAdapter({ id: "oauthy" }).create(e, deps);
    },
  };
  const lines: string[] = [];
  const r = await start([harbourAdapter({ id: "alpha" }), oauth], { env: shared, log: (l) => lines.push(l) });
  assert.deepEqual(r.apps.map((a) => a.id), ["alpha"]);
  assert.deepEqual(r.skipped, [{ id: "oauthy", missing: ["OAUTHY_CLIENT_ID", "OAUTHY_CLIENT_SECRET", "a durable STORE_URL"] }]);
  assert.ok(lines.some((l) => /^oauthy: skipped, not set up: needs OAUTHY_CLIENT_ID, OAUTHY_CLIENT_SECRET, a durable STORE_URL/.test(l)), lines.join("\n"));
  assert.ok(lines.some((l) => /\(stay\/1\): http:\/\/127\.0\.0\.1:1\/alpha/.test(l)), "each adapter's line names its contract");
  const index = await (await fetch(`http://127.0.0.1:${r.port}/`)).json();
  assert.deepEqual(index.adapters.map((a: { id: string }) => a.id), ["alpha"]);

  // Asked for by name: the operator meant it, so a missing setting is an error, as before.
  await assert.rejects(run([harbourAdapter({ id: "alpha" }), oauth], { env: { ...shared, ADAPTERS: "alpha,oauthy" }, quiet: true, port: 0 }), /^Error: oauthy: Set OAUTHY_CLIENT_ID/);
  // Alone: nothing else to serve, so the start fails with the adapter's own message.
  await assert.rejects(run([oauth], { env: shared, quiet: true, port: 0 }), /^Error: Set OAUTHY_CLIENT_ID/);
  // Its settings there but the start fails for another reason: never skipped.
  const broken = { ...oauth, create: () => { throw new Error("OAUTHY_REGION must be eu or us"); } };
  const set = { ...shared, OAUTHY_CLIENT_ID: "x", OAUTHY_CLIENT_SECRET: "y", STORE_URL: `file:${join(tmp(), "kv.db")}` };
  await assert.rejects(run([harbourAdapter({ id: "alpha" }), broken], { env: set, quiet: true, port: 0 }), /^Error: oauthy: OAUTHY_REGION must be eu or us$/);
  // Set up: it runs.
  const all = await start([harbourAdapter({ id: "alpha" }), oauth], { env: { ...shared, OAUTHY_CLIENT_ID: "x", OAUTHY_CLIENT_SECRET: "y", STORE_URL: `file:${join(tmp(), "kv.db")}` } });
  assert.deepEqual(all.apps.map((a) => a.id), ["alpha", "oauthy"]);
  assert.deepEqual(all.skipped, []);
  // Every one skipped: the start fails and says why.
  await assert.rejects(run([oauth, { ...oauth, id: "oauthz" }], { env: shared, quiet: true, port: 0 }), /No adapter to run: every one is missing what it needs \(oauthy: .*; oauthz: /);
  // An adapter without `needs` (guesty, hospitable, lodgify, tilby) fails the start as it always has.
  const picky: Parameters<typeof run>[0][number] = { id: "picky", create() { throw new Error("PICKY_CLIENT_ID is not set"); } };
  await assert.rejects(run([harbourAdapter({ id: "alpha" }), picky], { env: shared, quiet: true, port: 0 }), /^Error: picky: PICKY_CLIENT_ID is not set$/);
});

test("an unexpected error answers 503 instead of dropping the connection, with or without a body, and the server stays up", async () => {
  // A request that was read to its end is destroyed too (req.destroyed), so only a request that was not read to its
  // end, or a response already gone, may be dropped.
  const server = createServer(listener(async () => { throw new Error("unexpected"); }, "thrower"));
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  try {
    for (const init of [{ method: "GET" }, { method: "POST", body: JSON.stringify({ unit: "a" }) }]) {
      const res = await fetch(`${base}/v1/status`, init);
      assert.equal(res.status, 503, `${init.method} answers 503`);
      assert.deepEqual(await res.json(), { error: { code: "upstream_unavailable", message: "The adapter could not answer." } });
    }
  } finally {
    await new Promise((ok) => server.close(ok));
  }
});
