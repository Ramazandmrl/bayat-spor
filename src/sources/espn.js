// ESPN'in herkese açık (resmî olmayan) uçları. Anahtar gerekmez.
import { getJson, cached, ymd, addDays, dayStart, inRange, fmtTime } from '../util.js';
import { trStat, trPos } from '../tr.js';

// site.web.api.espn.com tarayıcıdan çağrılabiliyor; site.api.espn.com tarayıcıda CORS nedeniyle başarısız oldu.
const SITE = 'https://site.web.api.espn.com/apis/site/v2/sports';
const V2 = 'https://site.web.api.espn.com/apis/v2/sports';
const WEB = 'https://site.web.api.espn.com/apis/common/v3/sports';
const path = (L) => `${L.espnSport}/${L.slug}`;
const settle = (p) => p.then((v) => v, () => null);

const scoreOf = (c) => (c.score && typeof c.score === 'object' ? c.score.displayValue ?? '' : c.score ?? '');
const logoOf = (t) => t?.logo || t?.logos?.[0]?.href || '';

function mapTeam(c) {
  const t = c.team || {};
  return { id: t.id, name: t.displayName || t.name, logo: logoOf(t), score: scoreOf(c) };
}

function statusOf(st, date) {
  let state = st.state === 'in' ? 'live' : st.state === 'post' ? 'post' : 'pre';
  let statusText = fmtTime(date);
  if (/POSTPONED/.test(st.name || '')) { state = 'pre'; statusText = 'Ertelendi'; }
  else if (/CANCEL/.test(st.name || '')) { state = 'pre'; statusText = 'İptal'; }
  else if (state === 'live') statusText = st.shortDetail || 'Canlı';
  else if (state === 'post') statusText = 'Bitti';
  return { state, statusText };
}

