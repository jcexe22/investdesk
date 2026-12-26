const url = 'wss://socket.massive.com/stocks';

export function openStockStream({ key, socketFactory = (address) => new WebSocket(address) }) {
  const listeners = new Map();
  let socket,
    ready = false,
    retry,
    failures = 0,
    closing = false;

  function publish(type, data, targets) {
    for (const send of targets) send(type, data);
  }

  function broadcast(message) {
    for (const targets of listeners.values()) publish('feed', { message }, targets);
  }

  function command(action, params) {
    socket?.send(JSON.stringify({ action, params }));
  }

  function connect() {
    closing = false;
    const upstream = socketFactory(url);
    socket = upstream;
    const timeout = setTimeout(() => upstream.close(), 10000);
    upstream.addEventListener('open', () => {
      if (socket === upstream) command('auth', key);
    });
    upstream.addEventListener('message', (event) => {
      if (socket !== upstream) return;
      let events;
      try {
        events = JSON.parse(event.data);
      } catch {
        return;
      }
      if (!Array.isArray(events)) return;
      for (const item of events) {
        if (item.ev === 'status') {
          if (item.status === 'auth_success') {
            clearTimeout(timeout);
            ready = true;
            failures = 0;
            broadcast('Connected. Waiting for trades.');
            if (listeners.size)
              command('subscribe', [...listeners.keys()].map((symbol) => 'T.' + symbol).join(','));
          } else if (
            item.status === 'auth_failed' ||
            item.status === 'not_authorized' ||
            item.status === 'error'
          ) {
            clearTimeout(timeout);
            closing = true;
            broadcast('Real-time access was rejected. Check the stock data subscription and API key.');
            upstream.close();
          }
          continue;
        }
        const targets = listeners.get(item.sym);
        if (
          item.ev !== 'T' ||
          !targets ||
          !Number.isFinite(item.p) ||
          item.p <= 0 ||
          !Number.isFinite(item.t)
        )
          continue;
        publish(
          'trade',
          {
            symbol: item.sym,
            price: item.p,
            time: item.t,
            size: Number.isFinite(item.s) ? item.s : null,
          },
          targets,
        );
      }
    });
    upstream.addEventListener('close', () => {
      clearTimeout(timeout);
      if (socket !== upstream) return;
      ready = false;
      socket = undefined;
      if (!closing && listeners.size) {
        broadcast('Connection interrupted. Reconnecting…');
        retry = setTimeout(
          () => {
            retry = undefined;
            if (listeners.size) connect();
          },
          Math.min(15000, 1000 * 2 ** failures++),
        );
      }
    });
  }

  return (symbol, send) => {
    let targets = listeners.get(symbol);
    const first = !targets;
    if (!targets) {
      targets = new Set();
      listeners.set(symbol, targets);
    }
    targets.add(send);
    send('feed', {
      message: ready ? 'Connected. Waiting for trades.' : 'Connecting to real-time feed…',
    });
    if (!socket && !retry) connect();
    else if (ready && first) command('subscribe', 'T.' + symbol);

    return () => {
      targets.delete(send);
      if (!targets.size) {
        listeners.delete(symbol);
        if (ready) command('unsubscribe', 'T.' + symbol);
      }
      if (!listeners.size) {
        clearTimeout(retry);
        retry = undefined;
        if (socket) {
          const upstream = socket;
          socket = undefined;
          ready = false;
          upstream.close();
        }
      }
    };
  };
}
