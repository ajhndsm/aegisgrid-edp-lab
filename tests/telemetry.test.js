import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { TelemetryBroker } from "../src/server/TelemetryBroker.js";

const realFetch = global.fetch;
let broker;

beforeEach(() => {
  broker = new TelemetryBroker({ forwardUrl: "http://example.test/ingest" });
});
afterEach(() => {
  broker.shutdown();
  global.fetch = realFetch; // always restore the stub
});

test("critical reading emits telemetry:critical", () => {
  let got;
  broker.on("telemetry:critical", (p) => (got = p));
  assert.equal(broker.ingestPacket({ sensorId: "s1", reading: 95, unit: "psi" }), true);
  assert.deepEqual(got, { sensorId: "s1", reading: 95, unit: "psi" });
});

test("normal reading emits telemetry:normal", () => {
  let got;
  broker.on("telemetry:normal", (p) => (got = p));
  broker.ingestPacket({ sensorId: "s2", reading: 10, unit: "psi" });
  assert.equal(got.sensorId, "s2");
});

test("malformed packets emit 'error' with a TypeError", () => {
  const errors = [];
  broker.on("error", (e) => errors.push(e));
  broker.ingestPacket(null);
  broker.ingestPacket({ sensorId: "", reading: 1, unit: "x" });
  broker.ingestPacket({ sensorId: "a", reading: "hot", unit: "x" });
  broker.ingestPacket({ sensorId: "a", reading: 1 });
  assert.equal(errors.length, 4);
  for (const e of errors) assert.ok(e instanceof TypeError);
});

test("without an 'error' listener, Node throws (why the fallback handler exists)", () => {
  assert.throws(() => broker.ingestPacket({}), TypeError);
});

test("forwardPacket succeeds on stubbed HTTP 200", async () => {
  global.fetch = async () => ({ ok: true, status: 200, json: async () => ({ accepted: true }) });
  const result = await broker.forwardPacket({ sensorId: "s1", reading: 1, unit: "psi" });
  assert.deepEqual(result, { accepted: true });
});

test("forwardPacket rejects and emits 'error' on stubbed HTTP 500", async () => {
  global.fetch = async () => ({ ok: false, status: 500, json: async () => ({}) });
  const emitted = [];
  broker.on("error", (e) => emitted.push(e));
  await assert.rejects(
    broker.forwardPacket({ sensorId: "s1", reading: 1, unit: "psi" }),
    /HTTP 500/
  );
  assert.equal(emitted.length, 1);
});

test("forwardPacket handles a network-level rejection", async () => {
  global.fetch = async () => { throw new Error("ECONNRESET"); };
  broker.on("error", () => {});
  await assert.rejects(broker.forwardPacket({}), /ECONNRESET/);
});

test("shutdown() removes every listener", () => {
  broker.on("telemetry:critical", () => {});
  broker.on("telemetry:normal", () => {});
  broker.on("error", () => {});
  broker.shutdown();
  assert.equal(broker.eventNames().length, 0);
});

test("repeated subscribe/shutdown cycles do not leak listeners", () => {
  const warnings = [];
  const onWarn = (w) => warnings.push(w);
  process.on("warning", onWarn);
  for (let i = 0; i < 50; i++) {
    broker.on("telemetry:critical", () => {});
    broker.shutdown();
  }
  process.off("warning", onWarn);
  assert.equal(broker.listenerCount("telemetry:critical"), 0);
  assert.equal(warnings.length, 0);
});
