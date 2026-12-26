import test from 'node:test';
import assert from 'node:assert/strict';

import {
  prewarmBackendHealth,
  resetPrewarmCooldownForTests,
  sendTutorRequestWithColdStartRetry,
} from './tutorClient.js';

const BASE = 'https://warm.example.test';
const TUTOR_URL = `${BASE}/api/tutor`;

function jsonResponse(status = 200, payload = { response: 'ok' }) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function hangingUntilAbort(onAbort) {
  return (url, init) =>
    new Promise((_, reject) => {
      const abort = () => {
        onAbort?.();
        reject(Object.assign(new Error('aborted'), { name: 'AbortError' }));
      };
      if (init.signal?.aborted) {
        abort();
        return;
      }
      init.signal?.addEventListener('abort', abort, { once: true });
    });
}

test('prewarmBackendHealth pings /health once per cooldown window per base URL', async () => {
  resetPrewarmCooldownForTests();
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    return jsonResponse(200, { status: 'OK' });
  };

  const [first, duplicate] = await Promise.all([
    prewarmBackendHealth({ baseUrl: `${BASE}/`, fetchImpl }),
    prewarmBackendHealth({ baseUrl: BASE, fetchImpl }),
  ]);
  const immediateAgain = await prewarmBackendHealth({ baseUrl: BASE, fetchImpl });

  assert.equal(first, true);
  assert.equal(duplicate, false);
  assert.equal(immediateAgain, false);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, `${BASE}/health`);
  assert.equal(calls[0].init.method, 'GET');
  assert.equal(calls[0].init.headers.Accept, 'application/json');
  assert.ok(calls[0].init.signal instanceof AbortSignal);

  const otherBase = await prewarmBackendHealth({
    baseUrl: 'https://other.example.test',
    fetchImpl,
  });
  assert.equal(otherBase, true);
  assert.equal(calls.length, 2);

  resetPrewarmCooldownForTests();
  const afterReset = await prewarmBackendHealth({ baseUrl: BASE, fetchImpl });
  assert.equal(afterReset, true);
  assert.equal(calls.length, 3);
});

test('prewarmBackendHealth is silent when offline, non-OK, or timed out', async () => {
  resetPrewarmCooldownForTests();
  const originalError = console.error;
  const originalWarn = console.warn;
  let consoleCalls = 0;
  console.error = () => {
    consoleCalls += 1;
  };
  console.warn = () => {
    consoleCalls += 1;
  };

  try {
    const offline = await prewarmBackendHealth({
      baseUrl: BASE,
      fetchImpl: async () => {
        throw new Error('network offline');
      },
    });
    assert.equal(offline, false);

    resetPrewarmCooldownForTests();
    const unavailable = await prewarmBackendHealth({
      baseUrl: BASE,
      fetchImpl: async () => jsonResponse(503, { detail: 'waking' }),
    });
    assert.equal(unavailable, false);

    resetPrewarmCooldownForTests();
    let aborted = false;
    const timedOut = await prewarmBackendHealth({
      baseUrl: BASE,
      timeoutMs: 15,
      fetchImpl: hangingUntilAbort(() => {
        aborted = true;
      }),
    });
    assert.equal(timedOut, false);
    assert.equal(aborted, true);
    assert.equal(consoleCalls, 0);
  } finally {
    console.error = originalError;
    console.warn = originalWarn;
    resetPrewarmCooldownForTests();
  }
});

test('prewarmBackendHealth skips requests when no backend URL is configured', async () => {
  resetPrewarmCooldownForTests();
  let called = false;
  const fetchImpl = async () => {
    called = true;
    return jsonResponse(200);
  };

  assert.equal(await prewarmBackendHealth({ fetchImpl }), false);
  assert.equal(await prewarmBackendHealth({ baseUrl: '   ', fetchImpl }), false);
  assert.equal(called, false);
});

