import { GROUPS, LEAGUES, byKey } from './leagues.js';
import * as espn from './sources/espn.js';
import * as el from './sources/euroleague.js';
import * as tsdb from './sources/tsdb.js';
import { dayStart, addDays, fmtDay, fmtTime, esc, ymd, clearCache } from './util.js';

const SRC = { espn, el, tsdb };
const $ = (s, r = document) => r.querySelector(s);
const main = $('#main');
const nav = $('#nav');

const state = { day: dayStart(new Date()), sport: 'all', matchTab: 'ozet', teamSeason: {}, logSeason: {} };
let token = 0;
let timer = null;

const LIMITED_NOTE = 'Bu lig TheSportsDB’nin ücretsiz planından geliyor ve eksiktir: canlı skor ve maç istatistiği yok; yalnızca son ve sıradaki birer maç, puan durumunun ilk 5 sırası, en çok 10 takım ve takım başına birkaç oyuncu gelir.';

const ICON = {
  futbol: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.2" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M12 7.4l4 2.9-1.5 4.7h-5L8 10.3z" fill="currentColor"/><path d="M12 7.4V3M16 10.3l4.300-1.400M14.500 15l2.700 3.700M9.500 15l-2.700 3.700M8 10.3L3.700 8.900" stroke="currentColor" stroke-width="1.4" fill="none"/></svg>',
  basketbol: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.2" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M2.800 12h18.400M12 2.800v18.400M5.500 5.500c3 2.600 3 10.400 0 13M18.500 5.500c-3 2.600-3 10.400 0 13" stroke="currentColor" stroke-width="1.4" fill="none"/></svg>',
};

// ---------- görünüm ayarları ----------
const ACCENTS = [['Turuncu', '#d9530a'], ['Yeşil', '#15803d'], ['Mavi', '#1d5fd1'], ['Kırmızı', '#c62a3b'], ['Mor', '#6d3fd4']];
const prefs = { theme: localStorage.getItem('bs:theme') || 'light', accent: localStorage.getItem('bs:accent') || ACCENTS[0][1] };
const darkQuery = matchMedia('(prefers-color-scheme: dark)');

function applyPrefs() {
  const resolved = prefs.theme === 'auto' ? (darkQuery.matches ? 'dark' : 'light') : prefs.theme;
  document.documentElement.dataset.theme = resolved;
  document.documentElement.style.setProperty('--acc', prefs.accent);
  $('meta[name="theme-color"]')?.setAttribute('content', resolved === 'dark' ? '#0f1512' : '#ffffff');
}
darkQuery.addEventListener('change', applyPrefs);

function renderSettings() {
  const themes = [['light', 'Açık'], ['dark', 'Koyu'], ['auto', 'Sistem']];
  $('#settings').innerHTML = `
    <h2>Görünüm</h2>
    <p class="slabel">Tema</p>
    <div class="seg">${themes.map(([k, n]) => `<button data-theme-set="${k}" class="${prefs.theme === k ? 'on' : ''}">${n}</button>`).join('')}</div>
    <p class="slabel">Vurgu rengi</p>
    <div class="swatches">${ACCENTS.map(([n, c]) => `<button data-accent="${c}" class="${prefs.accent === c ? 'on' : ''}" style="--sw:${c}" aria-label="${n}" title="${n}"></button>`).join('')}</div>`;
  $('#settings').querySelectorAll('[data-theme-set]').forEach((b) => { b.onclick = () => { prefs.theme = b.dataset.themeSet; localStorage.setItem('bs:theme', prefs.theme); applyPrefs(); renderSettings(); }; });
  $('#settings').querySelectorAll('[data-accent]').forEach((b) => { b.onclick = () => { prefs.accent = b.dataset.accent; localStorage.setItem('bs:accent', prefs.accent); applyPrefs(); renderSettings(); }; });
}

