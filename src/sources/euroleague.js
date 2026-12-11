// EuroLeague ve EuroCup: resmî sitenin kullandığı veri akışı. Anahtar gerekmez, resmî bir geliştirici ürünü değildir.
import { getJson, cached, inRange, fmtTime, ageFrom } from '../util.js';

const BASE = 'https://feeds.incrowdsports.com/provider/euroleague-feeds/v2/competitions';
const season = (L) => {
  const n = new Date();
  return `${L.comp}${n.getMonth() >= 7 ? n.getFullYear() : n.getFullYear() - 1}`;
};
const root = (L) => `${BASE}/${L.comp}/seasons/${season(L)}`;

const side = (s) => ({ id: s.code, name: s.abbreviatedName || s.name, logo: s.imageUrls?.crest || '', score: s.score ?? '' });

function mapGame(g, L) {
  const date = new Date(g.date);
  const state = g.status === 'result' ? 'post' : g.status === 'confirmed' || g.status === 'provisional' ? 'pre' : 'live';
  let statusText = fmtTime(date);
  if (state === 'post') statusText = 'Bitti';
  if (state === 'live') statusText = g.quarter ? `${g.quarter}. çeyrek` : 'Canlı';
  const home = side(g.home);
  const away = side(g.away);
  if (state === 'pre') { home.score = ''; away.score = ''; }
  return { id: g.identifier, leagueKey: L.key, date, state, statusText, home, away, phase: g.phaseType?.code };
}

async function allGames(L) {
  const data = await cached(`el:games:${L.key}`, 30000, () => getJson(`${root(L)}/games?limit=500`));
  return (data.data || []).map((g) => mapGame(g, L));
}

export async function matches(L, from, to) {
  return (await allGames(L)).filter((m) => inRange(m.date, from, to));
}

export async function standings(L) {
  // Akışta hazır puan durumu ucu bulunamadı; normal sezon sonuçlarından hesaplanıyor.
  const table = new Map();
  const row = (t) => {
    if (!table.has(t.id)) table.set(t.id, { team: { id: t.id, name: t.name, logo: t.logo }, played: 0, win: 0, loss: 0, gf: 0, ga: 0 });
    return table.get(t.id);
  };
  for (const m of await allGames(L)) {
    if (m.state !== 'post' || m.phase !== 'RS') continue;
    const h = row(m.home), a = row(m.away);
    const hs = Number(m.home.score), as = Number(m.away.score);
    h.played++; a.played++;
    h.gf += hs; h.ga += as; a.gf += as; a.ga += hs;
    if (hs > as) { h.win++; a.loss++; } else { a.win++; h.loss++; }
  }
  const rows = [...table.values()].map((r) => ({ ...r, draw: null, diff: r.gf - r.ga, points: null, pct: r.played ? r.win / r.played : 0 }));
  rows.sort((a, b) => b.win - a.win || a.loss - b.loss || b.diff - a.diff);
  rows.forEach((r, i) => { r.rank = i + 1; });
  return rows.length ? [{ name: 'Normal sezon (sonuçlardan hesaplandı)', rows }] : [];
}

export async function teams(L) {
  const seen = new Map();
  for (const m of await allGames(L)) for (const t of [m.home, m.away]) if (!seen.has(t.id)) seen.set(t.id, { id: t.id, name: t.name, logo: t.logo });
  return [...seen.values()].sort((a, b) => a.name.localeCompare(b.name, 'tr'));
}

const properName = (s) => {
  if (!s) return '';
  const cap = (w) => w.toLowerCase().replace(/(^|[\s\-'])(\p{L})/gu, (m, p, c) => p + c.toUpperCase());
  const [last, first] = s.split(',').map((x) => x.trim());
  return first ? `${cap(first)} ${cap(last)}` : cap(last);
};

export async function team(L, id) {
  const list = await teams(L);
  const t = list.find((x) => x.id === id) || { id, name: id, logo: '' };
  const people = await cached(`el:people:${L.key}:${id}`, 3600000, () => getJson(`${root(L)}/clubs/${id}/people`));
  let players = (Array.isArray(people) ? people : people.data || []).filter((p) => p.active !== false);
  const onlyPlayers = players.filter((p) => p.type === 'J' || /player/i.test(p.typeName || ''));
  if (onlyPlayers.length) players = onlyPlayers;
  const roster = players.map((p) => ({
    id: p.person?.code,
    name: properName(p.person?.name),
    number: p.dorsal || '',
    position: p.positionName || p.typeName || '',
    age: ageFrom(p.person?.birthDate),
    nationality: p.person?.country?.name || '',
    height: p.person?.height ? `${p.person.height} cm` : '',
    weight: p.person?.weight ? `${p.person.weight} kg` : '',
    photo: p.images?.headshot || p.person?.images?.headshot || '',
    born: p.person?.birthDate ? new Date(p.person.birthDate).toLocaleDateString('tr-TR') : '',
  }));
  return { team: { ...t, info: '' }, roster };
}

export async function teamMatches(L, id) {
  const list = (await allGames(L)).filter((m) => m.home.id === id || m.away.id === id).sort((a, b) => a.date - b.date);
  return { matches: list, season: '', seasons: [] };
}

export const player = null; // Ek oyuncu detayı ucu yok; kadro bilgisi gösterilir.