test('sendTutorRequestWithColdStartRetry retries once on 502/503/504 and calls onWaking once', async (t) => {
  for (const status of [502, 503, 504]) {
    await t.test(`HTTP ${status}`, async () => {
      const calls = [];
      let wakingCalls = 0;
      const fetchImpl = async (url, init) => {
        calls.push({ url, init });
        return calls.length === 1 ? jsonResponse(status, { detail: 'waking' }) : jsonResponse(200);
      };
      const controller = new AbortController();
      const init = {
        method: 'POST',
        headers: {
          Authorization: 'Bearer test-student-token',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ student_prompt: 'Explain speed' }),
        signal: controller.signal,
      };

      const response = await sendTutorRequestWithColdStartRetry({
        url: TUTOR_URL,
        init,
        fetchImpl,
        onWaking: () => {
          wakingCalls += 1;
        },
        retryDelayMs: 5,
      });

      assert.equal(response.status, 200);
      assert.equal(calls.length, 2);
      assert.equal(wakingCalls, 1);
      for (const call of calls) {
        assert.equal(call.url, TUTOR_URL);
        assert.equal(call.init.method, 'POST');
        assert.deepEqual(call.init.headers, init.headers);
        assert.equal(call.init.body, init.body);
        assert.ok(call.init.signal instanceof AbortSignal);
        assert.notEqual(call.init.signal, controller.signal);
      }
    });
  }
});

test('sendTutorRequestWithColdStartRetry waits the default 1500ms backoff before retrying', async () => {
  const calls = [];
  let wakingCalls = 0;
  const fetchImpl = async () => {
    calls.push(Date.now());
    return calls.length === 1 ? jsonResponse(503) : jsonResponse(200);
  };

  const startedAt = Date.now();
  const response = await sendTutorRequestWithColdStartRetry({
    url: TUTOR_URL,
    init: { method: 'POST' },
    fetchImpl,
    onWaking: () => {
      wakingCalls += 1;
    },
  });
  const elapsedMs = Date.now() - startedAt;

  assert.equal(response.status, 200);
  assert.equal(calls.length, 2);
  assert.equal(wakingCalls, 1);
  assert.ok(elapsedMs >= 1400, `expected ~1500ms backoff, observed ${elapsedMs}ms`);
});

test('sendTutorRequestWithColdStartRetry retries once after a network error', async () => {
  let calls = 0;
  let wakingCalls = 0;
  const fetchImpl = async () => {
    calls += 1;
    if (calls === 1) throw new TypeError('Failed to fetch');
    return jsonResponse(200);
  };

  const response = await sendTutorRequestWithColdStartRetry({
    url: TUTOR_URL,
    init: { method: 'POST' },
    fetchImpl,
    onWaking: () => {
      wakingCalls += 1;
    },
    retryDelayMs: 5,
  });

  assert.equal(response.status, 200);
  assert.equal(calls, 2);
  assert.equal(wakingCalls, 1);
});

test('sendTutorRequestWithColdStartRetry retries once after a timeout and aborts the first attempt', async () => {
  let calls = 0;
  let wakingCalls = 0;
  let firstAborted = false;
  const fetchImpl = (url, init) => {
    calls += 1;
    if (calls === 1) {
      return hangingUntilAbort(() => {
        firstAborted = true;
      })(url, init);
    }
    return Promise.resolve(jsonResponse(200));
  };

  const response = await sendTutorRequestWithColdStartRetry({
    url: TUTOR_URL,
    init: { method: 'POST' },
    fetchImpl,
    onWaking: () => {
      wakingCalls += 1;
    },
    firstTimeoutMs: 20,
    retryTimeoutMs: 50,
    retryDelayMs: 5,
  });

  assert.equal(response.status, 200);
  assert.equal(calls, 2);
  assert.equal(wakingCalls, 1);
  assert.equal(firstAborted, true);
});

