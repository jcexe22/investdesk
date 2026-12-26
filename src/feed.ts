import { useEffect, useState } from 'react';
import type { Prices, Listing, Point } from './model';
type Trade = { symbol: string; price: number; time: number };
export function useMarket(symbols: string[]) {
  const [base, setBase] = useState<Prices>({});
  const [directory, setDirectory] = useState<Listing[]>([]);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [enabled, setEnabled] = useState(false);
  const [trades, setTrades] = useState<Record<string, Trade>>({});
  const list = [...new Set(symbols)].slice(0, 50).sort().join(',');
  useEffect(() => {
    const controller = new AbortController();
    fetch('./listings.json', { signal: controller.signal })
      .then((r) => r.json())
      .then(setDirectory)
      .catch(() => setError('Directory unavailable. Showing the local price list.'));
    async function refresh() {
      try {
        const response = await fetch('./market.json', { cache: 'no-cache', signal: controller.signal });
        if (!response.ok) throw Error();
        setBase(await response.json());
      } catch {
        if (!controller.signal.aborted) setError('Price history unavailable. Reload to retry.');
      }
    }
    void refresh();
    const timer = setInterval(refresh, 300000);
    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, []);
  useEffect(() => {
    if (!enabled) return;
    setStatus('Connecting to local feed…');
    const feed = new EventSource(
      'http://127.0.0.1:4174/api/stock-stream?symbol=' + encodeURIComponent(list),
    );
    feed.addEventListener('feed', (event) => {
      const result = JSON.parse(event.data);
      setStatus(result.message);
      if (result.closed) {
        feed.close();
        setEnabled(false);
      }
    });
    const batch: Record<string, Trade> = {};
    feed.addEventListener('trade', (event) => {
      const trade: Trade = JSON.parse(event.data);
      if (
        trade.time >= (batch[trade.symbol]?.time ?? 0) &&
        Number.isFinite(trade.price) &&
        trade.price > 0
      )
        batch[trade.symbol] = trade;
    });
    const timer = setInterval(() => {
      if (!Object.keys(batch).length) return;
      setTrades((prev) => ({ ...prev, ...batch }));
      setStatus('Streaming · ' + new Date().toLocaleTimeString());
      for (const key in batch) delete batch[key];
    }, 250);
    feed.onerror = () => {
      feed.close();
      setEnabled(false);
      setStatus('Local feed unavailable. Check the server and browser permissions.');
    };
    return () => {
      feed.close();
      clearInterval(timer);
    };
  }, [enabled, list]);
  const prices = { ...base };
  for (const trade of Object.values(trades)) {
    const q = base[trade.symbol];
    const time = trade.time / 1000;
    if (q && q.time > time) continue;
    const day = Math.floor(time / 86400);
    const bars: Point[] = [...(q?.bars ?? []).filter(([d]) => d < day), [day, trade.price]];
    prices[trade.symbol] = {
      ...q,
      name: q?.name ?? trade.symbol,
      bars,
      dividends: q?.dividends ?? [],
      stream: true,
      time,
      price: trade.price,
      previous: bars.at(-2)?.[1] ?? 0,
    };
  }
  return {
    prices,
    directory,
    error,
    status,
    enabled,
    toggle: () => {
      if (enabled) setStatus('Disconnected. Last received prices are timestamped.');
      setEnabled(!enabled);
    },
  };
}
