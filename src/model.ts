export type Listing = [string, string, string, string];
export type Point = [number, number];
export type Quote = {
  name: string;
  price: number;
  time: number;
  previous: number;
  high?: number;
  low?: number;
  volume?: number;
  bars: Point[];
  dividends: Point[];
  stream?: boolean;
};
export type Prices = Record<string, Quote>;
export type Holding = { symbol: string; shares: number; cost: number; mark?: number };
export type Income = { symbol: string; amount: number; date: string; id: string };
export type Portfolio = { name: string; holdings: Holding[]; cash: number; income: Income[] };
export const periods = ['1W', '1M', '3M', '6M', 'YTD', '1Y'] as const;
export type Period = (typeof periods)[number];
export const colors = ['#2864df', '#20ad9a', '#8662cd', '#efaa37', '#de7197', '#718eab', '#35a3cd'];
export const storageKey = 'investdesk.workspace.v1';
export const initial = {
  symbol: 'AAPL',
  watch: ['AAPL', 'MSFT', 'NVDA', 'GOOGL', 'AMZN', 'TSLA', 'SPY'],
  period: '3M' as Period,
  benchmark: '',
  notes: {} as Record<string, string>,
  portfolios: [
    {
      name: 'Sample portfolio',
      cash: 1580,
      holdings: [
        { symbol: 'AAPL', shares: 18, cost: 278.6 },
        { symbol: 'MSFT', shares: 10, cost: 417.85 },
        { symbol: 'SPY', shares: 5, cost: 648.9 },
        { symbol: 'NVDA', shares: 20, cost: 155.4 },
        { symbol: 'GOOGL', shares: 6, cost: 228.7 },
      ],
      income: [],
    },
    { name: 'My portfolio', holdings: [], cash: 0, income: [] },
  ] as Portfolio[],
  current: 0,
};
export type Workspace = typeof initial;
const validSymbol = (value: string) =>
  typeof value === 'string' && /^[A-Z0-9][A-Z0-9.-]{0,15}$/.test(value);
const amount = (n: number) => Number.isFinite(n) && n >= 0 && n <= 1e13;
export function decode(raw: string): Workspace {
  const data: Workspace = JSON.parse(raw);
  if (
    !data ||
    !validSymbol(data.symbol) ||
    !Array.isArray(data.watch) ||
    !data.watch.every(validSymbol) ||
    !periods.includes(data.period) ||
    !(data.benchmark === '' || validSymbol(data.benchmark)) ||
    !data.notes ||
    Array.isArray(data.notes) ||
    typeof data.notes !== 'object' ||
    !Object.entries(data.notes).every(([key, note]) => validSymbol(key) && typeof note === 'string') ||
    !Array.isArray(data.portfolios) ||
    !Number.isInteger(data.current) ||
    !data.portfolios[data.current]
  )
    throw Error();
  for (const p of data.portfolios) {
    if (
      typeof p.name !== 'string' ||
      !p.name.trim() ||
      !amount(p.cash) ||
      !Array.isArray(p.holdings) ||
      new Set(p.holdings.map((h) => h.symbol)).size !== p.holdings.length ||
      !p.holdings.every(
        (h) =>
          validSymbol(h.symbol) &&
          amount(h.shares) &&
          h.shares > 0 &&
          amount(h.cost) &&
          (h.mark === undefined || amount(h.mark)),
      ) ||
      !Array.isArray(p.income) ||
      !p.income.every(
        (i) =>
          validSymbol(i.symbol) &&
          amount(i.amount) &&
          typeof i.id === 'string' &&
          /^\d{4}-\d\d-\d\d$/.test(i.date),
      )
    )
      throw Error();
  }
  return data;
}
export function loadWorkspace() {
  try {
    const saved = localStorage.getItem(storageKey);
    return saved ? decode(saved) : initial;
  } catch {
    return initial;
  }
}
export const money = (n: number) => n.toLocaleString('en-US', { style: 'currency', currency: 'USD' });
export const pct = (n: number) => (n > 0 ? '+' : '') + n.toFixed(2) + '%';
export const change = (q: Quote) => (q.price / q.previous - 1) * 100;
export const tone = (n: number) => (n < 0 ? 'negative' : n > 0 ? 'positive' : '');
export const asOf = (time: number) =>
  new Date(time * 1000).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'America/New_York',
    timeZoneName: 'short',
  });
export const shortDate = (day: number) =>
  new Date(day * 86400000).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
export function windowPoints(rows: Point[], period: Period) {
  const end = rows.at(-1)![0];
  const start =
    period === 'YTD'
      ? Date.UTC(new Date(end * 86400000).getUTCFullYear(), 0, 1) / 86400000
      : end - { '1W': 7, '1M': 30, '3M': 91, '6M': 183, '1Y': 366 }[period];
  return rows.filter(([day]) => day >= start);
}
export function summarize(portfolio: Portfolio, prices: Prices) {
  const rows = portfolio.holdings.map((h, i) => {
    const q = prices[h.symbol];
    const mark = q?.price ?? h.mark;
    const value = mark === undefined ? undefined : mark * h.shares;
    const basis = h.shares * h.cost;
    return {
      ...h,
      mark,
      value,
      basis,
      profit: value === undefined ? undefined : value - basis,
      color: colors[i % colors.length],
    };
  });
  const missing = rows.filter((h) => h.value === undefined).length;
  const value = portfolio.cash + rows.reduce((sum, h) => sum + (h.value ?? 0), 0);
  const cost = rows.reduce((sum, h) => sum + h.basis, 0);
  const gain = value - portfolio.cash - cost;
  const income = portfolio.income.reduce((sum, row) => sum + row.amount, 0);
  return { rows, missing, value, cost, gain, income };
}
export function download(name: string, content: string, type: string) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([content], { type }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 2000);
}
