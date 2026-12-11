// TheSportsDB ücretsiz anahtarı. Canlı skor yok; istek limiti sıkı olduğu için
// istekler sıraya alınır ve sonuçlar tarayıcıda 15 dakika saklanır.
import { getJson, inRange, fmtTime, ageFrom } from '../util.js';

const BASE = 'https://www.thesportsdb.com/api/v1/json/123';
const TTL = 15 * 60 * 1000;
const GAP = 3000;

let chain = Promise.resolve();
let blockedUntil = 0;

function limitError() {
  const e = new Error('TheSportsDB ücretsiz istek limiti doldu. Bir dakika sonra yeniden deneyin.');
  e.limited = true;
  return e;
}

function call(pathAndQuery) {
  const key = `tsdb:${pathAndQuery}`;
  try {
    const hit = JSON.parse(localStorage.getItem(key) || 'null');
    if (hit && Date.now() - hit.t < TTL) return Promise.resolve(hit.v);
  } catch { /* bozuk önbellek kaydı yok sayılır */ }
  const run = chain.then(async () => {
    if (Date.now() < blockedUntil) throw limitError();
    try {
      const v = await getJson(`${BASE}/${pathAndQuery}`);
      try { localStorage.setItem(key, JSON.stringify({ t: Date.now(), v })); } catch { /* depolama dolu */ }
      return v;
    } catch (e) {
      if (e.status === 429) { blockedUntil = Date.now() + 60000; throw limitError(); }
      throw e;
    } finally {
      await new Promise((r) => setTimeout(r, GAP));
    }
  });
  chain = run.catch(() => {});
  return run;
}

const seasonStr = () => {
  const n = new Date();
  const y = n.getMonth() >= 6 ? n.getFullYear() : n.getFullYear() - 1;
  return `${y}-${y + 1}`;
};

function mapEvent(e, L) {
  const ts = e.strTimestamp ? `${e.strTimestamp}Z` : `${e.dateEvent}T${e.strTime || '00:00:00'}Z`;
  const date = new Date(ts.replace(/ZZ$/, 'Z').replace(/\+00:00Z$/, 'Z'));
  const hasScore = e.intHomeScore != null && e.intHomeScore !== '' && e.intAwayScore != null && e.intAwayScore !== '';
  const state = hasScore ? 'post' : 'pre';
  let statusText = state === 'post' ? 'Bitti' : fmtTime(date);
  if (/postpon/i.test(e.strStatus || '') || e.strPostponed === 'yes') statusText = 'Ertelendi';
  return {
    id: e.idEvent, leagueKey: L.key, date, state, statusText,
    home: { id: e.idHomeTeam, name: e.strHomeTeam, logo: e.strHomeTeamBadge || '', score: hasScore ? e.intHomeScore : '' },
    away: { id: e.idAwayTeam, name: e.strAwayTeam, logo: e.strAwayTeamBadge || '', score: hasScore ? e.intAwayScore : '' },
  };
}

export async function matches(L, from, to) {
  const [past, next] = await Promise.all([
    call(`eventspastleague.php?id=${L.tsdbId}`),
    call(`eventsnextleague.php?id=${L.tsdbId}`),
  ]);
  const all = [...(past.events || []), ...(next.events || [])].map((e) => mapEvent(e, L));
  return all.filter((m) => !isNaN(m.date) && inRange(m.date, from, to));
}

const n = (v) => (v == null || v === '' ? null : Number(v));

export async function standings(L) {
  const data = await call(`lookuptable.php?l=${L.tsdbId}&s=${seasonStr()}`);
  const rows = (data.table || []).filter((r) => r.strTeam).map((r) => ({
    team: { id: r.idTeam, name: r.strTeam, logo: r.strBadge || '' },
    rank: n(r.intRank), played: n(r.intPlayed), win: n(r.intWin), draw: L.sport === 'basketbol' ? null : n(r.intDraw), loss: n(r.intLoss),
    gf: n(r.intGoalsFor), ga: n(r.intGoalsAgainst), diff: n(r.intGoalDifference), points: n(r.intPoints),
    pct: n(r.intPlayed) ? n(r.intWin) / n(r.intPlayed) : null,
  }));
  return rows.length ? [{ name: 'Puan durumu', rows }] : [];
}

async function rawTeams(L) {
  const data = await call(`search_all_teams.php?l=${encodeURIComponent(L.tsdbName)}`);
  return data.teams || [];
}

export async function teams(L) {
  return (await rawTeams(L))
    .map((t) => ({ id: t.idTeam, name: t.strTeam, logo: t.strBadge || '' }))
    .sort((a, b) => a.name.localeCompare(b.name, 'tr'));
}

export async function team(L, id) {
  const t = (await rawTeams(L)).find((x) => x.idTeam === String(id));
  let roster = [];
  let rosterNote = '';
  try {
    const data = await call(`lookup_all_players.php?id=${id}`);
    roster = (data.player || []).map((p) => ({
      id: p.idPlayer, name: p.strPlayer, number: p.strNumber || '', position: p.strPosition || '',
      age: ageFrom(p.dateBorn), nationality: p.strNationality || '', height: p.strHeight || '', weight: p.strWeight || '',
      photo: p.strCutout || p.strThumb || '', born: p.dateBorn || '',
    }));
    if (!roster.length) rosterNote = 'Bu takımın kadrosu ücretsiz kaynakta yok.';
  } catch (e) {
    rosterNote = e.limited ? e.message : 'Kadro alınamadı.';
  }
  const info = t ? [t.strStadium, t.intFormedYear ? `Kuruluş ${t.intFormedYear}` : ''].filter(Boolean).join(' · ') : '';
  return { team: { id, name: t?.strTeam || '', logo: t?.strBadge || '', info }, roster, rosterNote };
}

export const player = null;
