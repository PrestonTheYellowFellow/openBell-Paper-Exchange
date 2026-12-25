/* Network layer: initial snapshot, chart history and the SSE quote stream. */

async function getJson(url) {
  const response = await fetch(url, { cache: 'no-store' });
  let body = null;
  try {
    body = await response.json();
  } catch {
    /* non-JSON response */
  }
  if (!response.ok) {
    const error = new Error(body?.error || `Request failed (${response.status})`);
    error.status = response.status;
    throw error;
  }
  return body;
}

export function fetchMarket() {
  return getJson('/api/market');
}

export function fetchChart(symbol, range) {
  const query = new URLSearchParams({ symbol, range });
  return getJson(`/api/chart?${query.toString()}`);
}

/**
 * Subscribe to the shared quote feed. Returns a small controller with close().
 * If EventSource fails repeatedly, a quiet polling fallback keeps prices fresh.
 */
export function connectStream({ onData, onStatus }) {
  let source = null;
  let stopped = false;
  let failures = 0;
  let pollTimer = null;
  let reconnectTimer = null;

  const startFallback = () => {
    if (pollTimer || stopped) return;
    pollTimer = setInterval(async () => {
      try {
        const snapshot = await fetchMarket();
        if (!stopped) onData(snapshot, 'poll');
      } catch {
        /* stay quiet; the next tick retries */
      }
    }, 7000);
  };

  const stopFallback = () => {
    if (pollTimer) clearInterval(pollTimer);
    pollTimer = null;
  };

  const scheduleReconnect = () => {
    if (stopped) return;
    clearTimeout(reconnectTimer);
    reconnectTimer = setTimeout(open, 3500);
  };

  function open() {
    if (stopped) return;
    if (typeof EventSource === 'undefined') {
      onStatus('polling');
      startFallback();
      return;
    }
    try {
      source = new EventSource('/api/stream');
    } catch {
      onStatus('reconnecting');
      startFallback();
      scheduleReconnect();
      return;
    }

    source.onopen = () => {
      failures = 0;
      stopFallback();
      onStatus('connected');
    };

    source.addEventListener('quotes', (event) => {
      if (stopped) return;
      try {
        const payload = JSON.parse(event.data);
        onData(payload, 'stream');
      } catch {
        /* ignore malformed frame */
      }
    });

    source.onerror = () => {
      if (stopped) return;
      failures += 1;
      onStatus('reconnecting');
      if (failures >= 2) startFallback();
      if (source && source.readyState === EventSource.CLOSED) {
        source.close();
        source = null;
        scheduleReconnect();
      }
    };
  }

  open();

  return {
    close() {
      stopped = true;
      clearTimeout(reconnectTimer);
      stopFallback();
      if (source) source.close();
    },
  };
}
