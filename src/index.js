const INTERVAL = 15 * 60 * 1000;
const HOUR = 60 * 60 * 1000;
const STEAM_URL = 'https://api.steampowered.com/ISteamUserStats/GetNumberOfCurrentPlayers/v1/?appid=4150720';

async function collect(env) {
  const response = await fetch(STEAM_URL, { signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw new Error('Steam HTTP ' + response.status);
  const { response: reading } = await response.json();
  const players = reading?.player_count;
  if (reading?.result !== 1 || !Number.isSafeInteger(players) || players < 0) {
    throw new Error('Invalid Steam response');
  }
  const at = Date.now();
  const bucket = Math.floor(at / INTERVAL);
  await env.STEAM_DB.prepare(
    'INSERT INTO samples VALUES (?, ?, ?) ON CONFLICT(bucket) DO NOTHING'
  ).bind(bucket, at, players).run();
  return env.STEAM_DB.prepare(
    'SELECT sampled_at AS at, players FROM samples WHERE bucket = ?'
  ).bind(bucket).first();
}

function point(row) {
  return { at: new Date(row.at).toISOString(), players: row.players };
}

function limit(value, fallback, max) {
  const number = Number(value);
  return Number.isInteger(number) && number > 0 ? Math.min(number, max) : fallback;
}

export default {
  async scheduled(event, env) {
    await collect(env);
  },
  async fetch(request, env) {
    const url = new URL(request.url);
    const headers = {
      'X-Robots-Tag': 'noindex',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
    };
    const json = (body, status = 200, cached = false) => Response.json(body, {
      status,
      headers: { ...headers, 'Cache-Control': cached ? 'public, max-age=60' : 'no-store' },
    });
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    try {
      const db = env.STEAM_DB;
      if (request.method !== 'GET') return json({ error: 'method_not_allowed' }, 405);
      if (url.pathname === '/v1/current') {
        const [latest, day] = await db.batch([
          db.prepare('SELECT sampled_at AS at, players FROM samples ORDER BY bucket DESC LIMIT 1'),
          db.prepare('SELECT MAX(players) AS peak24h, MIN(players) AS low24h, COUNT(*) AS samples24h FROM samples WHERE sampled_at >= ?').bind(Date.now() - 24 * HOUR),
        ]);
        return json({ latest: latest.results[0] ? point(latest.results[0]) : null, ...day.results[0] }, 200, true);
      }
      if (url.pathname === '/v1/history') {
        const hours = limit(url.searchParams.get('hours'), 72, 744);
        const { results } = await db.prepare('SELECT sampled_at AS at, players FROM samples WHERE sampled_at >= ? ORDER BY sampled_at').bind(Date.now() - hours * HOUR).all();
        return json({ hours, points: results.map(point) }, 200, true);
      }
      if (url.pathname === '/v1/daily') {
        const days = limit(url.searchParams.get('days'), 14, 366);
        const since = (Math.floor(Date.now() / (24 * HOUR)) - days + 1) * 24 * HOUR;
        const { results } = await db.prepare(
          "SELECT date(sampled_at / 1000, 'unixepoch') AS date, MAX(players) AS peak, MIN(players) AS low, AVG(players) AS average, COUNT(*) AS samples FROM samples WHERE sampled_at >= ? GROUP BY date ORDER BY date"
        ).bind(since).all();
        return json({ days, rows: results }, 200, true);
      }
      if (url.pathname === '/v1/health') {
        const [latest, totals] = await db.batch([
          db.prepare('SELECT sampled_at AS at, players FROM samples ORDER BY bucket DESC LIMIT 1'),
          db.prepare('SELECT COUNT(*) AS samples FROM samples'),
        ]);
        const row = latest.results[0];
        const ok = Boolean(row && Date.now() - row.at < 2 * INTERVAL);
        return json({ ok, latest: row ? point(row) : null, samples: totals.results[0].samples }, ok ? 200 : 503);
      }
      return json({ error: 'not_found' }, 404);
    } catch (error) {
      console.error(error);
      return json({ error: 'service_unavailable' }, 503);
    }
  },
};


