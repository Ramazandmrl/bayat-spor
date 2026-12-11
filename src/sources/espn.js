// ESPN'in herkese açık (resmî olmayan) uçları. Anahtar gerekmez.
import { getJson, cached, ymd, addDays, dayStart, inRange, fmtTime } from '../util.js';

// site.web.api.espn.com tarayıcıdan çağrılabiliyor; site.api.espn.com tarayıcıda CORS nedeniyle başarısız oldu.
const SITE = 'https://site.web.api.espn.com/apis/site/v2/sports';
const V2 = 'https://site.web.api.espn.com/apis/v2/sports';
const WEB = 'https://site.web.api.espn.com/apis/common/v3/sports';
const path = (L) => `${L.espnSport}/${L.slug}`;

function mapTeam(c) {
  const t = c.team || {};
  return { id: t.id, name: t.displayName || t.name, logo: t.logo || t.logos?.[0]?.href || '', score: c.score ?? '' };
}

function mapEvent(ev, L) {
  const c = ev.competitions?.[0];
  if (!c) return null;
  const home = c.competitors.find((x) => x.homeAway === 'home') || c.competitors[0];
  const away = c.competitors.find((x) => x.homeAway === 'away') || c.competitors[1];
  const st = ev.status?.type || {};
  const date = new Date(ev.date);
  let state = st.state === 'in' ? 'live' : st.state === 'post' ? 'post' : 'pre';
  let statusText = fmtTime(date);
  if (/POSTPONED/.test(st.name || '')) { state = 'pre'; statusText = 'Ertelendi'; }
  else if (/CANCEL/.test(st.name || '')) { state = 'pre'; statusText = 'İptal'; }
  else if (state === 'live') statusText = st.shortDetail || 'Canlı';
  else if (state === 'post') statusText = 'Bitti';
  return { id: ev.id, leagueKey: L.key, date, state, statusText, home: mapTeam(home), away: mapTeam(away) };
}

// Tarih aralığı istekleri 400 döndürdüğü için her gün ayrı istenir.
async function day(L, d) {
  const key = ymd(d);
  const recent = Math.abs(d - dayStart(new Date())) <= 36 * 3600 * 1000;
  const data = await cached(`espn:sb:${L.key}:${key}`, recent ? 20000 : 600000, () =>
    getJson(`${SITE}/${path(L)}/scoreboard?dates=${key}`));
  return (data.events || []).map((e) => mapEvent(e, L)).filter(Boolean);
}

export async function matches(L, from, to) {
  // ESPN günleri ABD saatine göre böler: gece oynanan NBA maçları için bir önceki gün de istenir.
  const isB = L.espnSport === 'basketball';
  const days = [];
  for (let d = isB ? addDays(from, -1) : dayStart(from); d <= to; d = addDays(d, 1)) days.push(d);
  const res = await Promise.allSettled(days.map((d) => day(L, d)));
  if (res.every((r) => r.status === 'rejected')) throw res[0].reason;
  const seen = new Set();
  return res.flatMap((r) => (r.status === 'fulfilled' ? r.value : []))
    .filter((m) => !seen.has(m.id) && seen.add(m.id) && (!isB || inRange(m.date, from, to)));
}

const stat = (entry, name) => entry.stats?.find((s) => s.name === name);
const num = (entry, name) => stat(entry, name)?.value ?? null;

export async function standings(L) {
  const data = await cached(`espn:st:${L.key}`, 300000, () => getJson(`${V2}/${path(L)}/standings`));
  const groups = data.children?.length ? data.children : [data];
  const isB = L.sport === 'basketbol';
  return groups
    .filter((g) => g.standings?.entries?.length)
    .map((g) => {
      let rows = g.standings.entries.map((e) => ({
        team: { id: e.team.id, name: e.team.displayName, logo: e.team.logos?.[0]?.href || '' },
        rank: num(e, 'rank'),
        played: isB ? (num(e, 'wins') ?? 0) + (num(e, 'losses') ?? 0) : num(e, 'gamesPlayed'),
        win: num(e, 'wins'),
        draw: num(e, 'ties'),
        loss: num(e, 'losses'),
        gf: num(e, 'pointsFor'),
        ga: num(e, 'pointsAgainst'),
        diff: num(e, 'pointDifferential'),
        points: num(e, 'points'),
        pct: num(e, 'winPercent'),
      }));
      if (isB) rows.sort((a, b) => (b.pct ?? 0) - (a.pct ?? 0));
      else rows.sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99));
      rows.forEach((r, i) => { r.rank = i + 1; });
      return { name: g.name, rows };
    });
}

export async function teams(L) {
  // Takım listesi ucu tarayıcıdan çağrılamadığı için liste puan durumundan çıkarılır.
  const seen = new Map();
  for (const g of await standings(L)) for (const r of g.rows) if (!seen.has(r.team.id)) seen.set(r.team.id, r.team);
  return [...seen.values()].sort((a, b) => a.name.localeCompare(b.name, 'tr'));
}

const POS = {
  Goalkeeper: 'Kaleci', Defender: 'Defans', Midfielder: 'Orta saha', Forward: 'Forvet', Striker: 'Forvet', Substitute: 'Yedek',
  Guard: 'Guard', 'Point Guard': 'Oyun kurucu', 'Shooting Guard': 'Şutör guard', 'Small Forward': 'Kısa forvet', 'Power Forward': 'Uzun forvet', Center: 'Pivot',
};

function mapAthlete(a) {
  const pos = a.position?.displayName || a.position?.name || '';
  const isBasket = a.type === 'basketball' || /Guard|Center/.test(pos);
  return {
    id: a.id,
    name: a.displayName || a.fullName,
    number: a.jersey || '',
    position: (isBasket && pos === 'Forward' ? 'Forvet' : POS[pos]) || pos,
    age: a.age ?? null,
    nationality: a.citizenship || a.birthPlace?.country || '',
    // ESPN boyu inç, kiloyu libre olarak verir.
    height: a.height ? `${Math.round(a.height * 2.54)} cm` : '',
    weight: a.weight ? `${Math.round(a.weight * 0.4536)} kg` : '',
    photo: a.headshot?.href || '',
  };
}

export async function team(L, id) {
  const data = await cached(`espn:roster:${L.key}:${id}`, 3600000, () => getJson(`${SITE}/${path(L)}/teams/${id}/roster`));
  const raw = (data.athletes || []).flatMap((a) => (a.items ? a.items : [a]));
  const t = data.team || {};
  return {
    team: { id, name: t.displayName || '', logo: t.logo || t.logos?.[0]?.href || '', info: t.recordSummary ? `Sezon karnesi: ${t.recordSummary}` : '' },
    roster: raw.map(mapAthlete),
  };
}

export async function player(L, id) {
  const data = await cached(`espn:ath:${L.key}:${id}`, 3600000, () => getJson(`${WEB}/${path(L)}/athletes/${id}`));
  const a = data.athlete || {};
  const stats = (a.statsSummary?.statistics || []).map((s) => ({ label: s.shortDisplayName || s.displayName || s.name, value: s.displayValue }));
  return {
    ...mapAthlete(a),
    team: a.team?.displayName || '',
    born: a.displayDOB || '',
    birthPlace: a.displayBirthPlace || '',
    statsTitle: stats.length ? 'Sezon istatistikleri' : '',
    stats,
  };
}
