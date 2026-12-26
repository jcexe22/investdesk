import { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  Activity,
  ArrowDownToLine,
  ArrowUpFromLine,
  ChartNoAxesCombined,
  Check,
  ChevronDown,
  Database,
  Edit3,
  FileDown,
  Plus,
  Radio,
  Star,
  X,
} from 'lucide-react';
import '@fontsource-variable/inter';
import './style.css';
import {
  asOf,
  change,
  decode,
  download,
  loadWorkspace,
  money,
  pct,
  storageKey,
  summarize,
  tone,
} from './model';
import type { Holding, Listing, Portfolio, Workspace } from './model';
import { History, Spark, PortfolioGraph } from './chart';
import { Lookup, Research, Screener } from './research';
import { useMarket } from './feed';

function App() {
  const [data, setData] = useState(loadWorkspace);
  const [tab, setTab] = useState('Overview');
  const [view, setView] = useState('History');
  const [modal, setModal] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  const [warning, setWarning] = useState('');
  const [problem, setProblem] = useState('');
  const [backup, setBackup] = useState<Workspace>();
  const [editing, setEditing] = useState<Holding>();
  const { symbol, watch, portfolios, current, period, benchmark } = data;
  const portfolio = portfolios[current];
  const feed = useMarket(
    [symbol, ...portfolio.holdings.map((h) => h.symbol), ...watch, benchmark].filter(Boolean),
  );
  const { prices, directory } = feed;
  const quote = prices[symbol];
  const summary = summarize(portfolio, prices);
  const { rows, missing, value, gain, cost, income } = summary;
  const saved = watch.includes(symbol);
  const listings = useMemo(() => {
    const map = new Map(directory.map((row) => [row[0], row]));
    for (const [key, q] of Object.entries(prices)) {
      if (!map.has(key)) map.set(key, [key, q.name, 'NASDAQ', 'Listing']);
    }
    return [...map.values()].sort((a, b) => Number(!!prices[b[0]]) - Number(!!prices[a[0]]));
  }, [directory, prices]);
  const listing = listings.find((row) => row[0] === symbol);
  const [filter, setFilter] = useState('');
  const allocation = [
    ...rows.map((h) => ({ symbol: h.symbol, value: h.value ?? 0, color: h.color })),
    { symbol: 'Cash', value: portfolio.cash, color: '#a4b3ca' },
  ].filter((item) => item.value > 0);
  let angle = 0;
  const slices = allocation.map((item) => {
    const start = angle;
    angle += (item.value / value) * 360;
    return item.color + ' ' + start + 'deg ' + angle + 'deg';
  });
  function persist(changes: Partial<Workspace>) {
    const next = { ...data, ...changes };
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
      setWarning('');
    } catch {
      setWarning('Storage unavailable. Download a backup before closing this page.');
    }
    setData(next);
  }
  useEffect(() => {
    const sync = (e: StorageEvent) => {
      if (e.key === storageKey && e.newValue) {
        try {
          setData(decode(e.newValue));
        } catch {
          setWarning('The latest browser save could not be read.');
        }
      }
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);
  function update(changes: Partial<Portfolio>) {
    persist({ portfolios: portfolios.map((p, i) => (i === current ? { ...p, ...changes } : p)) });
  }
  function open(type: string, holding?: Holding) {
    setEditing(holding);
    setProblem('');
    setBackup(undefined);
    setModal(type);
    dialog.current?.showModal();
  }
  function close() {
    dialog.current?.close();
    setModal('');
  }
  function select(s: string) {
    persist({ symbol: s, benchmark: s === benchmark ? '' : benchmark });
    setTab('Overview');
    setView('History');
  }
  function toggleWatch() {
    persist({ watch: saved ? watch.filter((s) => s !== symbol) : [...watch, symbol] });
  }
  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const field = (name: string) => String(fields.get(name) ?? '').trim();
    const s = field('symbol').toUpperCase();
    if (
      ['Holding', 'Dividend'].includes(modal) &&
      !listings.some((row) => row[0] === s) &&
      !rows.some((h) => h.symbol === s)
    ) {
      setProblem('Enter a listed US symbol. Use the search box to find one.');
      return;
    }
    if (modal === 'Holding') {
      const h = {
        symbol: s,
        shares: Number(field('shares')),
        cost: Number(field('cost')),
        mark: field('mark') ? Number(field('mark')) : undefined,
      };
      if (!editing && rows.some((row) => row.symbol === s)) {
        setProblem('This holding already exists. Use the pencil beside its row to edit it.');
        return;
      }
      if (variablesTooLarge(h)) {
        setProblem('Check the holding value and share count.');
        return;
      }
      update({
        holdings: editing
          ? portfolio.holdings.map((item) => (item.symbol === s ? h : item))
          : [...portfolio.holdings, h],
      });
    }
    if (modal === 'Cash') update({ cash: Number(field('amount')) });
    if (modal === 'Dividend')
      update({
        income: [
          { symbol: s, amount: Number(field('amount')), date: field('date'), id: crypto.randomUUID() },
          ...portfolio.income,
        ],
      });
    if (modal === 'Portfolio') {
      const name = field('name');
      if (!name || portfolios.some((p) => p.name.toLowerCase() === name.toLowerCase())) {
        setProblem('Choose a unique portfolio name.');
        return;
      }
      persist({
        portfolios: [...portfolios, { name, holdings: [], cash: 0, income: [] }],
        current: portfolios.length,
      });
    }
    close();
  }
  const historyReady = quote?.bars.length >= 2;
  const nav = ['Overview', 'Screener', 'Dividends', 'Notes'];
  const noteKeys = Object.keys(data.notes).filter((s) => data.notes[s].trim());
  const snapshotLabels = Object.values(prices)
    .filter((q) => !q.stream)
    .map((q) => q.time);
  return (
    <>
      <header>
        <div className="wrap bar">
          <div className="logo">
            <span>
              <ChartNoAxesCombined size={22} />
            </span>
            Investdesk
          </div>
          <nav>
            {nav.map((section) => (
              <button key={section} aria-pressed={section === tab} onClick={() => setTab(section)}>
                {section}
              </button>
            ))}
          </nav>
          <div className="end">
            <button onClick={() => open('Market data')}>
              <Radio size={16} />
              {feed.enabled ? 'Feed on' : 'Market data'}
            </button>
            <button
              aria-label="Saved data and backups"
              title="Saved data and backups"
              onClick={() => open('Saved data')}
            >
              <Database size={17} />
            </button>
          </div>
        </div>
      </header>
      <main className="wrap">
        <div className="toolbar spread">
          <div className="inline">
            <h1>{tab === 'Overview' ? 'Portfolio' : tab}</h1>
            <div className="account">
              <select
                aria-label="Active portfolio"
                value={current}
                onChange={(e) =>
                  e.target.value === 'new'
                    ? open('Portfolio')
                    : persist({ current: Number(e.target.value) })
                }
              >
                {portfolios.map((p, i) => (
                  <option key={i} value={i}>
                    {p.name}
                  </option>
                ))}
                <option value="new">+ New portfolio</option>
              </select>
              <ChevronDown size={14} />
            </div>
          </div>
          <Lookup items={listings} onSelect={select} />
        </div>
        {(warning || feed.error || feed.status) && (
          <p className="notice" role="status">
            {[warning, feed.error, feed.status].filter(Boolean).join(' · ')}
          </p>
        )}
        {tab === 'Overview' && (
          <>
            <section className="panel metrics">
              <div>
                <small>{missing ? 'Priced value' : 'Portfolio value'}</small>
                <strong>{money(value)}</strong>
              </div>
              <div>
                <small>Unrealized gain</small>
                <strong className={tone(missing ? 0 : gain)}>
                  {missing ? '—' : money(gain)}{' '}
                  {!missing && cost > 0 && <em>{pct((gain / cost) * 100)}</em>}
                </strong>
              </div>
              <div>
                <small>
                  Cash balance{' '}
                  <button aria-label="Edit cash" onClick={() => open('Cash')}>
                    <Edit3 size={13} />
                  </button>
                </small>
                <strong>{money(portfolio.cash)}</strong>
              </div>
              <div>
                <small>Dividends recorded</small>
                <strong>{money(income)}</strong>
              </div>
            </section>
            {!!missing && (
              <p className="notice">
                {missing} unpriced holdings excluded. Add a price in Holdings to include them.
              </p>
            )}
            <div className="layout">
              <section className="panel watch">
                <div className="spread">
                  <h2>Watchlist</h2>
                  <button
                    className="icon"
                    aria-label="Find a symbol"
                    onClick={() => document.querySelector<HTMLInputElement>('.lookup input')?.focus()}
                  >
                    <Plus size={18} />
                  </button>
                </div>
                <div className="watchrows">
                  {watch.map((s) => {
                    const q = prices[s];
                    return (
                      <button
                        key={s}
                        className="watchrow"
                        aria-pressed={symbol === s}
                        onClick={() => select(s)}
                        title={q ? asOf(q.time) : 'Open chart'}
                      >
                        <span>
                          <b>{s}</b>
                          <small>{q?.name ?? listings.find((row) => row[0] === s)?.[1]}</small>
                        </span>
                        {q?.bars.length > 1 ? (
                          <Spark
                            points={q.bars}
                            up={q.price >= q.bars[Math.max(0, q.bars.length - 22)][1]}
                          />
                        ) : (
                          <span />
                        )}
                        <span className="num">
                          <b>{q ? money(q.price) : '—'}</b>
                          {q?.previous ? (
                            <small className={tone(change(q))}>{pct(change(q))}</small>
                          ) : (
                            <small>Chart</small>
                          )}
                        </span>
                      </button>
                    );
                  })}
                  {!watch.length && <p>Use the star on a chart to save a symbol.</p>}
                </div>
                <button className="more" onClick={() => setTab('Screener')}>
                  Browse all listings →
                </button>
              </section>
              <section className="panel center">
                <div className="subnav">
                  {['History', 'Portfolio', 'Chart', 'Financials', 'News'].map((v) => (
                    <button key={v} aria-pressed={view === v} onClick={() => setView(v)}>
                      {v}
                    </button>
                  ))}
                </div>
                <div className="pad">
                  {view === 'Portfolio' ? (
                    <PortfolioGraph
                      portfolio={portfolio}
                      prices={prices}
                      period={period}
                      choose={(p) => persist({ period: p })}
                    />
                  ) : view === 'History' && historyReady ? (
                    <History
                      {...{
                        symbol,
                        prices,
                        period,
                        benchmark,
                        update: persist,
                        watched: saved,
                        toggle: toggleWatch,
                      }}
                    />
                  ) : listing ? (
                    <>
                      <button className="saveStar" onClick={toggleWatch}>
                        <Star size={16} fill={saved ? '#ffbf38' : 'none'} />
                        {saved ? 'Saved' : 'Watch'}
                      </button>
                      <Research row={listing} view={view} />
                    </>
                  ) : (
                    <p>{feed.error || 'Loading market history…'}</p>
                  )}
                </div>
              </section>
              <section className="panel pad allocation">
                <div className="spread">
                  <h2>Allocation</h2>
                  <small>USD</small>
                </div>
                <div
                  className="ring"
                  style={{ background: value ? 'conic-gradient(' + slices.join(',') + ')' : '#e6ecf4' }}
                >
                  <div>
                    <strong>{rows.length}</strong>
                    <small>Holdings</small>
                  </div>
                </div>
                {allocation.map((item) => (
                  <div className="spread legend" key={item.symbol}>
                    <span>
                      <i style={{ background: item.color }} />
                      {item.symbol}
                    </span>
                    <b>{((100 * item.value) / value).toFixed(1)}%</b>
                  </div>
                ))}
                <button className="primary" onClick={() => open('Holding')}>
                  <Plus size={16} />
                  Add holding
                </button>
              </section>
            </div>
            <section className="panel pad holdings">
              <div className="spread">
                <h2>
                  Holdings <small>{rows.length}</small>
                </h2>
                <button
                  className="outline"
                  disabled={!rows.length}
                  onClick={() =>
                    download(
                      'holdings.csv',
                      [
                        'Symbol,Shares,Average cost,Price,Market value,Unrealized gain',
                        ...rows.map((h) =>
                          [
                            h.symbol,
                            h.shares,
                            h.cost,
                            h.mark,
                            h.value?.toFixed(2),
                            h.profit?.toFixed(2),
                          ].join(','),
                        ),
                      ].join('\n'),
                      'text/csv',
                    )
                  }
                >
                  <FileDown size={15} />
                  Export CSV
                </button>
              </div>
              {rows.length ? (
                <div className="scroll">
                  <table>
                    <thead>
                      <tr>
                        {[
                          'Symbol',
                          'Shares',
                          'Avg. cost',
                          'Price',
                          'Market value',
                          'Gain / loss',
                          'Return',
                          'Price source',
                          '',
                        ].map((h) => (
                          <th key={h}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((h) => (
                        <tr key={h.symbol}>
                          <td>
                            <button className="link" onClick={() => select(h.symbol)}>
                              <i style={{ background: h.color }} />
                              {h.symbol}
                            </button>
                          </td>
                          <td>{h.shares}</td>
                          <td>{money(h.cost)}</td>
                          <td>{h.mark === undefined ? '—' : money(h.mark)}</td>
                          <td>{h.value === undefined ? '—' : money(h.value)}</td>
                          <td className={tone(h.profit ?? 0)}>
                            {h.profit === undefined ? '—' : money(h.profit)}
                          </td>
                          <td className={tone(h.profit ?? 0)}>
                            {h.profit === undefined || !h.basis ? '—' : pct((h.profit / h.basis) * 100)}
                          </td>
                          <td>
                            <small>
                              {prices[h.symbol]
                                ? asOf(prices[h.symbol].time)
                                : h.mark
                                  ? 'Manual'
                                  : 'Missing'}
                            </small>
                          </td>
                          <td>
                            <button
                              aria-label={'Edit ' + h.symbol}
                              onClick={() =>
                                open(
                                  'Holding',
                                  portfolio.holdings.find((item) => item.symbol === h.symbol),
                                )
                              }
                            >
                              <Edit3 size={15} />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p>Add a holding to track its value and weight.</p>
              )}
            </section>
          </>
        )}
        {tab === 'Screener' && <Screener rows={listings} prices={prices} select={select} />}
        {tab === 'Dividends' && (
          <div className="split">
            <section className="panel pad">
              <div className="spread">
                <h2>Income recorded</h2>
                <button className="outline" onClick={() => open('Dividend')}>
                  <Plus size={16} />
                  Record dividend
                </button>
              </div>
              <h1>{money(income)}</h1>
              <p>Payments logged for {portfolio.name}. Cash is tracked separately.</p>
              {portfolio.income.map((item) => (
                <div className="entry" key={item.id}>
                  <b>{item.symbol}</b>
                  <span>{item.date}</span>
                  <span>{money(item.amount)}</span>
                  <button
                    aria-label="Remove payment"
                    onClick={() => {
                      if (confirm('Remove this payment from the income record?'))
                        update({ income: portfolio.income.filter((i) => i.id !== item.id) });
                    }}
                  >
                    <X size={16} />
                  </button>
                </div>
              ))}
            </section>
            <section className="panel pad">
              <h2>Dividend history</h2>
              <p>Reported distributions per share over the past year for priced holdings.</p>
              {rows
                .flatMap((h) =>
                  (prices[h.symbol]?.dividends ?? []).map(([date, amount]) => ({
                    s: h.symbol,
                    date,
                    amount,
                  })),
                )
                .sort((a, b) => b.date - a.date)
                .map((row) => (
                  <div key={row.s + row.date} className="entry">
                    <b>{row.s}</b>
                    <span>{new Date(row.date * 1000).toISOString().slice(0, 10)}</span>
                    <span>${row.amount.toFixed(4)}</span>
                  </div>
                ))}
            </section>
          </div>
        )}
        {tab === 'Notes' && (
          <div className="split">
            <section className="panel pad">
              <h2>Research notes</h2>
              <input
                className="wide"
                aria-label="Search notes"
                placeholder="Search notes"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              />
              {noteKeys
                .filter((s) => (s + ' ' + data.notes[s]).toLowerCase().includes(filter.toLowerCase()))
                .map((s) => (
                  <button className="note" key={s} onClick={() => persist({ symbol: s })}>
                    <b>{s}</b>
                    <span>{data.notes[s].slice(0, 80)}</span>
                  </button>
                ))}
              {!noteKeys.length && <p>Choose a symbol in Overview to start a note.</p>}
            </section>
            <section className="panel pad">
              <div className="spread">
                <h2>{symbol}</h2>
                <small>
                  <Check size={13} /> {warning ? 'In memory' : 'Autosave on'}
                </small>
              </div>
              <textarea
                rows={14}
                aria-label="Research note"
                value={data.notes[symbol] ?? ''}
                placeholder="Record a question, a source, or a company update…"
                onChange={(e) => persist({ notes: { ...data.notes, [symbol]: e.target.value } })}
              />
            </section>
          </div>
        )}
        <footer className="spread">
          <span>
            US listings · Nasdaq Trader &nbsp; / &nbsp; Snapshots · Yahoo Finance{' '}
            {snapshotLabels.length ? 'through ' + asOf(Math.max(...snapshotLabels)) : ''}
          </span>
          <button onClick={() => open('Saved data')}>
            <Database size={13} />
            {warning ? 'Storage issue' : 'Saved in this browser'}
          </button>
        </footer>
      </main>
      <dialog ref={dialog} onCancel={() => setModal('')} aria-labelledby="dialog-title">
        <div className="spread">
          <h2 id="dialog-title">{modal}</h2>
          <button aria-label="Close" onClick={close}>
            <X size={18} />
          </button>
        </div>
        {modal === 'Market data' ? (
          <>
            <p>
              Displayed snapshots can be delayed. Chart, news and financial widgets use TradingView’s own
              feeds.
            </p>
            <p>
              The local Massive feed streams the selected US symbol, holdings and watchlist, up to 50
              symbols. New trades update prices as they arrive.
            </p>
            <a href="https://github.com/jcexe22/investdesk#market-data" target="_blank" rel="noreferrer">
              Local feed setup
            </a>
            <button
              className="primary"
              onClick={() => {
                feed.toggle();
                close();
              }}
            >
              <Activity size={16} />
              {feed.enabled ? 'Disconnect' : 'Connect local feed'}
            </button>
          </>
        ) : modal === 'Saved data' ? (
          <>
            <p>
              Your portfolios, watchlist, notes and chart preferences are stored in this browser. Use a
              backup to move them to another device.
            </p>
            <button
              className="outline"
              onClick={() =>
                download('investdesk.json', JSON.stringify(data, null, 2), 'application/json')
              }
            >
              <ArrowDownToLine size={15} />
              Download backup
            </button>
            <label>
              Restore a backup
              <input
                type="file"
                accept=".json"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  setBackup(undefined);
                  setProblem('');
                  if (file)
                    try {
                      setBackup(decode(await file.text()));
                    } catch {
                      setProblem('Select a valid Investdesk backup.');
                    }
                }}
              />
            </label>
            {backup && (
              <button
                className="primary"
                onClick={() => {
                  persist(backup);
                  close();
                }}
              >
                <ArrowUpFromLine size={15} />
                Replace workspace with {backup.portfolios.length} portfolios
              </button>
            )}
          </>
        ) : (
          modal && (
            <form key={modal} onSubmit={submit}>
              {modal === 'Portfolio' && (
                <label>
                  Portfolio name
                  <input name="name" required maxLength={32} />
                </label>
              )}
              {['Holding', 'Dividend'].includes(modal) && (
                <label>
                  US symbol
                  <input
                    name="symbol"
                    defaultValue={editing?.symbol ?? symbol}
                    readOnly={!!editing}
                    required
                  />
                </label>
              )}
              {modal === 'Holding' && (
                <>
                  <label>
                    Shares
                    <input
                      name="shares"
                      type="number"
                      min=".000001"
                      step="any"
                      required
                      defaultValue={editing?.shares}
                    />
                  </label>
                  <label>
                    Average cost per share · USD
                    <input
                      name="cost"
                      type="number"
                      min="0"
                      step="any"
                      required
                      defaultValue={editing?.cost}
                    />
                  </label>
                  <label>
                    Fallback price · USD
                    <input
                      name="mark"
                      type="number"
                      min=".0001"
                      step="any"
                      placeholder="Optional"
                      defaultValue={editing?.mark}
                    />
                  </label>
                  <p>Used when a symbol has no stored price.</p>
                  {editing && (
                    <button
                      type="button"
                      className="negative"
                      onClick={() => {
                        if (confirm('Remove ' + editing.symbol + ' from this portfolio?')) {
                          update({
                            holdings: portfolio.holdings.filter((h) => h.symbol !== editing.symbol),
                          });
                          close();
                        }
                      }}
                    >
                      Remove holding
                    </button>
                  )}
                </>
              )}
              {modal === 'Dividend' && (
                <label>
                  Payment date
                  <input name="date" type="date" required />
                </label>
              )}
              {['Dividend', 'Cash'].includes(modal) && (
                <label>
                  Amount · USD
                  <input
                    name="amount"
                    min={modal === 'Cash' ? 0 : 0.01}
                    step=".01"
                    max="10000000000000"
                    type="number"
                    required
                    defaultValue={modal === 'Cash' ? portfolio.cash : undefined}
                  />
                </label>
              )}
              <button className="primary">Save {modal.toLowerCase()}</button>
            </form>
          )
        )}
        {problem && (
          <p role="alert" className="negative">
            {problem}
          </p>
        )}
      </dialog>
    </>
  );
}
function variablesTooLarge(h: Holding) {
  return Math.max(h.shares, h.cost, h.mark ?? 0, h.shares * h.cost) > 1e13;
}
createRoot(document.getElementById('root')!).render(<App />);
