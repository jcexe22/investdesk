# Investdesk

[Open Investdesk](https://jcexe22.github.io/investdesk/)

Investdesk is a read-only portfolio and company research dashboard for US stocks and ETFs. The opening portfolio contains illustrative holdings. Select **My portfolio** or create a new one to enter your own records.

The watchlist, notes, comparison settings, share counts, cost basis, cash and dividend log are stored in this browser. The database icon in the header opens JSON backup and restore. Holdings can also be exported to CSV. Clearing site data removes local records.

The Portfolio chart applies today's quantities and cash to historical closes on shared dates. It shows a constant-holdings estimate. Actual historical performance depends on transactions and distributions. Dividend history is per share. Received income is recorded manually.

## Market data

The directory uses [Nasdaq Trader](https://www.nasdaqtrader.com/Trader.aspx?id=SymbolDirDefs). GitHub Actions attempts to refresh one year of daily prices and dividends for 40 symbols twice an hour during the weekday update window. Snapshots come from Yahoo Finance. Each has a provider timestamp and previously saved data stays available during outages. The browser checks for newer snapshots every five minutes. Chart, Financials and News use [TradingView widgets](https://www.tradingview.com/widget-docs/), with coverage and delays determined by the provider.

An optional loopback server supports a [Massive US stock data stream](https://massive.com/docs/websocket/stocks/trades) with existing real-time data access. Set MASSIVE_API_KEY in the local .env.local file in this folder and run `npm run feed` with Node 24 or newer. Keep the key private. The server is compatible with Marketdesk and uses port 4174. Run one server at a time.

On the dashboard, select **Market data → Connect local feed**. The browser must allow access to 127.0.0.1. The stream listens for the selected symbol, portfolio holdings and watchlist, capped at 50 distinct symbols. Streamed trades update the displayed price, current daily point and portfolio totals. Historical statistics and widgets use their original data sources. A quiet or closed market can have no new trades.

## Local build

Use Node 24 or newer. After cloning, run

```sh
npm ci
node scripts/listings.mjs
npm run data
npm run dev
```

Use `npm run build` to type-check and generate the Pages site in dist. The repository includes a dated seed snapshot so a provider outage during the first build can still display historical prices.