// ---------- ortak parçalar ----------
const logo = (url, size = '') =>
  url ? `<img class="logo ${size}" src="${esc(url)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : `<span class="logo ph ${size}"></span>`;
const v = (x) => (x == null || x === '' ? '–' : esc(x));
const skel = (n = 6) => `<div class="skels">${'<div class="skel"></div>'.repeat(n)}</div>`;
const errBox = (e) => `<p class="note err">${esc(e?.limited ? e.message : `Veri alınamadı (${e?.message || 'bilinmeyen hata'}). Kaynak geçici olarak yanıt vermiyor olabilir.`)}</p>`;
const crumb = (...items) => `<p class="crumb">${items.join('<span>›</span>')}</p>`;
const sportName = (L) => (L.sport === 'futbol' ? 'Futbol' : 'Basketbol');
const fmtDate = (d) => d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric' });
const fmtShort = (d) => d.toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit' });

function winner(m) {
  if (m.state !== 'post') return '';
  const h = Number(m.home.score), a = Number(m.away.score);
  return h > a ? 'home' : a > h ? 'away' : '';
}

function matchRow(m, withDate) {
  const L = byKey(m.leagueKey);
  const score = m.state === 'pre' ? '–' : `${esc(m.home.score)} – ${esc(m.away.score)}`;
  const live = m.state === 'live' ? '<span class="livetag">Canlı</span>' : '';
  const w = winner(m);
  const st = `<span class="st">${live}${withDate ? `<span class="dt">${esc(fmtShort(m.date))}</span>` : ''}${esc(m.statusText)}</span>`;
  const side = (t, s) => `<span class="tn${w === s ? ' win' : ''}">${esc(t.name)}</span>${logo(t.logo)}`;
  if (m.detail) {
    return `<a class="match ${m.state}" href="#/mac/${esc(L.key)}/${esc(m.id)}">${st}<span class="tm home">${side(m.home, 'home')}</span><span class="sc">${score}</span><span class="tm away">${side(m.away, 'away')}</span></a>`;
  }
  const link = (t, s) => `<a class="tm ${s}" href="#/takim/${esc(L.key)}/${esc(t.id)}">${side(t, s)}</a>`;
  return `<div class="match ${m.state}">${st}${link(m.home, 'home')}<span class="sc">${score}</span>${link(m.away, 'away')}</div>`;
}

const RES = { W: ['G', 'Galibiyet'], D: ['B', 'Beraberlik'], L: ['M', 'Mağlubiyet'] };
const chip = (r, title = '') => (RES[r] ? `<span class="fc ${r}" title="${esc(title || RES[r][1])}">${RES[r][0]}</span>` : '');

function table(head, rows, cls = '') {
  return `<div class="tablewrap"><table class="st ${cls}"><thead><tr>${head.join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
}
const legend = (labels, titles) => {
  const items = labels.map((l, i) => (titles?.[i] && titles[i] !== l ? `<span><b>${esc(l)}</b> ${esc(titles[i])}</span>` : '')).filter(Boolean);
  return items.length ? `<p class="legend">${items.join('')}</p>` : '';
};

// ---------- yan menü ----------
function renderNav() {
  nav.innerHTML = `<a class="navlink home" href="#/">Bugünün maçları</a>` + GROUPS.map((g) => `
    <h2>${esc(g.title)}</h2>
    ${g.leagues.map((l) => `<a class="navlink" data-k="${esc(l.key)}" href="#/lig/${esc(l.key)}"><span class="ico ${l.sport}">${ICON[l.sport]}</span><span class="nm">${esc(l.name)}</span></a>`).join('')}
  `).join('');
}

// ---------- ana sayfa ----------
function viewHome() {
  const chips = [['all', 'Tümü'], ['futbol', 'Futbol'], ['basketbol', 'Basketbol']];
  const isToday = +state.day === +dayStart(new Date());
  main.innerHTML = `
    <div class="daynav">
      <button id="prev" aria-label="Önceki gün">‹</button>
      <div class="daylabel"><strong>${esc(fmtDay(state.day))}</strong>${isToday ? '<span>Bugün</span>' : `<span>${state.day.getFullYear()}</span>`}</div>
      <button id="next" aria-label="Sonraki gün">›</button>
      ${isToday ? '' : '<button id="today" class="txt">Bugüne dön</button>'}
      <div class="chips">${chips.map(([k, n]) => `<button data-sport="${k}" class="${state.sport === k ? 'on' : ''}">${n}</button>`).join('')}</div>
    </div>
    <div id="summary" class="summary"></div>
    <div id="list">${LEAGUES.map((l) => `<section class="lg" data-k="${esc(l.key)}" hidden></section>`).join('')}</div>
    <div id="homeskel">${skel(5)}</div>
    <p id="status" class="note"></p>`;
  $('#prev').onclick = () => { state.day = addDays(state.day, -1); route(); };
  $('#next').onclick = () => { state.day = addDays(state.day, 1); route(); };
  if ($('#today')) $('#today').onclick = () => { state.day = dayStart(new Date()); route(); };
  main.querySelectorAll('.chips button').forEach((b) => { b.onclick = () => { state.sport = b.dataset.sport; route(); }; });
  loadHome(token);
}

async function loadHome(tok) {
  const list = LEAGUES.filter((l) => state.sport === 'all' || l.sport === state.sport);
  let shown = 0, total = 0, live = 0, failed = 0, limited = false;
  await Promise.all(list.map(async (L) => {
    const sec = main.querySelector(`section[data-k="${CSS.escape(L.key)}"]`);
    try {
      const ms = (await SRC[L.src].matches(L, state.day, state.day)).sort((a, b) => a.date - b.date);
      if (tok !== token || !sec) return;
      if (!ms.length) { sec.hidden = true; return; }
      shown++; total += ms.length;
      live += ms.filter((m) => m.state === 'live').length;
      const wasHidden = sec.hidden;
      sec.hidden = false;
      if (wasHidden) { sec.classList.add('enter'); $('#homeskel')?.remove(); }
      sec.innerHTML = `<h3><span class="ico ${L.sport}">${ICON[L.sport]}</span><a href="#/lig/${esc(L.key)}">${esc(L.name)}</a>${L.limited ? '<span class="tag">Canlı skor yok</span>' : ''}<a class="more" href="#/lig/${esc(L.key)}/puan">Puan durumu ›</a></h3>${ms.map((m) => matchRow(m)).join('')}`;
    } catch (e) {
      failed++;
      if (e.limited) limited = true;
    }
  }));
  if (tok !== token) return;
  $('#homeskel')?.remove();
  $('#summary').innerHTML = shown ? `<div><b>${total}</b><span>maç</span></div><div><b>${shown}</b><span>lig</span></div><div class="${live ? 'livebox' : ''}"><b>${live}</b><span>canlı</span></div>` : '';
  const parts = [];
  if (!shown) parts.push('Bu tarihte takip edilen liglerde maç bulunamadı.');
  if (failed) parts.push(`${failed} lig yüklenemedi${limited ? ' (TheSportsDB ücretsiz limiti doldu; Türkiye alt ligleri ve basketbol ligleri bundan etkilenir)' : ''}.`);
  parts.push(`Son güncelleme ${new Date().toLocaleTimeString('tr-TR')}. ${live ? 'Canlı maç var, 30 saniyede bir yenilenir.' : 'İki dakikada bir yenilenir.'}`);
  $('#status').textContent = parts.join(' ');
  timer = setTimeout(() => loadHome(tok), live ? 30000 : 120000);
}

