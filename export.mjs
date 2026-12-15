import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const url = 'https://steam-player-count.gl-ghua.workers.dev/v1/daily?days=366';
const response = await fetch(url, { signal: AbortSignal.timeout(30000) });
if (!response.ok) throw new Error('Daily API HTTP ' + response.status);
const { rows } = await response.json();
if (!rows?.length) throw new Error('Empty daily response');

const file = new URL('./data/daily-peaks.csv', import.meta.url);
const header = 'date_utc,peak_players,samples,coverage';
const days = new Map();
if (existsSync(file)) {
  const [columns, ...lines] = readFileSync(file, 'utf8').trim().split(/\r?\n/);
  if (columns !== header) throw new Error('Unexpected CSV header');
  for (const line of lines) days.set(line.split(',')[0], line);
}

const today = new Date().toISOString().slice(0, 10);
for (const { date, peak, samples } of rows) {
  if (!/^\d{4}-\d\d-\d\d$/.test(date) || !Number.isSafeInteger(peak) || peak < 0 ||
      !Number.isInteger(samples) || samples < 1 || samples > 96) {
    throw new Error('Invalid daily observation');
  }
  if (date >= today) continue;
  const previous = days.get(date);
  if (previous && Number(previous.split(',')[2]) > samples) throw new Error('Coverage dropped on ' + date);
  days.set(date, [date, peak, samples, samples === 96 ? 'full' : 'partial'].join(','));
}
writeFileSync(file, [header, ...Array.from(days.values()).sort()].join('\n') + '\n');
