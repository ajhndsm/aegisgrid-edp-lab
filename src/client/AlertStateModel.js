/**
 * Standardized event names. Using constants prevents silent typo mismatches
 * between dispatchers and listeners.
 * @readonly
 * @enum {string}
 */
export const EVENTS = Object.freeze({
  ALERT_TRIGGERED: "alert:triggered",
  ALERT_RESOLVED: "alert:resolved",
});

/**
 * Domain model for incident alerts. Extends EventTarget and holds NO
 * references to the DOM or any view (zero-view-reference model).
 * @extends EventTarget
 */
export class AlertStateModel extends EventTarget {
  constructor() {
    super();
    /** @type {Map<string, {incidentId:string, severity:string, message:string, timestamp:number}>} */
    this._alerts = new Map();
  }

  /**
   * Record an alert and synchronously dispatch "alert:triggered".
   * @param {string} incidentId
   * @param {string} severity e.g. "critical" | "warning"
   * @param {string} message
   * @returns {boolean} false if a listener called preventDefault()
   */
  triggerAlert(incidentId, severity, message) {
    const detail = { incidentId, severity, message, timestamp: Date.now() };
    this._alerts.set(incidentId, detail);
    return this.dispatchEvent(
      new CustomEvent(EVENTS.ALERT_TRIGGERED, {
        bubbles: true,
        cancelable: true,
        detail,
      })
    );
  }

  /**
   * Remove an alert and synchronously dispatch "alert:resolved".
   * @param {string} incidentId
   * @returns {boolean} false if the incident was unknown (no event emitted)
   */
  resolveAlert(incidentId) {
    if (!this._alerts.has(incidentId)) return false;
    this._alerts.delete(incidentId);
    this.dispatchEvent(
      new CustomEvent(EVENTS.ALERT_RESOLVED, {
        bubbles: true,
        detail: { incidentId, timestamp: Date.now() },
      })
    );
    return true;
  }

  /** @returns {number} count of active alerts */
  get activeCount() {
    return this._alerts.size;
  }
}