// ---------- lig sayfası ----------
function viewLeague(L, tab) {
  const tabs = [['maclar', 'Maçlar'], ['puan', 'Puan durumu'], ['takimlar', 'Takımlar']];
  main.innerHTML = `
    ${crumb('<a href="#/">Bugün</a>', sportName(L))}
    <header class="phead"><span class="ico big ${L.sport}">${ICON[L.sport]}</span><div><h1>${esc(L.name)}</h1><p class="sub">${sportName(L)}</p></div></header>
    ${L.limited ? `<p class="note warn">${LIMITED_NOTE}</p>` : ''}
    <div class="tabs">${tabs.map(([k, n]) => `<a href="#/lig/${esc(L.key)}/${k}" class="${tab === k ? 'on' : ''}">${n}</a>`).join('')}</div>
    <div id="pane">${skel()}</div>`;
  const pane = $('#pane');
  const tok = token;
  const done = (html) => { if (tok === token) { pane.innerHTML = html; pane.classList.add('enter'); } };
  if (tab === 'puan') SRC[L.src].standings(L).then((g) => done(standingsHtml(L, g)), (e) => done(errBox(e)));
  else if (tab === 'takimlar') SRC[L.src].teams(L).then((t) => done(teamsHtml(L, t)), (e) => done(errBox(e)));
  else loadLeagueMatches(L, tok, done);
}

function daySections(ms) {
  const days = new Map();
  for (const m of ms) {
    const k = ymd(m.date, '-');
    if (!days.has(k)) days.set(k, []);
    days.get(k).push(m);
  }
  const todayKey = ymd(new Date(), '-');
  return {
    keys: [...days.keys()], todayKey,
    html: [...days.entries()].map(([k, arr]) =>
      `<section class="lg${k === todayKey ? ' today' : ''}" id="d-${k}"><h3>${esc(fmtDay(arr[0].date))}${k === todayKey ? '<span class="tag">Bugün</span>' : ''}</h3>${arr.map((m) => matchRow(m)).join('')}</section>`).join(''),
  };
}

async function loadLeagueMatches(L, tok, done) {
  const today = dayStart(new Date());
  const [back, fwd] = L.src === 'tsdb' ? [45, 45] : L.src === 'espn' ? [3, 7] : [7, 7];
  try {
    const ms = (await SRC[L.src].matches(L, addDays(today, -back), addDays(today, fwd))).sort((a, b) => a.date - b.date);
    if (!ms.length) return done(`<p class="note">Son ${back} gün ve önümüzdeki ${fwd} gün içinde maç bulunamadı.</p>`);
    const d = daySections(ms);
    done(d.html);
    if (tok !== token) return;
    const target = d.keys.find((k) => k >= d.todayKey);
    if (target && target !== d.keys[0]) document.getElementById(`d-${target}`)?.scrollIntoView({ block: 'start' });
    if (ms.some((m) => m.state === 'live')) timer = setTimeout(() => loadLeagueMatches(L, tok, done), 30000);
  } catch (e) { done(errBox(e)); }
}

function standingsHtml(L, groups) {
  if (!groups.length) return '<p class="note">Bu lig için puan durumu bulunamadı.</p>';
  const isB = L.sport === 'basketbol';
  const th = (t, title) => `<th${title ? ` title="${title}"` : ''}>${t}</th>`;
  const head = isB
    ? [th('#'), '<th class="l">Takım</th>', th('O', 'Oynanan'), th('G', 'Galibiyet'), th('M', 'Mağlubiyet'), th('%', 'Galibiyet yüzdesi'), th('A', 'Atılan sayı'), th('Y', 'Yenen sayı'), th('Seri')]
    : [th('#'), '<th class="l">Takım</th>', th('O', 'Oynanan'), th('G', 'Galibiyet'), th('B', 'Beraberlik'), th('M', 'Mağlubiyet'), th('A', 'Atılan gol'), th('Y', 'Yenen gol'), th('AV', 'Averaj'), th('P', 'Puan')];
  const notes = new Map();
  const html = groups.map((g) => `
    <h3 class="gname">${esc(g.name || '')}</h3>
    ${table(head, g.rows.map((r) => {
      if (r.note) notes.set(r.note, r.noteColor);
      return `<tr>
      <td><span class="rank"${r.noteColor ? ` style="--nc:${esc(r.noteColor)}"` : ''}${r.note ? ` title="${esc(r.note)}"` : ''}>${v(r.rank)}</span></td>
      <td class="l"><a class="tcell" href="#/takim/${esc(L.key)}/${esc(r.team.id)}">${logo(r.team.logo)}<span>${esc(r.team.name)}</span></a></td>
      <td>${v(r.played)}</td><td>${v(r.win)}</td>
      ${isB ? '' : `<td>${v(r.draw)}</td>`}
      <td>${v(r.loss)}</td>
      ${isB ? `<td>${r.pct == null ? '–' : (r.pct * 100).toFixed(1)}</td><td>${v(r.gf)}</td><td>${v(r.ga)}</td><td>${v(r.streak)}</td>`
            : `<td>${v(r.gf)}</td><td>${v(r.ga)}</td><td>${r.diff > 0 ? '+' : ''}${v(r.diff)}</td><td class="pts">${v(r.points)}</td>`}
    </tr>`; }))}`).join('');
  const key = [...notes.entries()].map(([n, c]) => `<span><i style="background:${esc(c || 'var(--line)')}"></i>${esc(n)}</span>`).join('');
  return html + (key ? `<p class="legend keys">${key}</p>` : '');
}

