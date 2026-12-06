import { EventEmitter } from "node:events";

/**
 * Event topic names emitted by the broker.
 * @readonly
 */
export const TOPICS = Object.freeze({
  CRITICAL: "telemetry:critical",
  NORMAL: "telemetry:normal",
  ERROR: "error",
});

/**
 * Ingestion broker for field-sensor packets.
 * @extends EventEmitter
 */
export class TelemetryBroker extends EventEmitter {
  /**
   * @param {{criticalThreshold?: number, forwardUrl?: string}} [opts]
   */
  constructor({ criticalThreshold = 90, forwardUrl = null } = {}) {
    super();
    this.criticalThreshold = criticalThreshold;
    this.forwardUrl = forwardUrl;
  }

  /**
   * Validate and route a sensor packet.
   * Invalid packets emit an 'error' event with a TypeError. Callers MUST have
   * an 'error' listener, otherwise Node throws (standard EventEmitter behaviour).
   * @param {{sensorId:string, reading:number, unit:string}} packet
   * @returns {boolean} true if the packet was valid
   */
  ingestPacket(packet) {
    if (packet === null || typeof packet !== "object") {
      this.emit(TOPICS.ERROR, new TypeError("Packet must be an object"));
      return false;
    }
    const { sensorId, reading, unit } = packet;
    if (typeof sensorId !== "string" || sensorId.trim() === "") {
      this.emit(TOPICS.ERROR, new TypeError("sensorId must be a non-empty string"));
      return false;
    }
    if (typeof reading !== "number" || !Number.isFinite(reading)) {
      this.emit(TOPICS.ERROR, new TypeError("reading must be a finite number"));
      return false;
    }
    if (typeof unit !== "string" || unit.trim() === "") {
      this.emit(TOPICS.ERROR, new TypeError("unit must be a non-empty string"));
      return false;
    }

    const topic = reading >= this.criticalThreshold ? TOPICS.CRITICAL : TOPICS.NORMAL;
    this.emit(topic, { sensorId, reading, unit });
    return true;
  }

  /**
   * Forward a packet to the downstream HTTP service.
   * Async: always await it. Failures are reported on the 'error' channel and rethrown.
   * @param {object} packet
   * @returns {Promise<object>} parsed JSON response
   */
  async forwardPacket(packet) {
    try {
      const res = await fetch(this.forwardUrl, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(packet),
      });
      if (!res.ok) throw new Error(`Forward failed with HTTP ${res.status}`);
      return await res.json();
    } catch (err) {
      this.emit(TOPICS.ERROR, err);
      throw err;
    }
  }

  /** Remove all listeners so nothing lingers (avoids MaxListenersExceededWarning). */
  shutdown() {
    this.removeAllListeners();
  }
}
