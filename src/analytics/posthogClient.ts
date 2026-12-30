// src/analytics/posthogClient.ts — the one module that imports the PostHog SDK (#450).
//
// Only ever loaded by index.ts's dynamic import, once the title screen is up, so the SDK
// is its own chunk and never in the first load. The slim build: the core client
// with only the official error-tracking extension (#548). Our guarded listeners
// queue early errors; SDK autocapture stays off to avoid a second capture path.
// Handled game failures (#1663) go through the same captureException, without a stack.

import posthog from 'posthog-js/dist/module.slim';
import { ErrorTrackingExtensions } from 'posthog-js/dist/extension-bundles';
import { EXCEPTION_MESSAGE } from './exceptions';
import { HANDLED_SOURCE, HANDLED_TYPE, handledValue } from './handledFailures';
import { POSTHOG_EU_HOST, type AnalyticsSetup } from './config';
import type { AnalyticsClient } from './index';
import { beforeSend, clientConfig } from './clientConfig';
import { shareChoice } from './consent';

// With cookieless_mode 'always', SDK opt_out_capturing is a no-op and shutdown
// flushes pending batches/retries. Keep its event builder and error extension,
// but never enqueue: one abortable attempt per sanitized event, no unload beacon.
// The SDK singleton ignores a second init, so a fresh yes needs a new signal.
let active: AbortController | null = null;
let initialized = false;

function deliver(event: Parameters<typeof beforeSend>[0]): null {
  try {
    const safe = beforeSend(event);
    if (safe && active && shareChoice() === 'yes') {
      void fetch(POSTHOG_EU_HOST + '/e/', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(safe), signal: active.signal,
        credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error',
      }).catch(() => { /* Losing a report is preferable to retrying after withdrawal. */ });
    }
  } catch { /* A throwing hook would let the SDK fall back to the original payload. */ }
  return null;
}

export function createClient(setup: AnalyticsSetup): AnalyticsClient {
  if (!initialized) {
    posthog.init(setup.token, { ...clientConfig(setup), before_send: deliver, __extensionClasses: ErrorTrackingExtensions });
    initialized = true;
  }
  const session = new AbortController();
  function stop(): void {
    if (active === session) active = null;
    session.abort();
  }
  active = session;
  return {
    stop,
    captureException(error, props) {
      const safe = new Error(EXCEPTION_MESSAGE);
      safe.name = error.type;
      safe.stack = `${error.type}: ${EXCEPTION_MESSAGE}\n${error.frames.map((f) => `    at ${f.filename}:${f.lineno}:${f.colno}`).join('\n')}`;
      posthog.captureException(safe, props);
    },
    captureHandledFailure(failure, props) {
      // #1663: no stack, no message; before_send rebuilds it from the allowlist.
      const value = handledValue(failure.operation, failure.code);
      const safe = new Error(value);
      safe.name = HANDLED_TYPE;
      safe.stack = `${HANDLED_TYPE}: ${value}`;
      posthog.captureException(safe, { ...props, exception_source: HANDLED_SOURCE, failure_operation: failure.operation, failure_code: failure.code });
    },
    capture(name, props) {
      posthog.capture(name, props);
    },
  };
}