test('sendTutorRequestWithColdStartRetry surfaces clean messages after retry exhaustion', async (t) => {
  await t.test('timeout', async () => {
    let calls = 0;
    const fetchImpl = hangingUntilAbort();
    await assert.rejects(
      sendTutorRequestWithColdStartRetry({
        url: TUTOR_URL,
        init: { method: 'POST' },
        fetchImpl: (url, init) => {
          calls += 1;
          return fetchImpl(url, init);
        },
        firstTimeoutMs: 15,
        retryTimeoutMs: 15,
        retryDelayMs: 5,
      }),
      (error) => {
        assert.equal(error.code, 'TIMEOUT');
        assert.equal(error.isTimeout, true);
        assert.match(error.message, /try again/i);
        assert.ok(!/Traceback|Bearer|secret|api[_-]?key/i.test(error.message));
        return true;
      }
    );
    assert.equal(calls, 2);
  });

  await t.test('network error', async () => {
    let calls = 0;
    await assert.rejects(
      sendTutorRequestWithColdStartRetry({
        url: TUTOR_URL,
        init: { method: 'POST' },
        fetchImpl: async () => {
          calls += 1;
          throw new TypeError('Failed to fetch');
        },
        retryDelayMs: 5,
      }),
      (error) => {
        assert.equal(error.code, 'NETWORK_ERROR');
        assert.equal(error.isNetworkError, true);
        assert.match(error.message, /try again/i);
        assert.ok(!/Traceback|Bearer|secret|api[_-]?key/i.test(error.message));
        return true;
      }
    );
    assert.equal(calls, 2);
  });

  await t.test('repeated 503 only retries once', async () => {
    let calls = 0;
    let wakingCalls = 0;
    const response = await sendTutorRequestWithColdStartRetry({
      url: TUTOR_URL,
      init: { method: 'POST' },
      fetchImpl: async () => {
        calls += 1;
        return jsonResponse(503);
      },
      onWaking: () => {
        wakingCalls += 1;
      },
      retryDelayMs: 5,
    });
    assert.equal(response.status, 503);
    assert.equal(calls, 2);
    assert.equal(wakingCalls, 1);
  });
});

test('sendTutorRequestWithColdStartRetry never retries 400/401/403/422 responses', async (t) => {
  for (const status of [400, 401, 403, 422]) {
    await t.test(`HTTP ${status}`, async () => {
      let calls = 0;
      let wakingCalls = 0;
      const response = await sendTutorRequestWithColdStartRetry({
        url: TUTOR_URL,
        init: { method: 'POST' },
        fetchImpl: async () => {
          calls += 1;
          return jsonResponse(status, { detail: 'rejected' });
        },
        onWaking: () => {
          wakingCalls += 1;
        },
        retryDelayMs: 5,
      });

      assert.equal(response.status, status);
      assert.equal(calls, 1);
      assert.equal(wakingCalls, 0);
    });
  }
});

test('sendTutorRequestWithColdStartRetry never retries auth errors thrown before fetch', async () => {
  let calls = 0;
  const authError = Object.assign(new Error('Session expired'), { status: 401 });
  await assert.rejects(
    sendTutorRequestWithColdStartRetry({
      url: TUTOR_URL,
      init: { method: 'POST' },
      fetchImpl: async () => {
        calls += 1;
        throw authError;
      },
      retryDelayMs: 5,
    }),
    (error) => error === authError
  );
  assert.equal(calls, 1);
});

test('sendTutorRequestWithColdStartRetry does not retry a caller abort', async () => {
  let calls = 0;
  let wakingCalls = 0;
  const controller = new AbortController();
  const pending = sendTutorRequestWithColdStartRetry({
    url: TUTOR_URL,
    init: { method: 'POST', signal: controller.signal },
    fetchImpl: (url, init) => {
      calls += 1;
      return hangingUntilAbort()(url, init);
    },
    onWaking: () => {
      wakingCalls += 1;
    },
    firstTimeoutMs: 1000,
    retryTimeoutMs: 1000,
    retryDelayMs: 5,
  });
  setTimeout(() => controller.abort(), 10);

  await assert.rejects(pending, (error) => {
    assert.equal(error.name, 'AbortError');
    assert.equal(error.isAbort, true);
    return true;
  });
  assert.equal(calls, 1);
  assert.equal(wakingCalls, 0);
});
