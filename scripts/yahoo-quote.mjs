export async function fetchQuote(symbol) {
  for (const host of ['query1.finance.yahoo.com', 'query2.finance.yahoo.com']) {
    try {
      const url = new URL('/v8/finance/chart/' + encodeURIComponent(symbol), 'https://' + host);
      url.search = new URLSearchParams({ range: '1d', interval: '5m' });
      const response = await fetch(url, {
        signal: AbortSignal.timeout(5000),
        headers: { 'User-Agent': 'Mozilla/5.0' },
      });
      if (!response.ok) continue;
      const body = await response.json();
      const meta = body.chart?.result?.[0]?.meta;
      if (!meta || !Number.isFinite(meta.regularMarketPrice) || !Number.isFinite(meta.regularMarketTime))
        continue;
      return {
        symbol,
        price: meta.regularMarketPrice,
        currency: meta.currency,
        time: meta.regularMarketTime,
        previous: meta.chartPreviousClose,
      };
    } catch {
      /* Try the secondary data host. */
    }
  }
  throw new Error('No quote available from Yahoo Finance.');
}
