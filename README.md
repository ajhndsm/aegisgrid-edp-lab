# AegisGrid EDP Lab

![CI](https://github.com/YOUR-USERNAME/aegisgrid-edp-lab/actions/workflows/ci.yml/badge.svg)

Decoupled incident telemetry and alert system for IT 307 Module IV.

## Architecture

```
 Field sensors
      |  packet {sensorId, reading, unit}
      v
+---------------------+   'telemetry:critical' / 'telemetry:normal' / 'error'
|  TelemetryBroker    |------------------------------------------------> subscribers
|  (EventEmitter)     |
+---------------------+

 Operator actions
      |  triggerAlert() / resolveAlert()
      v
+---------------------+  CustomEvent (synchronous dispatchEvent)
|  AlertStateModel    |--------------------------+
|  (EventTarget)      |                          v
+---------------------+                +---------------------+
   no DOM references                   |  IncidentWidget     |
                                       |  (view: textContent |
                                       |   + ARIA roles)     |
                                       +---------------------+
```

## Event topic contract

| Topic | Emitter | Payload | Notes |
|---|---|---|---|
| `alert:triggered` | AlertStateModel | `{incidentId, severity, message, timestamp}` | bubbles, cancelable |
| `alert:resolved` | AlertStateModel | `{incidentId, timestamp}` | bubbles |
| `telemetry:critical` | TelemetryBroker | `{sensorId, reading, unit}` | reading >= threshold (default 90) |
| `telemetry:normal` | TelemetryBroker | `{sensorId, reading, unit}` | reading < threshold |
| `error` | TelemetryBroker | `TypeError` / `Error` | listener required, otherwise Node throws |

## Setup

Requires Node 20+. No dependencies.

```bash
npm test               # runs node --test
npm start              # demo ingestion run
npx serve src/client   # ES modules need http://, not file://
```

## Accessibility and security

- Dynamic text uses `textContent` only; raw HTML assignment is never used.
- Critical alerts use `role="alert"`; resolved and other notices use `role="status"` (WCAG 4.1.3).
- All controls are native `<button>` elements, operable with Enter and Space (WCAG 2.1.1).

## Memory lifecycle

- The widget caches bound handlers in its constructor and removes them in `destroy()`.
- The dismiss button uses `{ once: true }`.
- `TelemetryBroker.shutdown()` calls `removeAllListeners()`.

## Git workflow

`main` is protected. Work happens on `feat/custom-events`, `feat/telemetry-broker`, `feat/async-tests` and `ci/github-actions`, merged via Pull Requests.
