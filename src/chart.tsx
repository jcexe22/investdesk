import { useEffect, useRef, useState } from 'react';
import { asOf, money, pct, periods, shortDate, tone, windowPoints } from './model';
import type { Period, Point, Prices, Portfolio } from './model';
import { Star, ArrowUpRight, ArrowDownRight } from 'lucide-react';

export function Spark({ points, up }: { points: Point[]; up: boolean }) {
  const values = points.slice(-22).map((p) => p[1]);
  const low = Math.min(...values),
    span = Math.max(...values) - low || 1;
  return (
    <svg className="spark" viewBox="0 0 66 27" aria-hidden="true">
      <polyline
        points={values
          .map((v, i) => [(i * 65) / (values.length - 1), 24 - ((v - low) * 21) / span].join(','))
          .join(' ')}
        stroke={up ? '#059472' : '#d04752'}
        strokeWidth="1.5"
        strokeLinejoin="round"
        fill="none"
      />
    </svg>
  );
}

function Graph({ points, other, label }: { points: Point[]; other?: Point[]; label: string }) {
  const [hover, setHover] = useState<number>();
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  useEffect(() => {
    const resize = new ResizeObserver(([entry]) => setWidth(Math.max(250, entry.contentRect.width)));
    resize.observe(box.current!);
    return () => resize.disconnect();
  }, []);
  const normalized = (series: Point[]) =>
    series.map(([day, v]) => [day, (v / series[0][1] - 1) * 100] as Point);
  const primary = other ? normalized(points) : points;
  const compare = other ? normalized(other) : [];
  const values = [...primary, ...compare].map((p) => p[1]);
  const min = Math.min(...values),
    max = Math.max(...values);
  const pad = (max - min) * 0.09 || 1;
  const left = 5,
    right = width - 65,
    top = 10,
    bottom = 246;
  const x = (i: number) => left + (i * (right - left)) / Math.max(1, points.length - 1);
  const y = (v: number) => top + ((max + pad - v) * (bottom - top)) / (max - min + pad * 2);
  const indices = new Map(points.map(([day], i) => [day, i]));
  const path = (series: Point[]) =>
    series.map(([day, v], i) => (i ? 'L' : 'M') + x(indices.get(day)!) + ' ' + y(v)).join(' ');
  const index = Math.min(hover ?? points.length - 1, points.length - 1);
  const col = x(index),
    row = y(primary[index][1]);
  const second = compare.find((p) => p[0] === points[index][0]);
  const count = width < 410 ? 3 : 5;
  return (
    <div
      className="graph"
      ref={box}
      tabIndex={0}
      aria-label="Price history. Use the left and right arrows to inspect dates."
      onPointerMove={(e) =>
        setHover(
          Math.max(
            0,
            Math.round(
              ((e.clientX - e.currentTarget.getBoundingClientRect().left - left) / (right - left)) *
                (points.length - 1),
            ),
          ),
        )
      }
      onPointerLeave={() => setHover(undefined)}
      onBlur={() => setHover(undefined)}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
          e.preventDefault();
          setHover(Math.max(0, Math.min(points.length - 1, index + (e.key === 'ArrowLeft' ? -1 : 1))));
        }
      }}
    >
      <svg width="100%" height="277">
        <defs>
          <linearGradient id="shade" x1="0" x2="0" y1="0" y2="1">
            <stop stopColor="#3778ff" stopOpacity=".21" />
            <stop offset="1" stopColor="#3778ff" stopOpacity=".012" />
          </linearGradient>
        </defs>
        {[0, 0.25, 0.5, 0.75, 1].map((t) => {
          const val = min - pad + t * (max - min + 2 * pad);
          return (
            <g key={t}>
              <line
                x1={left}
                x2={right}
                y1={y(val)}
                y2={y(val)}
                stroke="#e6ebf2"
                strokeDasharray="3 3"
              />
              <text x={width - 2} y={y(val) + 4} textAnchor="end">
                {other ? val.toFixed(1) + '%' : val.toFixed(2)}
              </text>
            </g>
          );
        })}
        <path
          d={
            path(primary) +
            ' L' +
            x(points.length - 1) +
            ' ' +
            bottom +
            ' L' +
            left +
            ' ' +
            bottom +
            ' Z'
          }
          fill="url(#shade)"
        />
        {compare.length > 0 && (
          <path d={path(compare)} fill="none" stroke="#ac66ce" strokeWidth="1.8" strokeDasharray="5 3" />
        )}
        <path
          d={path(primary)}
          stroke="#2162da"
          strokeLinejoin="round"
          strokeLinecap="round"
          strokeWidth="2.4"
          fill="none"
        />
        {Array.from({ length: count }, (_, i) => {
          const j = Math.round((i * (points.length - 1)) / (count - 1));
          return (
            <text
              key={i}
              x={x(j)}
              y="271"
              textAnchor={i === 0 ? 'start' : i === count - 1 ? 'end' : 'middle'}
            >
              {shortDate(points[j][0])}
            </text>
          );
        })}
        {hover !== undefined && (
          <line x1={col} x2={col} y1={top} y2={bottom} stroke="#8393ad" strokeDasharray="3 3" />
        )}
        <circle cx={col} cy={row} r="5" fill="#2261d9" stroke="white" strokeWidth="2" />
      </svg>
      {hover !== undefined && (
        <div
          className="tooltip"
          style={{
            left: Math.max(0, Math.min(width - 150, col + 12)),
            top: row > 125 ? row - 93 : row + 13,
          }}
        >
          {shortDate(points[index][0])}
          <b>{money(points[index][1])}</b>
          {second && (
            <span>
              {label} {pct(second[1])}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

export function PortfolioGraph({
  portfolio,
  prices,
  period,
  choose,
}: {
  portfolio: Portfolio;
  prices: Prices;
  period: Period;
  choose: (period: Period) => void;
}) {
  const series = portfolio.holdings.map((h) => {
    const bars = prices[h.symbol]?.bars ?? [];
    return new Map(bars.map(([date, price]) => [date, price * h.shares]));
  });
  const days = series.length
    ? [...series[0].keys()].filter((day) => series.every((row) => row.has(day)))
    : [];
  if (days.length < 2)
    return (
      <p>
        Portfolio history needs at least two shared dates for every holding. Add holdings with stored
        history or use a symbol chart.
      </p>
    );
  const totals = days.map(
    (day) => [day, series.reduce((sum, row) => sum + row.get(day)!, portfolio.cash)] as Point,
  );
  const points = windowPoints(totals, period);
  const last = points.at(-1)![1];
  const delta = (last / points[0][1] - 1) * 100;
  return (
    <>
      <h2>Current holdings over time</h2>
      <div className="priceLine">
        <strong>{money(last)}</strong>
        <span className={tone(delta)}>
          {pct(delta)} · {period}
        </span>
      </div>
      <p>
        Historical prices applied to today's share counts and cash. This estimate excludes deposits,
        sales and dividends.
      </p>
      <div className="periods">
        {periods.map((p) => (
          <button key={p} aria-pressed={period === p} onClick={() => choose(p)}>
            {p}
          </button>
        ))}
      </div>
      <Graph points={points} label="Portfolio" />
    </>
  );
}

export function History({
  prices,
  symbol,
  period,
  benchmark,
  update,
  watched,
  toggle,
}: {
  prices: Prices;
  symbol: string;
  period: Period;
  benchmark: string;
  watched: boolean;
  toggle: () => void;
  update: (value: { period?: Period; benchmark?: string }) => void;
}) {
  const q = prices[symbol];
  const points = windowPoints(q.bars, period);
  const delta = q.price - points[0][1];
  const Arrow = delta >= 0 ? ArrowUpRight : ArrowDownRight;
  const days = new Set(points.map((p) => p[0]));
  const other = benchmark !== symbol ? prices[benchmark]?.bars.filter(([d]) => days.has(d)) : undefined;
  return (
    <>
      <div className="spread">
        <div className="inline">
          <h2>{symbol}</h2>
          <span className="muted">{q.name}</span>
        </div>
        <button
          className="icon"
          onClick={toggle}
          aria-label={watched ? 'Remove from watchlist' : 'Add to watchlist'}
        >
          <Star size={18} color="#cd8b12" fill={watched ? '#ffbf38' : 'none'} />
        </button>
      </div>
      <div className="priceLine">
        <strong>{money(q.price)}</strong>
        <span className={tone(delta)}>
          <Arrow size={16} />
          {pct((delta / points[0][1]) * 100)} <small>{period}</small>
        </span>
      </div>
      <small>
        {q.stream ? 'Last streamed trade' : 'Snapshot'} · {asOf(q.time)}
      </small>
      <div className="tools spread">
        <div className="periods">
          {periods.map((p) => (
            <button key={p} aria-pressed={period === p} onClick={() => update({ period: p })}>
              {p}
            </button>
          ))}
        </div>
        <select
          aria-label="Compare price performance"
          value={benchmark === symbol ? '' : benchmark}
          onChange={(e) => update({ benchmark: e.target.value })}
        >
          <option value="">+ Compare</option>
          {Object.keys(prices)
            .filter((s) => s !== symbol)
            .sort()
            .map((s) => (
              <option key={s}>{s}</option>
            ))}
        </select>
      </div>
      {other?.length ? (
        <div className="key">
          <span>● {symbol}</span>
          <span>● {benchmark}</span> Price change
        </div>
      ) : null}
      <Graph points={points} other={other?.length ? other : undefined} label={benchmark} />
      <div className="facts">
        {[
          ['Previous close', money(q.previous)],
          ['52W low', q.low ? money(q.low) : '—'],
          ['52W high', q.high ? money(q.high) : '—'],
          ['Volume', q.volume?.toLocaleString() ?? '—'],
        ].map(([k, v]) => (
          <div key={k}>
            <small>{k}</small>
            <b>{v}</b>
          </div>
        ))}
      </div>
    </>
  );
}
