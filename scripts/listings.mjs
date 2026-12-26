import { mkdir, writeFile } from 'node:fs/promises';

const files = [
  { name: 'nasdaqlisted.txt', exchange: 'NASDAQ', test: 3, etf: 6 },
  { name: 'otherlisted.txt', test: 6, etf: 4 },
];
const exchanges = { A: 'AMEX', N: 'NYSE', P: 'AMEX', Z: 'CBOE', V: 'IEX', X: 'NASDAQ' };
const groups = await Promise.all(
  files.map(async (file) => {
    const response = await fetch('https://www.nasdaqtrader.com/dynamic/SymDir/' + file.name, {
      signal: AbortSignal.timeout(25000),
    });
    if (!response.ok) throw new Error('Could not download ' + file.name);
    return (await response.text())
      .split(/\r?\n/)
      .slice(1)
      .map((line) => line.split('|'))
      .filter((row) => row[file.test] === 'N' && /^[A-Z0-9][A-Z0-9.\-]{0,14}$/.test(row[0]))
      .map((row) => [
        row[0],
        row[1].trim(),
        file.exchange ?? exchanges[row[2]] ?? row[2],
        row[file.etf] === 'Y' ? 'ETF' : 'Listing',
      ]);
  }),
);
const listings = groups.flat();
if (listings.length < 1000) throw new Error('Stock directory was incomplete');
await mkdir('public', { recursive: true });
await writeFile('public/listings.json', JSON.stringify(listings));
console.log('Loaded ' + listings.length + ' U.S. listings');
