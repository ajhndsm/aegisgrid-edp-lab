import { EVENTS } from "./AlertStateModel.js";

/**
 * Memory-safe, XSS-safe, accessible view for incident alerts.
 * - Handler references are cached in the constructor (no inline arrows).
 * - Dismiss button uses { once: true }.
 * - destroy() removes listeners with the exact cached references.
 * - Dynamic strings are only ever assigned via textContent (never raw HTML assignment).
 */
export class IncidentWidget {
  /**
   * @param {EventTarget} model     AlertStateModel instance
   * @param {HTMLElement} container Status region that hosts the widget
   * @param {Document} [doc]        Injectable document (eases testing)
   */
  constructor(model, container, doc = globalThis.document) {
    this._model = model;
    this._container = container;
    this._doc = doc;
    this._nodes = new Map(); // incidentId -> element

    // Cached bound references so removeEventListener() works later.
    this._onAlert = this.renderAlert.bind(this);
    this._onResolved = this.renderResolved.bind(this);

    this._model.addEventListener(EVENTS.ALERT_TRIGGERED, this._onAlert);
    this._model.addEventListener(EVENTS.ALERT_RESOLVED, this._onResolved);
  }

  /** @param {CustomEvent} event "alert:triggered" event */
  renderAlert(event) {
    const { incidentId, severity, message } = event.detail;
    const doc = this._doc;

    const item = doc.createElement("div");
    // WCAG 4.1.3: critical alerts are announced assertively.
    item.setAttribute("role", severity === "critical" ? "alert" : "status");
    item.className = `incident incident--${severity === "critical" ? "critical" : "other"}`;

    const title = doc.createElement("strong");
    title.textContent = `Incident ${incidentId} (${severity})`;

    const body = doc.createElement("p");
    body.textContent = message;

    // WCAG 2.1.1: semantic <button>, operable with Enter and Space.
    const btn = doc.createElement("button");
    btn.type = "button";
    btn.textContent = "Acknowledge and dismiss";
    btn.setAttribute("aria-label", `Acknowledge and dismiss incident ${incidentId}`);

    const onDismiss = () => this._removeNode(incidentId);
    btn.addEventListener("click", onDismiss, { once: true });

    item.append(title, body, btn);
    this._container.appendChild(item);
    this._nodes.set(incidentId, item);
  }

  /** @param {CustomEvent} event "alert:resolved" event */
  renderResolved(event) {
    const { incidentId } = event.detail;
    this._removeNode(incidentId);

    const note = this._doc.createElement("p");
    note.setAttribute("role", "status"); // polite announcement
    note.className = "incident incident--resolved";
    note.textContent = `Incident ${incidentId} resolved.`;
    this._container.appendChild(note);
  }

  /** @private */
  _removeNode(incidentId) {
    const node = this._nodes.get(incidentId);
    if (node) {
      node.remove();
      this._nodes.delete(incidentId);
    }
  }

  /** Detach listeners, remove DOM, null out references. Safe to call twice. */
  destroy() {
    if (!this._model) return;
    this._model.removeEventListener(EVENTS.ALERT_TRIGGERED, this._onAlert);
    this._model.removeEventListener(EVENTS.ALERT_RESOLVED, this._onResolved);
    for (const node of this._nodes.values()) node.remove();
    this._nodes.clear();
    this._onAlert = null;
    this._onResolved = null;
    this._model = null;
    this._container = null;
    this._doc = null;
  }
}
