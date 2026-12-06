import { TelemetryBroker } from "./TelemetryBroker.js";

const broker = new TelemetryBroker();

// Safe fallback error handler: malformed payloads never crash the process.
const onError = (err) => console.error(`[broker:error] ${err.name}: ${err.message}`);
const onCritical = (p) => console.log(`[CRITICAL] ${p.sensorId} = ${p.reading}${p.unit}`);
const onNormal = (p) => console.log(`[normal] ${p.sensorId} = ${p.reading}${p.unit}`);

broker.on("error", onError);
broker.on("telemetry:critical", onCritical);
broker.on("telemetry:normal", onNormal);

broker.ingestPacket({ sensorId: "pump-1", reading: 95, unit: "psi" });
broker.ingestPacket({ sensorId: "pump-2", reading: 40, unit: "psi" });
broker.ingestPacket({ sensorId: "", reading: "oops" }); // handled, no crash

broker.shutdown();
