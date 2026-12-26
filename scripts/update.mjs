import { mkdir, readFile, writeFile } from 'node:fs/promises';

const symbols =
  'AAPL MSFT NVDA AMZN GOOGL META TSLA SPY QQQ VTI VOO IWM SCHD VXUS BND GLD KO JPM JNJ COST NFLX AVGO AMD IBM WMT DIS XOM V MA HD BRK-B UNH CAT NKE PEP ORCL TSM INTC ADBE CRM'.split(
    ' ',
  );
await mkdir('public', { recursive: true });
const market = {};
async function merge(file) {
  try {
    const saved = JSON.parse(await readFile(file, 'utf8'));
    for (const [symbol, row] of Object.entries(saved)) {
      if (row.time > (market[symbol]?.time ?? 0)) market[symbol] = row;
    }
  } catch {
    /* Cache is optional for a clean build. */
  }
}
await merge('seed.json');
await merge('public/market.json');
try {
  const response = await fetch('https://jcexe22.github.io/investdesk/market.json', {
    signal: AbortSignal.timeout(6000),
  });
  if (response.ok) {
    const prior = await response.json();
    for (const [symbol, row] of Object.entries(prior)) {
      if (row.time > (market[symbol]?.time ?? 0)) market[symbol] = row;
    }
  }
} catch {
  /* Use the local snapshot on first deploy. */
}

async function load(symbol) {
  const response = await fetch(
    'https://query1.finance.yahoo.com/v8/finance/chart/' + symbol + '?range=1y&interval=1d&events=div',
    {
      headers: { 'User-Agent': 'Mozilla/5.0' },
      signal: AbortSignal.timeout(8000),
    },
  );
  if (!response.ok) throw new Error(String(response.status));
  const { meta, timestamp, events, indicators } = (await response.json()).chart.result[0];
  const series = indicators.quote[0];
  const bars = timestamp.flatMap((time, index) => {
    const close = series.close[index];
    return close > 0 ? [[Math.floor(time / 86400), Math.round(close * 100) / 100]] : [];
  });
  const ticker = symbol.replace('-', '.');
  if (
    bars.length < 2 ||
    meta.currency !== 'USD' ||
    !(meta.regularMarketPrice > 0) ||
    !meta.regularMarketTime ||
    meta.regularMarketTime < (market[ticker]?.time ?? 0)
  )
    return;
  market[ticker] = {
    name: meta.longName || meta.shortName,
    price: meta.regularMarketPrice,
    time: meta.regularMarketTime,
    volume: meta.regularMarketVolume,
    high: meta.fiftyTwoWeekHigh,
    low: meta.fiftyTwoWeekLow,
    previous: bars.at(-2)[1],
    bars,
    dividends: Object.values(events?.dividends ?? {}).map((item) => [item.date, item.amount]),
  };
}
for (let i = 0; i < symbols.length; i += 4) {
  const batch = await Promise.allSettled(symbols.slice(i, i + 4).map(load));
  for (const item of batch) if (item.status === 'rejected') console.warn(item.reason.message);
}
if (!market.AAPL) throw new Error('Market data unavailable');
await writeFile('public/market.json', JSON.stringify(market));
console.log('History available for', Object.keys(market).length, 'symbols');
