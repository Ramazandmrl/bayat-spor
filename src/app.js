import { GROUPS, LEAGUES, byKey } from './leagues.js';
import * as espn from './sources/espn.js';
import * as el from './sources/euroleague.js';
import * as tsdb from './sources/tsdb.js';
import { dayStart, addDays, fmtDay, esc, ymd } from './util.js';

const SRC = { espn, el, tsdb };
const $ = (s, r = document) => r.querySelector(s);
const main = $('#main');
const nav = $('#nav');
const dlg = $('#dlg');

const state = { day: dayStart(new Date()), sport: 'all' };
let token = 0;
let timer = null;

const LIMITED_NOTE = 'Bu lig TheSportsDB’nin ücretsiz planından geliyor ve eksiktir: canlı skor yok; yalnızca son ve sıradaki birer maç, puan durumunun ilk 5 sırası, en çok 10 takım ve takım başına birkaç oyuncu gelir.';

// ---------- ortak parçalar ----------
const logo = (url, big) =>
  url ? `<img class="logo${big ? ' big' : ''}" src="${esc(url)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : `<span class="logo ph${big ? ' big' : ''}"></span>`;

const teamLink = (L, t, side) =>
  `<a class="tm ${side}" href="#/takim/${esc(L.key)}/${esc(t.id)}"><span class="tn">${esc(t.name)}</span>${logo(t.logo)}</a>`;

function matchRow(m) {
  const L = byKey(m.leagueKey);
  const score = m.state === 'pre' ? '–' : `${esc(m.home.score)} – ${esc(m.away.score)}`;
  const live = m.state === 'live' ? '<span class="livetag">Canlı</span>' : '';
  return `<div class="match ${m.state}">
    <span class="st">${live}${esc(m.statusText)}</span>
    ${teamLink(L, m.home, 'home')}
    <span class="sc">${score}</span>
    ${teamLink(L, m.away, 'away')}
  </div>`;
}

const errBox = (e) => `<p class="note err">${esc(e?.limited ? e.message : `Veri alınamadı (${e?.message || 'bilinmeyen hata'}). Kaynak geçici olarak yanıt vermiyor olabilir.`)}</p>`;
const loading = '<p class="note">Yükleniyor…</p>';

// ---------- yan menü ----------
function renderNav() {
  nav.innerHTML = `<a class="navlink home" href="#/">Bugünün maçları</a>` + GROUPS.map((g) => `
    <h2>${esc(g.title)}</h2>
    ${g.leagues.map((l) => `<a class="navlink" data-k="${esc(l.key)}" href="#/lig/${esc(l.key)}">${esc(l.name)}<span class="sp">${l.sport === 'futbol' ? 'Futbol' : 'Basketbol'}</span></a>`).join('')}
  `).join('');
}

// ---------- ana sayfa ----------
function viewHome() {
  const chips = [['all', 'Tümü'], ['futbol', 'Futbol'], ['basketbol', 'Basketbol']];
  const isToday = +state.day === +dayStart(new Date());
  main.innerHTML = `
    <div class="daynav">
      <button id="prev" aria-label="Önceki gün">‹</button>
      <div class="daylabel"><strong>${esc(fmtDay(state.day))}</strong>${isToday ? '<span>Bugün</span>' : ''}</div>
      <button id="next" aria-label="Sonraki gün">›</button>
      ${isToday ? '' : '<button id="today" class="txt">Bugüne dön</button>'}
    </div>
    <div class="chips">${chips.map(([k, n]) => `<button data-sport="${k}" class="${state.sport === k ? 'on' : ''}">${n}</button>`).join('')}</div>
    <div id="list">${LEAGUES.map((l) => `<section class="lg" data-k="${esc(l.key)}" hidden></section>`).join('')}</div>
    <p id="status" class="note">Maçlar yükleniyor…</p>`;
  $('#prev').onclick = () => { state.day = addDays(state.day, -1); route(); };
  $('#next').onclick = () => { state.day = addDays(state.day, 1); route(); };
  if ($('#today')) $('#today').onclick = () => { state.day = dayStart(new Date()); route(); };
  main.querySelectorAll('.chips button').forEach((b) => { b.onclick = () => { state.sport = b.dataset.sport; route(); }; });
  loadHome(token);
}

async function loadHome(tok) {
  const list = LEAGUES.filter((l) => state.sport === 'all' || l.sport === state.sport);
  let shown = 0, live = 0, failed = 0, limited = false;
  await Promise.all(list.map(async (L) => {
    const sec = main.querySelector(`section[data-k="${CSS.escape(L.key)}"]`);
    try {
      const ms = (await SRC[L.src].matches(L, state.day, state.day)).sort((a, b) => a.date - b.date);
      if (tok !== token || !sec) return;
      if (!ms.length) { sec.hidden = true; return; }
      shown++;
      live += ms.filter((m) => m.state === 'live').length;
      sec.hidden = false;
      sec.innerHTML = `<h3><a href="#/lig/${esc(L.key)}">${esc(L.name)}</a>${L.limited ? '<span class="tag">Canlı skor yok</span>' : ''}</h3>${ms.map(matchRow).join('')}`;
    } catch (e) {
      failed++;
      if (e.limited) limited = true;
    }
  }));
  if (tok !== token) return;
  const st = $('#status');
  const parts = [];
  if (!shown) parts.push('Bu tarihte takip edilen liglerde maç bulunamadı.');
  if (failed) parts.push(`${failed} lig yüklenemedi${limited ? ' (TheSportsDB ücretsiz limiti doldu; Türkiye alt ligleri ve basketbol ligleri bundan etkilenir)' : ''}.`);
  parts.push(`Son güncelleme ${new Date().toLocaleTimeString('tr-TR')}. ${live ? 'Canlı maç var, 30 saniyede bir yenilenir.' : 'İki dakikada bir yenilenir.'}`);
  st.textContent = parts.join(' ');
  timer = setTimeout(() => loadHome(tok), live ? 30000 : 120000);
}

// ---------- lig sayfası ----------
function viewLeague(L, tab) {
  const tabs = [['maclar', 'Maçlar'], ['puan', 'Puan durumu'], ['takimlar', 'Takımlar']];
  main.innerHTML = `
    <header class="phead"><div><p class="crumb"><a href="#/">Bugün</a> / ${L.sport === 'futbol' ? 'Futbol' : 'Basketbol'}</p><h1>${esc(L.name)}</h1></div></header>
    ${L.limited ? `<p class="note warn">${LIMITED_NOTE}</p>` : ''}
    <div class="tabs">${tabs.map(([k, n]) => `<a href="#/lig/${esc(L.key)}/${k}" class="${tab === k ? 'on' : ''}">${n}</a>`).join('')}</div>
    <div id="pane">${loading}</div>`;
  const pane = $('#pane');
  const tok = token;
  const done = (html) => { if (tok === token) pane.innerHTML = html; };
  if (tab === 'puan') SRC[L.src].standings(L).then((g) => done(standingsHtml(L, g)), (e) => done(errBox(e)));
  else if (tab === 'takimlar') SRC[L.src].teams(L).then((t) => done(teamsHtml(L, t)), (e) => done(errBox(e)));
  else loadLeagueMatches(L, tok, done);
}

async function loadLeagueMatches(L, tok, done) {
  const today = dayStart(new Date());
  const [back, fwd] = L.src === 'tsdb' ? [45, 45] : L.src === 'espn' ? [3, 7] : [7, 7];
  try {
    const ms = (await SRC[L.src].matches(L, addDays(today, -back), addDays(today, fwd))).sort((a, b) => a.date - b.date);
    if (!ms.length) return done(`<p class="note">Son ${back} gün ve önümüzdeki ${fwd} gün içinde maç bulunamadı.</p>`);
    const days = new Map();
    for (const m of ms) {
      const k = ymd(m.date, '-');
      if (!days.has(k)) days.set(k, []);
      days.get(k).push(m);
    }
    const todayKey = ymd(today, '-');
    done([...days.entries()].map(([k, arr]) =>
      `<section class="lg${k === todayKey ? ' today' : ''}" id="d-${k}"><h3>${esc(fmtDay(arr[0].date))}${k === todayKey ? '<span class="tag">Bugün</span>' : ''}</h3>${arr.map(matchRow).join('')}</section>`).join(''));
    if (tok !== token) return;
    const target = [...days.keys()].find((k) => k >= todayKey);
    if (target) document.getElementById(`d-${target}`)?.scrollIntoView({ block: 'start' });
    if (ms.some((m) => m.state === 'live')) timer = setTimeout(() => loadLeagueMatches(L, tok, done), 30000);
  } catch (e) { done(errBox(e)); }
}

const v = (x) => (x == null ? '–' : esc(x));

function standingsHtml(L, groups) {
  if (!groups.length) return '<p class="note">Bu lig için puan durumu bulunamadı.</p>';
  const isB = L.sport === 'basketbol';
  const head = isB
    ? '<th>#</th><th class="l">Takım</th><th title="Oynanan">O</th><th title="Galibiyet">G</th><th title="Mağlubiyet">M</th><th title="Galibiyet yüzdesi">%</th><th title="Atılan sayı">A</th><th title="Yenen sayı">Y</th>'
    : '<th>#</th><th class="l">Takım</th><th title="Oynanan">O</th><th title="Galibiyet">G</th><th title="Beraberlik">B</th><th title="Mağlubiyet">M</th><th title="Atılan gol">A</th><th title="Yenen gol">Y</th><th title="Averaj">AV</th><th title="Puan">P</th>';
  return groups.map((g) => `
    <h3 class="gname">${esc(g.name || '')}</h3>
    <div class="tablewrap"><table class="st"><thead><tr>${head}</tr></thead><tbody>
    ${g.rows.map((r) => `<tr>
      <td>${v(r.rank)}</td>
      <td class="l"><a class="tcell" href="#/takim/${esc(L.key)}/${esc(r.team.id)}">${logo(r.team.logo)}<span>${esc(r.team.name)}</span></a></td>
      <td>${v(r.played)}</td><td>${v(r.win)}</td>
      ${isB ? '' : `<td>${v(r.draw)}</td>`}
      <td>${v(r.loss)}</td>
      ${isB ? `<td>${r.pct == null ? '–' : (r.pct * 100).toFixed(1)}</td><td>${v(r.gf)}</td><td>${v(r.ga)}</td>`
            : `<td>${v(r.gf)}</td><td>${v(r.ga)}</td><td>${v(r.diff)}</td><td class="pts">${v(r.points)}</td>`}
    </tr>`).join('')}
    </tbody></table></div>`).join('');
}

function teamsHtml(L, teams) {
  if (!teams.length) return '<p class="note">Bu lig için takım listesi bulunamadı.</p>';
  return `<div class="grid">${teams.map((t) => `<a class="tcard" href="#/takim/${esc(L.key)}/${esc(t.id)}">${logo(t.logo, true)}<span>${esc(t.name)}</span></a>`).join('')}</div>`;
}

// ---------- takım sayfası ----------
async function viewTeam(L, id) {
  const tok = token;
  main.innerHTML = `<p class="crumb"><a href="#/">Bugün</a> / <a href="#/lig/${esc(L.key)}">${esc(L.name)}</a></p>${loading}`;
  try {
    const { team, roster, rosterNote } = await SRC[L.src].team(L, id);
    if (tok !== token) return;
    main.innerHTML = `
      <p class="crumb"><a href="#/">Bugün</a> / <a href="#/lig/${esc(L.key)}">${esc(L.name)}</a></p>
      <header class="phead">${logo(team.logo, true)}<div><h1>${esc(team.name || 'Takım')}</h1>${team.info ? `<p class="sub">${esc(team.info)}</p>` : ''}</div></header>
      ${L.limited ? `<p class="note warn">${LIMITED_NOTE}</p>` : ''}
      <h3 class="gname">Kadro${roster.length ? ` (${roster.length})` : ''}</h3>
      ${roster.length ? `<div class="tablewrap"><table class="st roster"><thead><tr><th>No</th><th class="l">Oyuncu</th><th class="l">Mevki</th><th>Yaş</th><th class="l">Ülke</th><th>Boy</th><th>Kilo</th></tr></thead><tbody>
        ${roster.map((p, i) => `<tr data-i="${i}" tabindex="0"><td>${v(p.number || null)}</td><td class="l"><span class="pname">${esc(p.name)}</span></td><td class="l">${v(p.position || null)}</td><td>${v(p.age)}</td><td class="l">${v(p.nationality || null)}</td><td>${v(p.height || null)}</td><td>${v(p.weight || null)}</td></tr>`).join('')}
      </tbody></table></div><p class="note">Ayrıntı için bir oyuncuya tıklayın.</p>` : `<p class="note">${esc(rosterNote || 'Kadro bilgisi bulunamadı.')}</p>`}`;
    main.querySelectorAll('.roster tbody tr').forEach((tr) => {
      const open = () => openPlayer(L, roster[+tr.dataset.i], team);
      tr.onclick = open;
      tr.onkeydown = (e) => { if (e.key === 'Enter') open(); };
    });
  } catch (e) {
    if (tok === token) main.insertAdjacentHTML('beforeend', errBox(e));
  }
}

// ---------- sporcu penceresi ----------
function playerHtml(p, team, extra) {
  const rows = [
    ['Takım', p.team || team.name], ['Mevki', p.position], ['Forma no', p.number], ['Yaş', p.age],
    ['Doğum tarihi', p.born], ['Doğum yeri', p.birthPlace], ['Ülke', p.nationality], ['Boy', p.height], ['Kilo', p.weight],
  ].filter(([, val]) => val != null && val !== '');
  return `
    <form method="dialog"><button class="close" aria-label="Kapat">×</button></form>
    <div class="phead">${p.photo ? `<img class="photo" src="${esc(p.photo)}" alt="${esc(p.name)}" referrerpolicy="no-referrer">` : ''}<div><h1>${esc(p.name)}</h1></div></div>
    <dl>${rows.map(([k, val]) => `<div><dt>${k}</dt><dd>${esc(val)}</dd></div>`).join('')}</dl>
    ${p.stats?.length ? `<h3 class="gname">${esc(p.statsTitle || 'İstatistikler')}</h3><div class="stats">${p.stats.map((s) => `<div><b>${esc(s.value)}</b><span>${esc(s.label)}</span></div>`).join('')}</div>` : ''}
    ${extra || ''}`;
}

async function openPlayer(L, p, team) {
  const loader = SRC[L.src].player;
  dlg.innerHTML = playerHtml(p, team, loader ? '<p class="note">Ayrıntılar yükleniyor…</p>' : '');
  dlg.showModal();
  if (!loader) return;
  const shown = p.id;
  dlg.dataset.id = shown;
  try {
    const full = await loader(L, p.id);
    if (!dlg.open || dlg.dataset.id !== String(shown)) return;
    const merged = { ...p };
    for (const [k, val] of Object.entries(full)) if (val != null && val !== '' && !(Array.isArray(val) && !val.length)) merged[k] = val;
    dlg.innerHTML = playerHtml(merged, team, '');
  } catch {
    if (dlg.open && dlg.dataset.id === String(shown)) dlg.innerHTML = playerHtml(p, team, '<p class="note">Ek ayrıntı alınamadı.</p>');
  }
}
dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });

// ---------- yönlendirme ----------
function route() {
  clearTimeout(timer);
  token++;
  const parts = decodeURIComponent(location.hash.replace(/^#\/?/, '')).split('/').filter(Boolean);
  const L = byKey(parts[1]);
  document.body.classList.remove('navopen');
  nav.querySelectorAll('.navlink').forEach((a) => a.classList.toggle('on', parts[0] ? a.dataset.k === parts[1] : a.classList.contains('home')));
  window.scrollTo(0, 0);
  if (parts[0] === 'lig' && L) viewLeague(L, parts[2] || 'maclar');
  else if (parts[0] === 'takim' && L && parts[2]) viewTeam(L, parts[2]);
  else viewHome();
}

renderNav();
$('#menu').onclick = () => document.body.classList.toggle('navopen');
window.addEventListener('hashchange', route);
route();
