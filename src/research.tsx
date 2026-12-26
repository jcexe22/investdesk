import { useEffect, useRef, useState } from 'react';
import { Search, ExternalLink } from 'lucide-react';
import type { Listing, Prices } from './model';
import { asOf, change, money, pct, tone } from './model';
export function Lookup({ items, onSelect }: { items: Listing[]; onSelect: (symbol: string) => void }) {
  const [query, setQuery] = useState('');
  const [show, setShow] = useState(false);
  const term = query.trim().toUpperCase();
  const rows = items
    .filter((row) => row[0].startsWith(term) || row[1].toUpperCase().includes(term))
    .sort(
      (a, b) =>
        Number(b[0] === term) - Number(a[0] === term) ||
        Number(b[0].startsWith(term)) - Number(a[0].startsWith(term)),
    )
    .slice(0, 9);
  function choose(symbol: string) {
    onSelect(symbol);
    setShow(false);
    setQuery('');
  }
  return (
    <div
      className="lookup"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setShow(false);
      }}
    >
      <Search size={16} />
      <input
        aria-label="Search investments"
        placeholder="Search ticker or company"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setShow(true);
        }}
        onFocus={() => setShow(true)}
        onClick={() => setShow(true)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && rows.length) choose(rows[0][0]);
          if (e.key === 'Escape') setShow(false);
        }}
      />
      {show && (
        <div className="results panel">
          <small>{items.length.toLocaleString()} US listings</small>
          {rows.map(([s, name, ex]) => (
            <button key={s} onClick={() => choose(s)}>
              <b>{s}</b>
              <span>{name}</span>
              <small>{ex}</small>
            </button>
          ))}
          {!rows.length && <p>No matching listings.</p>}
        </div>
      )}
    </div>
  );
}

export function Research({ row, view }: { row: Listing; view: string }) {
  const host = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const name = row[2] + ':' + row[0];
  const type = view === 'News' ? 'timeline' : view === 'Financials' ? 'financials' : 'advanced-chart';
  useEffect(() => {
    const target = host.current!;
    const inner = document.createElement('div');
    inner.className = 'tradingview-widget-container';
    const widget = document.createElement('div');
    widget.className = 'tradingview-widget-container__widget';
    const script = document.createElement('script');
    script.src = 'https://s3.tradingview.com/external-embedding/embed-widget-' + type + '.js';
    script.async = true;
    script.textContent = JSON.stringify({
      symbol: name,
      displayMode: 'regular',
      feedMode: 'symbol',
      colorTheme: 'light',
      theme: 'light',
      width: '100%',
      height: '100%',
      autosize: true,
      locale: 'en',
      interval: 'D',
      style: '1',
      allow_symbol_change: false,
    });
    setFailed(false);
    script.onerror = () => setFailed(true);
    inner.append(widget, script);
    target.replaceChildren(inner);
    return () => {
      script.onerror = null;
      target.replaceChildren();
    };
  }, [type, name]);
  return (
    <>
      <h2>
        {row[0]} <small>{row[1]}</small>
      </h2>
      <div ref={host} className={failed ? 'collapsed' : 'embed'} />
      {failed && <p>Widget unavailable.</p>}
      <div className="spread">
        <a
          target="_blank"
          rel="noreferrer"
          href={'https://www.tradingview.com/symbols/' + row[2] + '-' + row[0] + '/'}
        >
          TradingView <ExternalLink size={12} />
        </a>
        <small>Data may be delayed</small>
      </div>
    </>
  );
}

export function Screener({
  rows,
  prices,
  select,
}: {
  rows: Listing[];
  prices: Prices;
  select: (s: string) => void;
}) {
  const [search, setSearch] = useState('');
  const [type, setType] = useState('');
  const [sort, setSort] = useState('Featured');
  const [exchange, setExchange] = useState('');
  const [limit, setLimit] = useState(30);
  const filtered = rows.filter(
    ([s, name, ex, kind]) =>
      (!type || kind === type) &&
      (!exchange || exchange === ex) &&
      (s + ' ' + name).toUpperCase().includes(search.toUpperCase()) &&
      (sort === 'Featured' || sort === 'Symbol' || prices[s]),
  );
  if (sort === 'Symbol') filtered.sort((a, b) => a[0].localeCompare(b[0]));
  if (sort === 'Price') filtered.sort((a, b) => prices[b[0]].price - prices[a[0]].price);
  if (sort === 'Change') filtered.sort((a, b) => change(prices[b[0]]) - change(prices[a[0]]));
  return (
    <section className="panel pad">
      <div className="filters">
        <input
          aria-label="Filter listings"
          placeholder="Filter by name or symbol"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select aria-label="Security type" value={type} onChange={(e) => setType(e.target.value)}>
          <option value="">All listings</option>
          <option value="ETF">ETFs</option>
          <option value="Listing">Other listings</option>
        </select>
        <select aria-label="Exchange" value={exchange} onChange={(e) => setExchange(e.target.value)}>
          <option value="">All exchanges</option>
          {[...new Set(rows.map((r) => r[2]))].sort().map((ex) => (
            <option key={ex}>{ex}</option>
          ))}
        </select>
        <select aria-label="Sort results" value={sort} onChange={(e) => setSort(e.target.value)}>
          {['Featured', 'Symbol', 'Price', 'Change'].map((v) => (
            <option key={v} value={v}>
              {v === 'Featured'
                ? 'Priced first'
                : v === 'Symbol'
                  ? 'Symbol A–Z'
                  : v + ' ↓ · priced only'}
            </option>
          ))}
        </select>
        <small>{filtered.length.toLocaleString()} results</small>
      </div>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th>Symbol</th>
              <th>Name</th>
              <th>Exchange</th>
              <th>Price</th>
              <th>Day</th>
              <th>As of</th>
            </tr>
          </thead>
          <tbody>
            {filtered.slice(0, limit).map(([s, name, exchange]) => {
              const q = prices[s];
              return (
                <tr key={s}>
                  <td>
                    <button className="link" onClick={() => select(s)}>
                      {s}
                    </button>
                  </td>
                  <td className="name">{name}</td>
                  <td>{exchange}</td>
                  <td>{q ? money(q.price) : '—'}</td>
                  <td className={q?.previous ? tone(change(q)) : ''}>
                    {q?.previous ? pct(change(q)) : '—'}
                  </td>
                  <td>{q ? asOf(q.time) : 'Chart only'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {filtered.length > limit && (
        <button className="outline" onClick={() => setLimit(limit + 30)}>
          Show 30 more
        </button>
      )}
    </section>
  );
}
