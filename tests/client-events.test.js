import { test } from "node:test";
import assert from "node:assert/strict";
import { AlertStateModel, EVENTS } from "../src/client/AlertStateModel.js";
import { IncidentWidget } from "../src/client/IncidentWidget.js";

// Minimal fake DOM so the widget can be tested without a browser or third-party libs.
function makeFakeDoc() {
  const make = (tag) => ({
    tag, children: [], attrs: {}, listeners: {}, textContent: "", className: "", removed: false,
    setAttribute(k, v) { this.attrs[k] = v; },
    addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); },
    append(...kids) { this.children.push(...kids); },
    appendChild(k) { this.children.push(k); },
    remove() { this.removed = true; },
    click() { (this.listeners.click || []).splice(0).forEach((f) => f()); }, // once:true semantics
  });
  return { createElement: make };
}

test("triggerAlert dispatches a bubbling CustomEvent with structured detail", () => {
  const model = new AlertStateModel();
  let received;
  model.addEventListener(EVENTS.ALERT_TRIGGERED, (e) => (received = e));
  model.triggerAlert("INC-1", "critical", "Boom");
  assert.ok(received instanceof CustomEvent);
  assert.equal(received.bubbles, true);
  assert.equal(received.detail.incidentId, "INC-1");
  assert.equal(received.detail.severity, "critical");
  assert.equal(received.detail.message, "Boom");
  assert.equal(typeof received.detail.timestamp, "number");
});

test("dispatch is synchronous", () => {
  const model = new AlertStateModel();
  const order = [];
  model.addEventListener(EVENTS.ALERT_TRIGGERED, () => order.push("handler"));
  model.triggerAlert("A", "warning", "x");
  order.push("after");
  assert.deepEqual(order, ["handler", "after"]);
});

test("resolveAlert emits resolved ID; unknown ID emits nothing", () => {
  const model = new AlertStateModel();
  const ids = [];
  model.addEventListener(EVENTS.ALERT_RESOLVED, (e) => ids.push(e.detail.incidentId));
  model.triggerAlert("INC-2", "critical", "m");
  assert.equal(model.resolveAlert("INC-2"), true);
  assert.equal(model.resolveAlert("nope"), false);
  assert.deepEqual(ids, ["INC-2"]);
});

test("spy verifies preventDefault() is invoked by a listener", () => {
  const model = new AlertStateModel();
  const spy = { calls: 0 };
  model.addEventListener(EVENTS.ALERT_TRIGGERED, (e) => {
    const original = e.preventDefault.bind(e);
    e.preventDefault = () => { spy.calls++; original(); };
    e.preventDefault();
  });
  const notCancelled = model.triggerAlert("INC-3", "critical", "m");
  assert.equal(spy.calls, 1);
  assert.equal(notCancelled, false); // dispatchEvent returns false when cancelled
});

test("widget renders via textContent only and sets ARIA roles", () => {
  const model = new AlertStateModel();
  const doc = makeFakeDoc();
  const container = doc.createElement("section");
  new IncidentWidget(model, container, doc);

  const hostile = "<img src=x onerror=alert(1)>";
  model.triggerAlert("INC-4", "critical", hostile);
  model.triggerAlert("INC-5", "warning", "ok");

  const [critical, warning] = container.children;
  assert.equal(critical.attrs.role, "alert");
  assert.equal(warning.attrs.role, "status");
  assert.equal(critical.children[1].textContent, hostile); // inert text, not markup
  assert.equal(critical.children[2].tag, "button");
});

test("dismiss button fires once only ({ once: true })", () => {
  const model = new AlertStateModel();
  const doc = makeFakeDoc();
  const container = doc.createElement("section");
  new IncidentWidget(model, container, doc);
  model.triggerAlert("INC-6", "critical", "m");
  const btn = container.children[0].children[2];
  btn.click();
  assert.equal(container.children[0].removed, true);
  assert.equal(btn.listeners.click.length, 0);
});

test("destroy() prevents subsequent handler execution and nulls references", () => {
  const model = new AlertStateModel();
  const doc = makeFakeDoc();
  const container = doc.createElement("section");
  const widget = new IncidentWidget(model, container, doc);

  model.triggerAlert("INC-7", "critical", "m");
  assert.equal(container.children.length, 1);

  widget.destroy();
  assert.equal(container.children[0].removed, true);
  assert.equal(widget._onAlert, null);
  assert.equal(widget._model, null);

  model.triggerAlert("INC-8", "critical", "after destroy");
  assert.equal(container.children.length, 1); // nothing new rendered
  assert.doesNotThrow(() => widget.destroy()); // idempotent
});