function teamsHtml(L, teams) {
  if (!teams.length) return '<p class="note">Bu lig için takım listesi bulunamadı.</p>';
  return `<div class="grid">${teams.map((t) => `<a class="tcard" href="#/takim/${esc(L.key)}/${esc(t.id)}">${logo(t.logo, 'big')}<span>${esc(t.name)}</span></a>`).join('')}</div>`;
}

// ---------- takım sayfası ----------
async function viewTeam(L, id, tab) {
  const tok = token;
  const bc = crumb('<a href="#/">Bugün</a>', `<a href="#/lig/${esc(L.key)}">${esc(L.name)}</a>`);
  main.innerHTML = `${bc}${skel(8)}`;
  let data;
  try { data = await SRC[L.src].team(L, id); } catch (e) { if (tok === token) main.innerHTML = bc + errBox(e); return; }
  if (tok !== token) return;
  const { team, roster, rosterNote } = data;
  const canMatches = !!SRC[L.src].teamMatches;
  const tabs = [['kadro', 'Kadro'], ...(canMatches ? [['maclar', 'Maçlar']] : [])];
  if (!tabs.some(([k]) => k === tab)) tab = 'kadro';
  main.innerHTML = `${bc}
    <header class="phead team"${team.color ? ` style="--tc:#${esc(team.color)}"` : ''}>${logo(team.logo, 'xl')}<div><h1>${esc(team.name || 'Takım')}</h1><p class="sub">${esc([L.name, team.info].filter(Boolean).join(' · '))}</p></div></header>
    ${L.limited ? `<p class="note warn">${LIMITED_NOTE}</p>` : ''}
    <div class="tabs">${tabs.map(([k, n]) => `<a href="#/takim/${esc(L.key)}/${esc(id)}/${k}" class="${tab === k ? 'on' : ''}">${n}</a>`).join('')}</div>
    <div id="pane" class="enter"></div>`;
  const pane = $('#pane');
  if (tab === 'maclar') return loadTeamMatches(L, id, tok, pane);
  pane.innerHTML = roster.length
    ? table(['<th>No</th>', '<th class="l">Oyuncu</th>', '<th class="l">Mevki</th>', '<th>Yaş</th>', '<th class="l">Ülke</th>', '<th>Boy</th>', '<th>Kilo</th>'],
      roster.map((p) => `<tr><td>${v(p.number)}</td><td class="l"><a class="tcell" href="#/oyuncu/${esc(L.key)}/${esc(id)}/${esc(p.id)}">${p.photo ? `<img class="avatar" src="${esc(p.photo)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : '<span class="avatar ph"></span>'}<span class="pname">${esc(p.name)}</span></a></td><td class="l">${v(p.position)}</td><td>${v(p.age)}</td><td class="l">${v(p.nationality)}</td><td>${v(p.height)}</td><td>${v(p.weight)}</td></tr>`), 'roster')
    : `<p class="note">${esc(rosterNote || 'Kadro bilgisi bulunamadı.')}</p>`;
}

async function loadTeamMatches(L, id, tok, pane) {
  const sk = `${L.key}:${id}`;
  pane.innerHTML = skel();
  try {
    const { matches, season, seasons } = await SRC[L.src].teamMatches(L, id, state.teamSeason[sk]);
    if (tok !== token) return;
    const played = matches.filter((m) => m.state === 'post').reverse();
    const upcoming = matches.filter((m) => m.state !== 'post');
    const res = (m) => {
      const mine = String(m.home.id) === String(id) ? 'home' : 'away';
      const w = winner(m);
      return w === '' ? 'D' : w === mine ? 'W' : 'L';
    };
    const tally = { W: 0, D: 0, L: 0 };
    played.forEach((m) => { tally[res(m)]++; });
    const select = seasons.length ? `<label class="sel">Sezon <select id="season">${seasons.map((s) => `<option value="${esc(s.value)}"${s.value === season ? ' selected' : ''}>${esc(s.label)}</option>`).join('')}</select></label>` : '';
    pane.innerHTML = `
      <div class="toolbar">${select}
        ${played.length ? `<div class="tally"><span><b>${played.length}</b> maç</span><span><b>${tally.W}</b> galibiyet</span>${L.sport === 'futbol' ? `<span><b>${tally.D}</b> beraberlik</span>` : ''}<span><b>${tally.L}</b> mağlubiyet</span><span class="chipsrow" title="Son beş maç (en yeni solda)">${played.slice(0, 5).map((m) => chip(res(m))).join('')}</span></div>` : ''}
      </div>
      ${!matches.length ? '<p class="note">Bu sezon için maç bulunamadı.</p>' : ''}
      ${upcoming.length ? `<section class="lg"><h3>Sıradaki maçlar<span class="tag">${upcoming.length}</span></h3>${upcoming.map((m) => matchRow(m, true)).join('')}</section>` : ''}
      ${played.length ? `<section class="lg"><h3>Sonuçlar<span class="tag">${played.length}</span></h3>${played.map((m) => matchRow(m, true)).join('')}</section>` : ''}`;
    if ($('#season')) $('#season').onchange = (e) => { state.teamSeason[sk] = e.target.value; loadTeamMatches(L, id, tok, pane); };
  } catch (e) { if (tok === token) pane.innerHTML = errBox(e); }
}

// ---------- maç sayfası ----------
async function viewMatch(L, id) {
  const tok = token;
  const bc = crumb('<a href="#/">Bugün</a>', `<a href="#/lig/${esc(L.key)}">${esc(L.name)}</a>`);
  main.innerHTML = `${bc}<div class="hero skelhero"></div>${skel(6)}`;
  if (!SRC[L.src].match) { main.innerHTML = `${bc}<p class="note">Bu lig için maç detayı ücretsiz kaynakta yok.</p>`; return; }
  const load = async (first) => {
    let m;
    try { m = await SRC[L.src].match(L, id); } catch (e) { if (tok === token && first) main.innerHTML = bc + errBox(e); return; }
    if (tok !== token) return;
    renderMatch(L, m, bc, first);
    if (m.state === 'live') timer = setTimeout(() => load(false), 30000);
  };
  load(true);
}

function renderMatch(L, m, bc, first) {
  const tlink = (t) => `<a class="hteam" href="#/takim/${esc(L.key)}/${esc(t.id)}">${logo(t.logo, 'xl')}<strong>${esc(t.name)}</strong>${t.record ? `<span>${esc(t.record)}</span>` : ''}</a>`;
  const plink = (side, p) => (p.id ? `<a href="#/oyuncu/${esc(L.key)}/${esc(m[side].id)}/${esc(p.id)}">${esc(p.name)}</a>` : esc(p.name));
  const isB = L.sport === 'basketbol';
  const lines = m.home.lines.length ? table(
    ['<th class="l">Takım</th>', ...m.home.lines.map((_, i) => `<th>${!isB ? (i < 2 ? `${i + 1}. yarı` : `Uzatma ${i - 1}`) : i < 4 ? `${i + 1}. çeyrek` : `Uzatma ${i - 3}`}</th>`), '<th>Toplam</th>'],
    ['home', 'away'].map((s) => `<tr><td class="l"><span class="tcell">${logo(m[s].logo)}<span>${esc(m[s].name)}</span></span></td>${m[s].lines.map((x) => `<td>${esc(x)}</td>`).join('')}<td class="pts">${esc(m[s].score)}</td></tr>`), 'lines') : '';

  // özet
  const evIcon = { goal: 'Gol', yellow: 'Sarı', red: 'Kırmızı', sub: 'Değ.', other: '•' };
  const timeline = m.events.length ? `<h3 class="gname">Maçın önemli anları</h3><div class="timeline">${m.events.map((e) => `
    <div class="ev ${e.side} ${e.kind}"><span class="evt">${esc(e.players.join(' / ') || e.label)}${['Gol', 'Sarı kart', 'Kırmızı kart'].includes(e.label) || !e.players.length ? '' : `<small>${esc(e.label)}</small>`}</span><span class="evb ${e.kind}">${evIcon[e.kind]}</span><span class="evc">${esc(e.clock)}</span></div>`).join('')}</div>` : '';
  const formCol = (s) => (m.form[s]?.length ? `<div class="card"><h4>${logo(m[s].logo)}${esc(m[s].name)}<span class="chipsrow">${m.form[s].map((f) => chip(f.result)).join('')}</span></h4>${m.form[s].map((f) => `<div class="frow">${chip(f.result)}<span class="dt">${esc(fmtShort(f.date))}</span><span class="fo">${f.atVs === '@' ? 'Deplasman' : 'Ev'} · ${esc(f.opponent)}</span><b>${esc(f.score)}</b></div>`).join('')}</div>` : '');
  const form = m.form.home?.length || m.form.away?.length ? `<h3 class="gname">Son maçlar</h3><div class="two">${formCol('home')}${formCol('away')}</div>` : '';
  const h2h = m.h2h?.events.length ? `<h3 class="gname">Aralarındaki son maçlar</h3><div class="card">${m.h2h.events.map((e) => `<div class="frow"><span class="dt">${esc(fmtDate(e.date))}</span><span class="fo">${esc(e.home)} – ${esc(e.away)}</span><b>${esc(e.hs)} – ${esc(e.as)}</b></div>`).join('')}</div>` : '';
  const leaders = m.leaders.length ? `<h3 class="gname">Öne çıkanlar</h3><div class="two">${m.leaders.map((t) => `<div class="card"><h4>${logo(m[t.side].logo)}${esc(m[t.side].name)}</h4>${t.items.map((i) => `<div class="frow"><span class="fo">${esc(i.label)} · ${esc(i.name)}</span><b>${esc(i.value)}</b></div>`).join('')}</div>`).join('')}</div>` : '';
  const info = [['Tarih', `${fmtDay(m.date)} ${m.date.getFullYear()}, ${fmtTime(m.date)}`], ['Stat / salon', m.venue], ['Seyirci', m.attendance ? m.attendance.toLocaleString('tr-TR') : ''], ['Hakem', m.referee]].filter(([, x]) => x);
  const infoHtml = `<h3 class="gname">Maç bilgisi</h3><dl class="facts">${info.map(([k, x]) => `<div><dt>${k}</dt><dd>${esc(x)}</dd></div>`).join('')}</dl>`;
  const ozet = lines + timeline + leaders + form + h2h + infoHtml;

  // istatistik
  const statsHtml = m.stats.length ? `<div class="card stats-card"><div class="shead"><span>${logo(m.home.logo)}${esc(m.home.name)}</span><span>${esc(m.away.name)}${logo(m.away.logo)}</span></div>${m.stats.map((s) => {
    const bar = s.hv != null && s.av != null && s.hv + s.av > 0;
    return `<div class="stat"><div class="sl"><b class="${bar && s.hv > s.av ? 'lead' : ''}">${esc(s.home)}</b><span>${esc(s.label)}</span><b class="${bar && s.av > s.hv ? 'lead' : ''}">${esc(s.away)}</b></div>${bar ? `<div class="sb"><i style="flex:${s.hv}"></i><i style="flex:${s.av}"></i></div>` : ''}</div>`;
  }).join('')}</div>` : '';

  // kadrolar
  const marks = (p) => `${p.goals ? `<i class="b goal" title="Gol">Gol${p.goals > 1 ? ` ×${p.goals}` : ''}</i>` : ''}${p.assists ? `<i class="b ast" title="Asist">Asist${p.assists > 1 ? ` ×${p.assists}` : ''}</i>` : ''}${p.yellow ? '<i class="b yc" title="Sarı kart">Sarı</i>' : ''}${p.red ? '<i class="b rc" title="Kırmızı kart">Kırmızı</i>' : ''}${p.in ? '<i class="b in" title="Oyuna girdi">Girdi</i>' : ''}${p.out ? '<i class="b out" title="Oyundan çıktı">Çıktı</i>' : ''}`;
  const lineupCol = (s) => {
    const lu = m.lineups[s];
    if (!lu) return '';
    const row = (p) => `<div class="lrow"><span class="no">${v(p.number)}</span><span class="ln">${plink(s, p)}<small>${esc(p.pos)}</small></span><span class="marks">${marks(p)}</span></div>`;
    return `<div class="card"><h4>${logo(m[s].logo)}${esc(m[s].name)}${lu.formation ? `<span class="tag">${esc(lu.formation)}</span>` : ''}</h4><p class="slabel">İlk 11</p>${lu.starters.map(row).join('')}${lu.subs.length ? `<p class="slabel">Yedekler</p>${lu.subs.map(row).join('')}` : ''}</div>`;
  };
  const boxHtml = m.box.map((b) => `<h3 class="gname">${esc(b.team)}</h3>${table(['<th class="l">Oyuncu</th>', ...b.labels.map((l) => `<th>${esc(l)}</th>`)],
    [...b.rows.map((r) => `<tr><td class="l">${b.side ? plink(b.side, r) : esc(r.name)}${r.starter ? ' <small class="mut">İlk 5</small>' : ''}</td>${r.stats.map((x) => `<td>${esc(x)}</td>`).join('')}</tr>`),
      b.totals.length ? `<tr class="tot"><td class="l">Takım toplamı</td>${b.totals.map((x) => `<td>${esc(x)}</td>`).join('')}</tr>` : ''], 'box')}`).join('');
  const kadro = m.lineups.home || m.lineups.away ? `<div class="two">${lineupCol('home')}${lineupCol('away')}</div>` : boxHtml ? boxHtml + '<p class="legend"><span><b>MIN</b> Dakika</span><span><b>PTS</b> Sayı</span><span><b>FG</b> Saha içi</span><span><b>3PT</b> Üçlük</span><span><b>FT</b> Serbest atış</span><span><b>REB</b> Ribaund</span><span><b>AST</b> Asist</span><span><b>TO</b> Top kaybı</span><span><b>STL</b> Top çalma</span><span><b>BLK</b> Blok</span><span><b>PF</b> Faul</span></p>' : '';

  // anlatım
  const anlatim = m.commentary.length ? `<p class="note">Anlatım metni kaynaktan İngilizce gelir.</p><div class="card comm">${m.commentary.map((c) => `<div class="crow${c.key ? ' key' : ''}"><span class="dt">${esc(c.clock)}</span><span class="fo">${esc(c.text)}</span>${c.score ? `<b>${esc(c.score)}</b>` : ''}</div>`).join('')}</div>` : '';

  const panes = [['ozet', 'Özet', ozet], ['istatistik', 'İstatistik', statsHtml], ['kadro', isB ? 'Oyuncu istatistikleri' : 'Kadrolar', kadro], ['anlatim', 'Anlatım', anlatim]].filter(([, , h]) => h);
  if (!panes.some(([k]) => k === state.matchTab)) state.matchTab = 'ozet';
  const score = m.state === 'pre' ? `<div class="big pre">${esc(fmtTime(m.date))}</div>` : `<div class="big">${esc(m.home.score)}<span>–</span>${esc(m.away.score)}</div>`;
  const y = window.scrollY;
  main.innerHTML = `${bc}
    <section class="hero ${m.state}">
      ${tlink(m.home)}
      <div class="hscore">${score}<div class="hstatus">${m.state === 'live' ? '<span class="livetag">Canlı</span>' : ''}${esc(m.state === 'pre' ? fmtDay(m.date) : m.statusText)}</div>${m.venue ? `<div class="hmeta">${esc(m.venue)}</div>` : ''}</div>
      ${tlink(m.away)}
    </section>
    <div class="tabs">${panes.map(([k, n]) => `<button data-tab="${k}" class="${state.matchTab === k ? 'on' : ''}">${n}</button>`).join('')}</div>
    ${panes.map(([k, , h]) => `<div class="mpane${first ? ' enter' : ''}" data-pane="${k}"${state.matchTab === k ? '' : ' hidden'}>${h}</div>`).join('')}
    ${m.state === 'pre' && panes.length === 1 ? '<p class="note">İstatistikler ve kadrolar maç başladığında görünür.</p>' : ''}`;
  if (!first) window.scrollTo(0, y);
  main.querySelectorAll('[data-tab]').forEach((b) => {
    b.onclick = () => {
      state.matchTab = b.dataset.tab;
      main.querySelectorAll('[data-tab]').forEach((x) => x.classList.toggle('on', x === b));
      main.querySelectorAll('[data-pane]').forEach((p) => { p.hidden = p.dataset.pane !== state.matchTab; if (!p.hidden) { p.classList.remove('enter'); void p.offsetWidth; p.classList.add('enter'); } });
    };
  });
}

// ---------- sporcu sayfası ----------
async function viewPlayer(L, teamId, pid) {
  const tok = token;
  const src = SRC[L.src];
  const bcBase = ['<a href="#/">Bugün</a>', `<a href="#/lig/${esc(L.key)}">${esc(L.name)}</a>`];
  main.innerHTML = `${crumb(...bcBase)}${skel(8)}`;
  const [teamRes, fullRes] = await Promise.allSettled([src.team(L, teamId), src.player ? src.player(L, pid) : Promise.reject(new Error('yok'))]);
  if (tok !== token) return;
  const team = teamRes.value?.team || { id: teamId, name: '', logo: '' };
  const base = teamRes.value?.roster.find((p) => String(p.id) === String(pid)) || {};
  const p = { ...base };
  if (fullRes.status === 'fulfilled') for (const [k, val] of Object.entries(fullRes.value)) if (val != null && val !== '' && !(Array.isArray(val) && !val.length)) p[k] = val;
  if (!p.name) { main.innerHTML = crumb(...bcBase) + '<p class="note err">Sporcu bilgisi bulunamadı.</p>'; return; }
  const facts = [['Mevki', p.position], ['Forma no', p.number], ['Yaş', p.age], ['Doğum tarihi', p.born], ['Doğum yeri', p.birthPlace], ['Ülke', p.nationality], ['Boy', p.height], ['Kilo', p.weight], ['Deneyim', p.experience], ['Draft', p.draft], ['Üniversite', p.college]].filter(([, x]) => x != null && x !== '');
  main.innerHTML = `${crumb(...bcBase, `<a href="#/takim/${esc(L.key)}/${esc(teamId)}">${esc(team.name || p.team || 'Takım')}</a>`)}
    <header class="phead player">${p.photo ? `<img class="photo" src="${esc(p.photo)}" alt="${esc(p.name)}" referrerpolicy="no-referrer">` : `<span class="photo ph">${esc(p.name.split(/\s+/).map((w) => w[0]).slice(0, 2).join(''))}</span>`}
      <div><h1>${esc(p.name)}</h1><p class="sub">${logo(team.logo)}<a href="#/takim/${esc(L.key)}/${esc(teamId)}">${esc(team.name || p.team || '')}</a>${p.position ? ` · ${esc(p.position)}` : ''}${p.number ? ` · #${esc(p.number)}` : ''}</p></div></header>
    ${p.stats?.length ? `<div class="tiles enter">${p.stats.map((s) => `<div title="${esc(s.title || '')}"><b>${esc(s.value)}</b><span>${esc(s.title || s.label)}</span></div>`).join('')}</div>` : ''}
    <dl class="facts enter">${facts.map(([k, x]) => `<div><dt>${k}</dt><dd>${esc(x)}</dd></div>`).join('')}</dl>
    <div id="extra">${src.playerExtra ? skel(4) : L.limited || L.src === 'el' ? '<p class="note">Bu lig için sporcu istatistikleri ve geçmişi ücretsiz kaynakta yok.</p>' : ''}</div>
    <div id="log"></div>`;
  if (!src.playerExtra) return;
  src.playerExtra(L, pid).then((x) => {
    if (tok !== token) return;
    const splits = x.splits ? `<h3 class="gname">${L.sport === 'futbol' ? 'Bu sezon, turnuvalara göre' : 'Sezon ve kariyer özeti'}</h3>${table(['<th class="l">Turnuva</th>', ...x.splits.labels.map((l, i) => `<th title="${esc(x.splits.titles[i] || '')}">${esc(l)}</th>`)], x.splits.rows.map((r) => `<tr><td class="l">${esc(r.name)}</td>${r.stats.map((s) => `<td>${esc(s)}</td>`).join('')}</tr>`))}${legend(x.splits.labels, x.splits.titles)}` : '';
    const career = x.career.length ? `<h3 class="gname">Kariyer: oynadığı takımlar</h3><div class="career">${x.career.map((c) => `<div>${logo(c.logo, 'mid')}<span><b>${esc(c.name)}</b><small>${esc(c.seasons)}</small></span></div>`).join('')}</div>` : '';
    const awards = x.awards.length ? `<h3 class="gname">Ödüller</h3><div class="card">${x.awards.map((a) => `<div class="frow"><span class="fo">${esc(a.name)}<small class="mut"> ${esc(a.seasons)}</small></span><b>${esc(a.count)}</b></div>`).join('')}</div>` : '';
    const tables = x.tables.map((t) => `<h3 class="gname">${esc(t.title)}</h3>${table(['<th class="l">Sezon</th>', '<th class="l">Takım</th>', ...t.labels.map((l, i) => `<th title="${esc(t.titles[i] || '')}">${esc(l)}</th>`)],
      [...t.rows.map((r) => `<tr><td class="l">${esc(r.season)}</td><td class="l">${esc(r.team)}</td>${r.stats.map((s) => `<td>${esc(s)}</td>`).join('')}</tr>`), t.totals.length ? `<tr class="tot"><td class="l">Kariyer</td><td></td>${t.totals.map((s) => `<td>${esc(s)}</td>`).join('')}</tr>` : ''])}`).join('');
    $('#extra').innerHTML = splits + career + awards + tables;
    $('#extra').classList.add('enter');
  }, () => { if (tok === token) $('#extra').innerHTML = ''; });
  loadPlayerLog(L, pid, tok);
}

async function loadPlayerLog(L, pid, tok) {
  const box = $('#log');
  const sk = `${L.key}:${pid}`;
  if (!box) return;
  box.innerHTML = `<h3 class="gname">Maç maç performans</h3>${skel(4)}`;
  try {
    const g = await SRC[L.src].playerLog(L, pid, state.logSeason[sk]);
    if (tok !== token) return;
    const select = g.seasons.length ? `<label class="sel">Sezon <select id="logseason">${g.seasons.map((s) => `<option value="${esc(s.value)}"${s.value === g.season ? ' selected' : ''}>${esc(s.label)}</option>`).join('')}</select></label>` : '';
    box.innerHTML = `<div class="toolbar"><h3 class="gname">Maç maç performans</h3>${select}</div>` + (g.rows.length
      ? table(['<th class="l">Tarih</th>', '<th class="l">Rakip</th>', '<th>Sonuç</th>', '<th class="l">Turnuva</th>', ...g.labels.map((l, i) => `<th title="${esc(g.titles[i] || '')}">${esc(l)}</th>`)],
        g.rows.map((r) => `<tr><td class="l">${esc(fmtDate(r.date))}</td><td class="l"><span class="tcell">${logo(r.logo)}<span>${esc(r.opponent)} <small class="mut">${r.atVs === 'D' ? 'Deplasman' : 'Ev'}</small></span></span></td><td>${chip(r.result)} ${esc(r.score)}</td><td class="l">${esc(r.league)}</td>${r.stats.map((s) => `<td>${esc(s)}</td>`).join('')}</tr>`)) + legend(g.labels, g.titles)
      : '<p class="note">Bu sezon için maç kaydı yok.</p>');
    if ($('#logseason')) $('#logseason').onchange = (e) => { state.logSeason[sk] = e.target.value; loadPlayerLog(L, pid, tok); };
  } catch { if (tok === token) box.innerHTML = ''; }
}

// ---------- yönlendirme ----------
function render() {
  const parts = decodeURIComponent(location.hash.replace(/^#\/?/, '')).split('/').filter(Boolean);
  const L = byKey(parts[1]);
  document.body.classList.remove('navopen');
  nav.querySelectorAll('.navlink').forEach((a) => a.classList.toggle('on', parts[0] ? a.dataset.k === parts[1] : a.classList.contains('home')));
  window.scrollTo(0, 0);
  if (parts[0] === 'lig' && L) viewLeague(L, parts[2] || 'maclar');
  else if (parts[0] === 'takim' && L && parts[2]) viewTeam(L, parts[2], parts[3] || 'kadro');
  else if (parts[0] === 'mac' && L && parts[2]) viewMatch(L, parts[2]);
  else if (parts[0] === 'oyuncu' && L && parts[3]) viewPlayer(L, parts[2], parts[3]);
  else viewHome();
}

function route() {
  clearTimeout(timer);
  token++;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // İlk açılışta geçiş yok; sayfalar arasında yumuşak geçiş kullanılır.
  if (started && document.startViewTransition && !reduce && document.visibilityState === 'visible') document.startViewTransition(render);
  else render();
  started = true;
}
let started = false;

applyPrefs();
renderNav();
renderSettings();
$('#menu').onclick = () => document.body.classList.toggle('navopen');
$('#look').onclick = (e) => { e.stopPropagation(); $('#settings').hidden = !$('#settings').hidden; };
document.addEventListener('click', (e) => { if (!e.composedPath().includes($('#settings'))) $('#settings').hidden = true; });
$('#refresh').onclick = () => {
  clearCache();
  const b = $('#refresh');
  b.classList.add('spin');
  setTimeout(() => b.classList.remove('spin'), 900);
  route();
};
window.addEventListener('hashchange', route);
route();

if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