function mapEvent(ev, L) {
  const c = ev.competitions?.[0];
  if (!c?.competitors?.length) return null;
  const home = c.competitors.find((x) => x.homeAway === 'home') || c.competitors[0];
  const away = c.competitors.find((x) => x.homeAway === 'away') || c.competitors[1];
  const date = new Date(ev.date || c.date);
  const m = { id: ev.id, leagueKey: L.key, date, detail: true, ...statusOf((ev.status || c.status)?.type || {}, date), home: mapTeam(home), away: mapTeam(away) };
  if (m.state === 'pre') { m.home.score = ''; m.away.score = ''; }
  return m;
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
      const rows = g.standings.entries.map((e) => ({
        team: { id: e.team.id, name: e.team.displayName, logo: e.team.logos?.[0]?.href || '' },
        rank: num(e, 'rank'),
        played: isB ? (num(e, 'wins') ?? 0) + (num(e, 'losses') ?? 0) : num(e, 'gamesPlayed'),
        win: num(e, 'wins'), draw: num(e, 'ties'), loss: num(e, 'losses'),
        gf: num(e, 'pointsFor'), ga: num(e, 'pointsAgainst'), diff: num(e, 'pointDifferential'),
        points: num(e, 'points'), pct: num(e, 'winPercent'),
        streak: stat(e, 'streak')?.displayValue || '', note: e.note?.description || '', noteColor: e.note?.color || '',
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

function mapAthlete(a) {
  const pos = a.position?.displayName || a.position?.name || '';
  return {
    id: a.id,
    name: a.displayName || a.fullName,
    number: a.jersey || '',
    position: trPos(pos, a.type === 'basketball' || /Guard|Center/.test(pos)),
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
    team: { id, name: t.displayName || '', logo: logoOf(t), info: t.recordSummary ? `Sezon karnesi: ${t.recordSummary}` : '', color: t.color || '' },
    roster: raw.map(mapAthlete),
  };
}

// ---------- takımın maçları ----------
export async function teamMatches(L, id, season) {
  const isB = L.espnSport === 'basketball';
  const now = new Date();
  // Sezon yılı: futbolda sezonun başladığı yıl, NBA'de bittiği yıl.
  const cur = isB ? now.getFullYear() + (now.getMonth() >= 8 ? 1 : 0) : now.getFullYear() - (now.getMonth() >= 6 ? 0 : 1);
  if (String(season) === String(cur)) season = '';
  const q = season ? `?season=${season}` : '';
  const base = `${SITE}/${path(L)}/teams/${id}/schedule`;
  const [played, fixtures] = await Promise.all([
    cached(`espn:sch:${L.key}:${id}:${season || ''}`, 120000, () => getJson(base + q)),
    !isB && !season ? settle(cached(`espn:fix:${L.key}:${id}`, 600000, () => getJson(`${base}?fixture=true`))) : null,
  ]);
  const seen = new Set();
  const list = [...(played.events || []), ...(fixtures?.events || [])]
    .map((e) => mapEvent(e, L)).filter((m) => m && !seen.has(m.id) && seen.add(m.id))
    .sort((a, b) => a.date - b.date);
  const label = (y) => (isB ? `${y - 1}-${String(y).slice(2)}` : `${y}-${String(y + 1).slice(2)}`);
  const seasons = Array.from({ length: 6 }, (_, i) => ({ value: String(cur - i), label: label(cur - i) }));
  return { matches: list, season: String(season || cur), seasons };
}

// ---------- maç detayı ----------
const sideFull = (c) => ({ ...mapTeam(c), lines: (c.linescores || []).map((l) => l.displayValue), record: c.record?.[0]?.summary || '' });
const numVal = (s) => { const n = parseFloat(String(s).replace(',', '.')); return /^-?[\d.]+%?$/.test(String(s).trim()) && !isNaN(n) ? n : null; };
const EV_KIND = { goal: 'goal', 'penalty---scored': 'goal', 'own-goal': 'goal', 'yellow-card': 'yellow', 'red-card': 'red', substitution: 'sub' };
const EV_LABEL = { goal: 'Gol', 'penalty---scored': 'Gol (penaltı)', 'own-goal': 'Kendi kalesine gol', 'yellow-card': 'Sarı kart', 'red-card': 'Kırmızı kart', substitution: 'Oyuncu değişikliği', 'penalty---missed': 'Kaçan penaltı', 'penalty---saved': 'Kurtarılan penaltı' };

export async function match(L, id) {
  const s = await cached(`espn:sum:${L.key}:${id}`, 20000, () => getJson(`${SITE}/${path(L)}/summary?event=${id}`));
  const comp = s.header?.competitions?.[0] || {};
  const cs = comp.competitors || [];
  const home = sideFull(cs.find((c) => c.homeAway === 'home') || cs[0]);
  const away = sideFull(cs.find((c) => c.homeAway === 'away') || cs[1]);
  const date = new Date(comp.date);
  const st = statusOf(comp.status?.type || {}, date);
  if (st.state === 'pre') { home.score = ''; away.score = ''; }
  const sideById = (tid) => (String(tid) === String(home.id) ? 'home' : String(tid) === String(away.id) ? 'away' : '');

  // takım istatistikleri
  const bt = s.boxscore?.teams || [];
  const hs = bt.find((t) => String(t.team?.id) === String(home.id))?.statistics || [];
  const as = bt.find((t) => String(t.team?.id) === String(away.id))?.statistics || [];
  const stats = hs.map((h) => {
    const a = as.find((x) => x.name === h.name) || {};
    return { label: trStat(h.label || h.name), home: h.displayValue ?? '–', away: a.displayValue ?? '–', hv: numVal(h.displayValue), av: numVal(a.displayValue) };
  });

  // önemli olaylar (futbol)
  const events = (s.keyEvents || []).filter((e) => e.team?.id && (EV_LABEL[e.type?.type] || e.scoringPlay)).map((e) => ({
    clock: e.clock?.displayValue || '', kind: EV_KIND[e.type?.type] || 'other', label: EV_LABEL[e.type?.type] || e.type?.text || '',
    side: sideById(e.team.id), players: (e.participants || []).map((p) => p.athlete?.displayName).filter(Boolean),
  }));

  // kadrolar (futbol)
  const pstat = (p, n) => p.stats?.find((x) => x.name === n)?.value || 0;
  const lineups = {};
  for (const r of s.rosters || []) {
    const side = r.homeAway || sideById(r.team?.id);
    if (!side || !r.roster?.length) continue;
    const ps = r.roster.map((p) => ({
      id: p.athlete?.id, name: p.athlete?.displayName, number: p.jersey || '', pos: p.position?.abbreviation || '', starter: !!p.starter,
      in: !!p.subbedIn, out: !!p.subbedOut, goals: pstat(p, 'totalGoals'), assists: pstat(p, 'goalAssists'), yellow: pstat(p, 'yellowCards'), red: pstat(p, 'redCards'),
      shots: pstat(p, 'totalShots'), sog: pstat(p, 'shotsOnTarget'), fouls: pstat(p, 'foulsCommitted'), saves: pstat(p, 'saves'),
    }));
    lineups[side] = { formation: r.formation || '', starters: ps.filter((p) => p.starter), subs: ps.filter((p) => !p.starter) };
  }

  // oyuncu tablosu (basketbol)
  const box = (s.boxscore?.players || []).map((b) => {
    const g = b.statistics?.[0] || {};
    return {
      side: sideById(b.team?.id), team: b.team?.displayName || '', labels: g.labels || [], totals: g.totals || [],
      rows: (g.athletes || []).filter((a) => !a.didNotPlay && a.stats?.length).map((a) => ({ id: a.athlete?.id, name: a.athlete?.displayName, pos: a.athlete?.position?.abbreviation || '', starter: !!a.starter, stats: a.stats })),
    };
  }).filter((b) => b.rows.length);

  // son maçlar
  const form = {};
  for (const f of s.lastFiveGames || []) {
    const side = sideById(f.team?.id);
    if (side) form[side] = (f.events || []).map((e) => ({ result: e.gameResult, score: e.score, opponent: e.opponent?.displayName || '', atVs: e.atVs, date: new Date(e.gameDate), league: e.leagueAbbreviation || e.leagueName || '' }));
  }

  // aralarındaki maçlar
  const ss = (s.seasonseries || []).find((x) => x.events?.length) || null;
  const h2h = ss ? {
    record: ss.seriesScore || '',
    events: ss.events.map((e) => {
      const c = e.competitors || [];
      const h = c.find((x) => x.homeAway === 'home') || c[0];
      const a = c.find((x) => x.homeAway === 'away') || c[1];
      const nm = (x) => x?.team?.displayName || x?.team?.abbreviation || x?.displayName || x?.abbreviation || '';
      return h && a ? { date: new Date(e.date), home: nm(h), away: nm(a), hs: scoreOf(h), as: scoreOf(a) } : null;
    }).filter(Boolean),
  } : null;

  // maçın öne çıkanları
  const leaders = (s.leaders || []).map((t) => ({
    side: sideById(t.team?.id),
    items: (t.leaders || []).map((l) => ({ label: trStat(l.displayName || l.name), name: l.leaders?.[0]?.athlete?.displayName || '', value: l.leaders?.[0]?.displayValue || '' })).filter((x) => x.name),
  })).filter((t) => t.side && t.items.length);

  const isB = L.espnSport === 'basketball';
  const commentary = isB
    ? (s.plays || []).map((p) => ({ clock: `${p.period?.number || ''}Ç ${p.clock?.displayValue || ''}`, text: p.text, score: p.scoringPlay ? `${p.awayScore}–${p.homeScore}` : '', key: !!p.scoringPlay }))
    : (s.commentary || []).map((c) => ({ clock: c.time?.displayValue || '', text: c.text, score: '', key: !!c.play?.scoringPlay }));

  const gi = s.gameInfo || {};
  return {
    id, leagueKey: L.key, date, ...st, home, away, stats, events, lineups, box, form, h2h, leaders, commentary,
    venue: [gi.venue?.fullName, gi.venue?.address?.city].filter(Boolean).join(', '),
    attendance: gi.attendance || 0,
    referee: (gi.officials || []).map((o) => o.displayName || o.fullName).filter(Boolean).join(', '),
  };
}

// ---------- sporcu ----------
export async function player(L, id) {
  const data = await cached(`espn:ath:${L.key}:${id}`, 3600000, () => getJson(`${WEB}/${path(L)}/athletes/${id}`));
  const a = data.athlete || {};
  const stats = (a.statsSummary?.statistics || []).map((s) => ({ label: s.shortDisplayName || s.abbreviation || s.name, title: trStat(s.displayName || s.name), value: s.displayValue }));
  return {
    ...mapAthlete(a),
    team: a.team?.displayName || '', teamId: a.team?.id || '',
    born: a.displayDOB || '', birthPlace: a.displayBirthPlace || '',
    experience: a.displayExperience || '', draft: a.displayDraft || '', college: a.college?.name || '',
    stats,
  };
}

export async function playerExtra(L, id) {
  const base = `${WEB}/${path(L)}/athletes/${id}`;
  const [ov, bio, st] = await Promise.all([
    settle(cached(`espn:ov:${L.key}:${id}`, 600000, () => getJson(`${base}/overview`))),
    settle(cached(`espn:bio:${L.key}:${id}`, 3600000, () => getJson(`${base}/bio`))),
    settle(cached(`espn:pst:${L.key}:${id}`, 3600000, () => getJson(`${base}/stats`))),
  ]);
  const os = ov?.statistics;
  const splits = os?.splits?.length ? {
    labels: os.labels || [], titles: (os.displayNames || []).map(trStat),
    rows: os.splits.map((r) => ({ name: { 'Regular Season': 'Normal sezon', Career: 'Kariyer', Postseason: 'Play-off' }[r.displayName] || r.displayName, stats: r.stats || [] })),
  } : null;
  const career = (bio?.teamHistory || []).map((t) => ({ name: t.displayName, logo: t.logo || '', seasons: String(t.seasons || '').replace('CURRENT', 'bugün') }));
  const awards = (bio?.awards || []).map((a) => ({ name: a.name, count: a.displayCount || '', seasons: (a.seasons || []).join(', ') }));
  const tables = (st?.categories || []).filter((c) => c.statistics?.length).map((c) => ({
    title: c.name === 'averages' ? 'Sezon ortalamaları' : c.name === 'totals' ? 'Sezon toplamları' : /misc/i.test(c.name) ? 'Diğer sezon toplamları' : c.displayName || c.name,
    labels: c.labels || [], titles: (c.displayNames || []).map(trStat),
    rows: c.statistics.map((r) => ({ season: r.season?.displayName || '', team: st.teams?.[r.teamSlug]?.abbreviation || '', stats: r.stats || [] })).reverse(),
    totals: c.totals || [],
  }));
  return { splits, career, awards, tables };
}

export async function playerLog(L, id, season) {
  const q = season ? `?season=${season}` : '';
  const gl = await cached(`espn:gl:${L.key}:${id}:${season || ''}`, 300000, () => getJson(`${WEB}/${path(L)}/athletes/${id}/gamelog${q}`));
  const f = (gl.filters || []).find((x) => x.name === 'season');
  const rows = [];
  for (const t of gl.seasonTypes || []) for (const c of t.categories || []) for (const e of c.events || []) {
    const ev = gl.events?.[e.eventId];
    if (!ev) continue;
    rows.push({
      date: new Date(ev.gameDate), atVs: ev.atVs === '@' ? 'D' : 'E', opponent: ev.opponent?.displayName || '', logo: ev.opponent?.logo || '',
      result: ev.gameResult || '', score: ev.score || '', league: ev.leagueShortName || ev.leagueAbbreviation || t.displayName || '', stats: e.stats || [],
    });
  }
  rows.sort((a, b) => b.date - a.date);
  return {
    season: String(season || f?.value || ''), seasons: (f?.options || []).map((o) => ({ value: String(o.value), label: o.displayValue })),
    labels: gl.labels || [], titles: (gl.displayNames || []).map(trStat), rows,
  };
}
