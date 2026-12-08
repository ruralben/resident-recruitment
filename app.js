/* Rural Resident Recruitment site. Data: data/*.json (built in 1.Claude\Resident Recruitment\build) plus
   live member updates and admin additions from the Google Apps Script in config.js. */
{
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safeUrl = u => /^https?:\/\//i.test(String(u || '')) ? String(u) : '';
const API = (window.RR_CONFIG && window.RR_CONFIG.scriptUrl) || '';
const MON = ['January','February','March','April','May','June','July','August','September','October','November','December'];
const fmtDate = d => { const p = String(d).split('-').map(Number); return p.length > 2 ? `${MON[p[1]-1]} ${p[2]}, ${p[0]}` : p.length > 1 ? `${MON[p[1]-1]} ${p[0]}` : String(d); };
const shortDate = d => { const p = String(d).split('-').map(Number); return p.length > 2 ? `${MON[p[1]-1].slice(0,3)} ${p[2]}, ${p[0]}` : p.length > 1 ? `${MON[p[1]-1].slice(0,3)} ${p[0]}` : String(d); };
const KIND = {article:'Article',report:'Report',research:'Research',program:'Program',event:'Event',video:'Video',tool:'Tool',organization:'Organization','meeting file':'Group file'};
const ORDER = ['red_river_valley','north_lakes','iron_range','lake_superior_north_shore','central_lakes','st_croix_river_valley','minneapolis_st_paul_metro','minnesota_river_valley','prairielands','south_lakes','bluff_country'];
const rank = id => { const i = ORDER.indexOf(id); return i < 0 ? 99 : i; };
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; };

let MIN = [], LINKS = [], PICKS = [], PEOPLE = [], GEO = null, FILES = null, EVENTS = [];
let LIVE = {updates: [], additions: [], people: null};
let PEOPLE_BASE = [];      // data/participants.json: cleaned names, organizations and home towns
let MEET = [];            // every meeting: past (minutes), upcoming (schedule) and any date Ben added
let FILEMAP = {};         // meeting date -> files shared then

/* clear (X) button on every text box */
function addClear(input){
  const b = document.createElement('button'); b.type = 'button'; b.className = 'clear'; b.setAttribute('aria-label', 'Clear'); b.textContent = '×'; b.hidden = !input.value;
  b.addEventListener('click', () => { input.value = ''; b.hidden = true; input.dispatchEvent(new Event('input')); input.focus(); });
  input.addEventListener('input', () => { b.hidden = !input.value; });
  input.parentNode.appendChild(b);
}
document.querySelectorAll('.field input, .field textarea').forEach(addClear);


/* ---------- site themes: colors live in index.html CSS ([data-skin]); words live here ---------- */
const SKIN_KEY = 'bw-skin-resident-recruitment';
const SKINS = {
  '': {},
  northstar: {
    lede: 'A monthly peer group for people who recruit and welcome new residents to rural Minnesota, the North Star State. Bring an update, borrow an idea, and meet the folks doing this work from the Red River to the North Shore.',
    k: 'Next gathering under the North Star', coming: 'On the horizon', where: 'Across the North Star State',
    upd: 'Updates for the {d} meeting', updToday: 'Updates for today’s meeting', tag: 'L’Étoile du Nord.'},
  vikings: {
    lede: 'A monthly huddle for people who recruit and welcome new residents to rural Minnesota. Bring your playbook, borrow a play, and meet the teammates running this offense from the prairie to the pines.',
    k: 'Next kickoff', join: 'Take the field', share: 'Call your play', cta: 'Call a play', coming: 'Upcoming schedule', glinks: 'The playbook',
    where: 'Our home turf', shareh: 'Call your play', send: 'Send in the play', upd: 'Plays called for {d}', updToday: 'Plays called for today’s game', tag: 'Skol!'},
  wild: {
    lede: 'A monthly line change for people who recruit and welcome new residents to rural Minnesota. Lace up, bring an update, and skate with the folks doing this work on every pond from the prairie to the pines.',
    k: 'Next puck drop', join: 'Hit the ice', share: 'Take your shot', cta: 'Take a shot', coming: 'Upcoming games', glinks: 'The bench',
    where: 'Our home ice', shareh: 'Take your shot', send: 'Shoot', upd: 'Shots on goal for {d}', updToday: 'Shots on goal today', tag: 'Let’s play hockey!'},
  twins: {
    lede: 'A monthly lineup of people who recruit and welcome new residents to rural Minnesota. Step up with an update, steal an idea or two, and meet the folks playing small ball from the prairie to the pines.',
    k: 'Next first pitch', join: 'Play ball', share: 'Step up to the plate', cta: 'Step up to bat', coming: 'On deck', glinks: 'The dugout',
    where: 'Our home field', shareh: 'Step up to the plate', send: 'Swing away', upd: 'On the scorecard for {d}', updToday: 'On today’s scorecard', tag: 'Play ball!'},
  wolves: {
    lede: 'A monthly pack of people who recruit and welcome new residents to rural Minnesota. Bring an update, run a play together, and howl with the folks doing this work from the prairie to the pines.',
    k: 'Next tip-off', join: 'Hit the court', share: 'Bring it to the pack', cta: 'Howl it out', coming: 'Upcoming games', glinks: 'The locker room',
    where: 'Pack territory', shareh: 'Bring it to the pack', send: 'Send it to the pack', upd: 'From the pack for {d}', updToday: 'From the pack today', tag: 'Run with the pack.'}
};
const DEFAULT_T = {upd: 'Updates for the {d} meeting', updToday: 'Updates for today’s meeting', tag: ''};
let SKIN = '';
try { SKIN = localStorage.getItem(SKIN_KEY) || ''; } catch (e) {}
if (!SKINS[SKIN]) SKIN = '';
const T = k => (SKINS[SKIN] || {})[k] ?? DEFAULT_T[k];
function applySkin(){
  const root = document.documentElement;
  if (SKIN) root.setAttribute('data-skin', SKIN); else root.removeAttribute('data-skin');
  document.querySelectorAll('[data-t]').forEach(el => { if (el.dataset.def === undefined) el.dataset.def = el.textContent; el.textContent = T(el.dataset.t) ?? el.dataset.def; });
  $('#fan-note').hidden = !['vikings','wild','twins','wolves'].includes(SKIN);
  $('#skin').value = SKIN;
}
$('#skin').addEventListener('change', e => { SKIN = e.target.value; try { if (SKIN) localStorage.setItem(SKIN_KEY, SKIN); else localStorage.removeItem(SKIN_KEY); } catch (x) {} applySkin(); if (MEET.length) renderHome(); });
applySkin();

/* panorama */
(function(){
  let s = 7; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647;
  const pine = (x, y, h, fill) => { const w = h * .42; let d = ''; for (let i = 0; i < 3; i++) { const top = y - h + i * h * .26, base = top + h * .42, ww = w * (.55 + i * .25); d += `M${x} ${top}L${x+ww/2} ${base}L${x-ww/2} ${base}Z`; } return `<path d="${d}" fill="${fill}"/>`; };
  let back = '', front = '', g = '';
  for (let x = 1100; x < 1620; x += 16 + rnd()*10) back += pine(x, 214 + rnd()*8, 70 + rnd()*40, 'var(--pine-far)');
  for (let x = 1290; x < 1620; x += 20 + rnd()*14) front += pine(x, 300 + rnd()*10, 110 + rnd()*70, rnd() > .5 ? 'var(--pine)' : 'var(--pine-2)');
  for (let i = 0; i < 70; i++) { const x = rnd()*560, y = 250 + rnd()*70, h = 8 + rnd()*12; g += `<path d="M${x} ${y}q-3 ${-h/2} -5 ${-h} M${x} ${y}q1 ${-h/2} 1 ${-h-2} M${x} ${y}q4 ${-h/2} 7 ${-h+2}"/>`; }
  $('#pines-back').innerHTML = back; $('#pines-front').innerHTML = front;
  $('#grass').innerHTML = `<g stroke="var(--prairie-2)" stroke-width="2" fill="none" stroke-linecap="round">${g}</g>`;
})();

/* schedule: second Tuesday of each month */
const secondTue = (y, m) => { const d = new Date(y, m, 1); return new Date(y, m, 1 + ((2 - d.getDay() + 7) % 7) + 7, 12, 30); };   // the meeting stays "next" until it ends at 12:30 pm; then its updates live only on its meeting page
const iso = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const UPCOMING = (() => { const now = new Date(); let y = now.getFullYear(), m = now.getMonth(); const out = [];
  while (out.length < 6) { const d = secondTue(y, m); if (d >= now) out.push(d); m++; if (m > 11) { m = 0; y++; } } return out; })();

/* ---------- build the meeting list ---------- */
function buildMeetings(){
  const by = {};
  MIN.forEach(m => by[m.date] = {...m, src:'minutes'});
  UPCOMING.forEach(d => { const k = iso(d); if (!by[k]) by[k] = {date:k, status:'upcoming', title:'Upcoming meeting', src:'schedule'}; });
  LIVE.additions.forEach(a => { if (a.meeting && !by[a.meeting]) by[a.meeting] = {date:a.meeting, status: a.meeting > today() ? 'upcoming' : 'held', title:'Meeting', src:'added'}; });
  LIVE.updates.forEach(u => { if (u.meeting && !by[u.meeting]) by[u.meeting] = {date:u.meeting, status: u.meeting > today() ? 'upcoming' : 'held', title:'Meeting', src:'added'}; });
  MEET = Object.values(by).sort((a, b) => b.date.localeCompare(a.date));
  /* files: attach to the meeting with the same date, else the same month, else the next meeting within 40 days */
  FILEMAP = {};
  if (FILES) FILES.files.forEach(f => { if (!f.date) return; const m = meetingFor(f.date); if (m) (FILEMAP[m] = FILEMAP[m] || []).push(f); });
}
function meetingFor(d){
  if (MEET.some(m => m.date === d)) return d;
  const month = d.slice(0, 7), same = MEET.filter(m => m.date.slice(0, 7) === month);
  if (same.length) return same[same.length - 1].date;
  const t = Date.parse(d.length === 7 ? d + '-01' : d), next = MEET.filter(m => m.date.length > 7 && Date.parse(m.date) >= t && Date.parse(m.date) - t < 40 * 864e5);
  return next.length ? next[next.length - 1].date : '';
}
/* a meeting's agenda: the newest 'agenda' row for that date (title = theme, text = JSON list of items) */
function agendaFor(date, src){
  const a = (src || LIVE.additions).filter(x => x.type === 'agenda' && x.meeting === date).pop(); if (!a) return null;
  let items = []; try { items = JSON.parse(a.text || '[]'); } catch (e) {}
  return Array.isArray(items) && items.length ? {title: a.title || '', items} : null;
}
/* true when the minutes already hold an update from this person: full name anywhere in 'who', or a first-name-only 'who' */
const inMinutes = (name, ups) => { const k = x => String(x || '').toLowerCase().replace(/[^a-z ]/g, '').trim(), n = k(name), first = n.split(' ')[0];
  return !!n && (ups || []).some(u => { const w = k(u.who); return w.includes(n) || w === first; }); };
/* everything known about one meeting, official record plus live additions */
function fullMeeting(date){
  const m = MEET.find(x => x.date === date); if (!m) return null;
  const add = LIVE.additions.filter(a => a.meeting === date), ups = LIVE.updates.filter(u => u.meeting === date);
  const meta = add.filter(a => a.type === 'meeting').pop();
  return {
    ...m,
    title: meta && meta.title ? meta.title : m.title,
    summary: [m.summary, meta && meta.text].filter(Boolean).join(' '),
    updates: [...(m.updates || []), ...add.filter(a => a.type === 'update').map(a => ({who:a.who, org:a.org, text:a.text, link:a.url, added:true})),
              ...ups.filter(u => u.status === 'minuted').map(u => ({who:u.name, org:[u.org, u.town].filter(Boolean).join(', '), text:u.text, link:u.link, added:true}))],
    member: ups.filter(u => u.status === 'approved' && !inMinutes(u.name, m.updates)),   // someone already in the minutes is not repeated
    agenda: agendaFor(date),
    discussion: [...(m.discussion || []), ...add.filter(a => a.type === 'note').map(a => [a.title, a.text].filter(Boolean).join(': '))],
    links: [...(m.links || []), ...add.filter(a => a.type === 'link').map(a => ({url:a.url, title:a.title || a.url, shared_by:a.who, note:a.text}))],
    files: [...(FILEMAP[date] || []), ...add.filter(a => a.type === 'file').map(a => ({title:a.title || 'File', href:a.url, ext:'link', date}))]
  };
}

/* ---------- views and routing ---------- */
const VIEWS = ['home','meetings','map','links','files','people','share','admin'];
function route(){
  const h = decodeURIComponent(location.hash.slice(1)), [v, arg] = h.split('/');
  const view = VIEWS.includes(v) ? v : 'home';
  VIEWS.forEach(x => $('#v-' + x).hidden = x !== view);
  document.querySelectorAll('#tabs a').forEach(a => a.classList.toggle('on', a.dataset.v === view));
  document.body.classList.toggle('home', view === 'home');
  /* other tabs show a short strip: frame it on the lake so the canoe and loon stay whole */
  const pano = document.querySelector('.pano');
  if (pano) { pano.setAttribute('viewBox', view === 'home' ? '0 150 1600 180' : '0 240 1600 90'); pano.setAttribute('preserveAspectRatio', view === 'home' ? 'xMidYMax slice' : 'xMidYMid slice'); }
  if (view === 'meetings') showMeeting(arg);
  if (view === 'admin') adminOpen();
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', route);
const totop = $('#totop');
window.addEventListener('scroll', () => { totop.hidden = window.scrollY < 500; }, {passive:true});
totop.addEventListener('click', () => window.scrollTo({top:0, behavior:'smooth'}));

/* ---------- home ---------- */
function renderHome(){
  const wd = d => d.toLocaleDateString('en-US', {weekday:'long', month:'long', day:'numeric'});
  $('#next-when').textContent = wd(UPCOMING[0]);
  const lim = new Date(); lim.setMonth(lim.getMonth() + 3);
  const meets = UPCOMING.filter((d, i) => i === 0 || d <= lim).map(d => ({k: iso(d), d, meet: true}));
  const evs = (EVENTS || []).filter(e => /^\d{4}-\d{2}-\d{2}$/.test(e.date || '') && (e.until || e.end || e.date) >= today() && e.date <= iso(lim)).map(e => ({k: e.date, d: new Date(e.date + 'T12:00'), e}));
  $('#sched').innerHTML = [...meets, ...evs].sort((a, b) => a.k.localeCompare(b.k)).map(({k, d, e}) => { const end = e && /^\d{4}-\d{2}-\d{2}$/.test(e.end || '') && e.end > e.date ? +e.end.slice(8) : 0;
    const box = `<div class="d"><b${end ? ' class="rng"' : ''}>${d.getDate()}${end ? '–' + end : ''}</b><span>${MON[d.getMonth()].slice(0,3).toUpperCase()}</span></div>`;
    if (e) { const u = safeUrl(e.url), t = esc(e.title || 'Event'); return `<li class="ev">${box}<div><span class="evtag">Event</span> ${u ? `<a href="${esc(u)}" target="_blank" rel="noopener">${t}</a>` : `<b>${t}</b>`}<div class="s">${[e.time, e.where].filter(Boolean).map(esc).join(' · ')}${u ? ` · <a href="${esc(u)}" target="_blank" rel="noopener" class="evlink">Details</a>` : ''}</div></div></li>`; }
    return `<li>${box}<div><span class="evtag zoom">Zoom gathering</span> <a href="#meetings/${k}">${esc(d.toLocaleDateString('en-US', {weekday:'long', month:'long', day:'numeric', year:'numeric'}))}</a><div class="s">${(n => n ? `<a href="#meetings/${k}" style="font-weight:400">${n} member update${n === 1 ? '' : 's'}</a>` : '11:00 am – 12:30 pm')(LIVE.updates.filter(u => u.meeting === k).length)}</div></div></li>`; }).join('');
  const nx = iso(UPCOMING[0]), isToday = nx === today(), nag = agendaFor(nx);
  $('#next-agenda').hidden = !nag;
  if (nag) $('#next-agenda').innerHTML = `<a href="#meetings/${nx}" style="color:#fff;font-weight:700">See the agenda</a>${nag.title ? ': ' + esc(nag.title) : ''}`;
  $('#home-up-h').textContent = isToday ? T('updToday') : T('upd').replace('{d}', shortDate(nx));
  const ups = LIVE.updates.filter(u => u.meeting === nx).sort((a, b) => String(a.submitted).localeCompare(String(b.submitted)));
  $('#home-updates').innerHTML = ups.length ? ups.map(u => { const l = safeUrl(u.link); return `<div class="ucard"><div class="m"><b style="color:var(--ink)">${esc(u.name)}</b>${u.org ? ', ' + esc(u.org) : ''}${u.town ? ' · ' + esc(u.town) : ''}</div><p>${esc(u.text)}${l ? ` <a href="${esc(l)}" target="_blank" rel="noopener">Link</a>` : ''}</p></div>`; }).join('')
    : `<p class="empty">No updates yet for ${esc(fmtDate(nx))}. <a href="#share">Share yours</a> and it shows here right away.</p>`;
  $('#home-up-live').hidden = !API;
}

/* ---------- meetings ---------- */
let curMeeting = '';
function renderMeetingList(){
  const q = $('#m-q').value.trim().toLowerCase();
  const list = MEET.filter(m => !q || JSON.stringify(fullMeeting(m.date)).toLowerCase().includes(q));
  let yr = '', h = '';
  list.forEach(m => { const y = m.date > today() ? 'Upcoming' : m.date.slice(0, 4);
    if (y !== yr) { h += `<li class="yr">${y}</li>`; yr = y; }
    const t = m.status === 'cancelled' ? 'No meeting' : (fullMeeting(m.date).title || 'Meeting notes');
    h += `<li><a href="#meetings/${esc(m.date)}" class="${m.date === curMeeting ? 'on' : ''}"><span class="dt">${esc(fmtDate(m.date))}</span><span class="ti">${esc(t)}</span></a></li>`; });
  $('#m-list').innerHTML = h || '<li class="empty" style="padding:12px">No meetings match.</li>';
  $('#m-count').textContent = `${MIN.length} meetings with minutes, 2020 to now`;
  $('#m-select').innerHTML = MEET.map(m => `<option value="${esc(m.date)}" ${m.date === curMeeting ? 'selected' : ''}>${esc(fmtDate(m.date))}${m.date > today() ? ' (upcoming)' : ''}</option>`).join('');
  const on = $('#m-list a.on'); if (on) on.scrollIntoView({block:'nearest'});
}
function showMeeting(date){
  if (!MEET.length) return;
  if (!date || !MEET.some(m => m.date === date)) date = (MEET.filter(m => m.date <= today())[0] || MEET[0]).date;
  curMeeting = date; renderMeetingList();
  const m = fullMeeting(date), i = MEET.findIndex(x => x.date === date);
  const older = MEET[i + 1], newer = MEET[i - 1];
  const li = arr => arr && arr.length ? `<ul>${arr.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '';
  const link = (u, t) => { u = safeUrl(u); return u ? `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(t || u)}</a>` : esc(t); };
  const up = m.date > today() || (m.date === today() && UPCOMING.some(d => iso(d) === m.date));   // over once it ends at 12:30 pm
  let h = `<div class="mnav">${older ? `<a class="btn ghost small" href="#meetings/${esc(older.date)}">← Earlier: ${esc(shortDate(older.date))}</a>` : '<span></span>'}${newer ? `<a class="btn ghost small" href="#meetings/${esc(newer.date)}">Later: ${esc(shortDate(newer.date))} →</a>` : ''}</div>
    <h2>${esc(fmtDate(m.date))}</h2><p class="lede" style="margin-bottom:6px"><b>${esc(m.status === 'cancelled' ? 'No meeting' : m.title || '')}</b>${up ? ' · 11:00 am – 12:30 pm Central · <a href="https://z.umn.edu/monthlyruralresidentrecruitment" target="_blank" rel="noopener">Zoom</a>' : ''}</p>`;
  if (m.summary) h += `<p>${esc(m.summary)}</p>`;
  if (m.agenda) { const nUp = m.member.length + m.updates.length;
    const plain = m.agenda.items.every(a => !a.time && !a.who && !a.note);
    if (plain) h += `<h4>Agenda${m.agenda.title ? ': ' + esc(m.agenda.title) : ''}</h4><div class="agtext">${m.agenda.items.map(a => { const t = String(a.topic || ''), b = /^[-*•]\s*/.test(t);
      return `<div class="${b ? 'b' : ''}">${esc(b ? t.replace(/^[-*•]\s*/, '') : t)}${/member update/i.test(t) && nUp ? ` <span class="who">· ${nUp} shared below</span>` : ''}</div>`; }).join('')}</div>`;
    else h += `<h4>Agenda${m.agenda.title ? ': ' + esc(m.agenda.title) : ''}</h4><table class="agenda"><tbody>${m.agenda.items.map(a => `<tr><td class="t">${esc(a.time)}</td><td><b>${esc(a.topic)}</b>${a.who ? ` <span class="who">· ${esc(a.who)}</span>` : ''}${/member update/i.test(a.topic) && nUp ? ` <span class="who">· ${nUp} shared below</span>` : ''}${a.note ? `<div class="n">${esc(a.note)}</div>` : ''}</td></tr>`).join('')}</tbody></table>`; }
  if (m.attendees && m.attendees.length) h += `<p class="att"><b>Attended (${m.attendees.length}):</b> ${esc(m.attendees.join(', '))}</p>`;
  if (m.updates.length) h += `<h4>Updates</h4><ul>${m.updates.map(u => `<li><span class="who">${esc(u.who)}</span>${u.org ? ` <span class="org">(${esc(u.org)})</span>` : ''}: ${esc(u.text)}${u.link ? ' ' + link(u.link, 'Link') : ''}${u.added ? ' <span class="tag up">added</span>' : ''}</li>`).join('')}</ul>`;
  if (m.member.length) h += `<h4>Member updates${up ? ' <span class="count" style="font-weight:400">· refreshes every minute</span>' : ''}</h4><ul>${m.member.map(u => `<li><span class="who">${esc(u.name)}</span>${u.org ? ` <span class="org">(${esc(u.org)}${u.town ? ', ' + esc(u.town) : ''})</span>` : ''}: ${esc(u.text)}${u.link ? ' ' + link(u.link, 'Link') : ''}</li>`).join('')}</ul>`;
  if (m.discussion.length) h += `<h4>Discussion</h4>${li(m.discussion)}`;
  if (m.next_steps && m.next_steps.length) h += `<h4>Next steps and announcements</h4>${li(m.next_steps)}`;
  if (m.links.length) h += `<h4>Links shared (${m.links.length})</h4><ul>${m.links.map(l => `<li>${link(l.url, l.title)}${l.shared_by ? ` <span class="org">· ${esc(l.shared_by)}</span>` : ''}${l.note ? ` — ${esc(l.note)}` : ''}</li>`).join('')}</ul>`;
  if (m.files.length) h += `<h4>Files from this meeting (${m.files.length})</h4><ul>${m.files.map(f => `<li>${link(f.href, f.title)} <span class="ext">${esc(f.ext)}</span></li>`).join('')}</ul>`;
  if (up) h += `<div class="panel" style="margin-top:14px"><p style="margin:0">Have news for this meeting? <a href="#share">Share your update</a> and it shows here right away.</p></div>`;
  if (!up && !m.summary && !m.updates.length && !m.links.length && !m.files.length) h += '<p class="empty">No notes were recorded for this meeting.</p>';
  $('#m-detail').innerHTML = h;
}
$('#m-q').addEventListener('input', renderMeetingList);
$('#m-select').addEventListener('change', e => { location.hash = 'meetings/' + e.target.value; });

/* ---------- map ---------- */
let regionFilter = '';
function drawMap(){
  if (!GEO) return;
  const svg = $('#map'); svg.setAttribute('viewBox', GEO.viewBox);
  const dim = id => regionFilter && regionFilter !== 'Statewide' && regionFilter !== id ? 'dim' : '';
  let h = GEO.regions.map(r => `<path d="${esc(r.d)}" fill="${esc(r.color)}" data-r="${esc(r.id)}" class="${dim(r.id)}"><title>${esc(r.name)}</title></path>`).join('');
  const byTown = {}; PEOPLE.forEach(p => { if (p.town && GEO.towns[p.town]) (byTown[p.town] = byTown[p.town] || []).push(p); });
  h += Object.entries(byTown).map(([t, ps]) => { const c = GEO.towns[t], r = 4.5 + 2.2 * Math.sqrt(ps.length);
    return `<g class="${dim(c.r)}"><circle class="pin" cx="${c.x}" cy="${c.y}" r="${r}"><title>${esc(t)}: ${esc(ps.map(p => p.name).join(', '))}</title></circle>${ps.length > 1 ? `<text class="cnt" x="${c.x}" y="${c.y + 3}" text-anchor="middle">${ps.length}</text>` : ''}</g>`; }).join('');
  svg.innerHTML = h;
  svg.querySelectorAll('path[data-r]').forEach(p => p.addEventListener('click', () => setRegion(p.dataset.r)));
  const nSw = PEOPLE.filter(p => p.region === 'Statewide').length;
  $('#regions').innerHTML = `<div class="reg ${regionFilter === 'Statewide' ? 'on' : ''}" data-r="Statewide" role="button" tabindex="0"><i class="flag" role="img" aria-label="Minnesota state flag"></i><div><b>Statewide</b><span>Organizations that serve all of Minnesota, from the Red River to the North Shore</span><em>${nSw} participant${nSw === 1 ? '' : 's'}</em></div></div>` + [...GEO.regions].sort((a, b) => rank(a.id) - rank(b.id)).map(r => { const n = PEOPLE.filter(p => p.region === r.id).length, u = safeUrl(r.url);
    return `<div class="reg ${regionFilter === r.id ? 'on' : ''}" data-r="${esc(r.id)}" role="button" tabindex="0"><i style="background:${esc(r.color)}"></i><div><b>${esc(r.name)}</b><span>${esc(r.tagline)}</span><em>${n ? n + ' participant' + (n === 1 ? '' : 's') : 'No members yet'}${u ? ` · <a href="${esc(u)}" target="_blank" rel="noopener">Guide</a>` : ''}</em></div></div>`; }).join('');
  $('#regions').querySelectorAll('.reg').forEach(b => { const go = e => { if (e.target.closest('a')) return; setRegion(b.dataset.r); };
    b.addEventListener('click', go); b.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(e); } }); });
  const rp = $('#regpeople'), reg = regionFilter === 'Statewide' ? {id:'Statewide', name:'Statewide'} : GEO.regions.find(r => r.id === regionFilter);
  rp.hidden = !reg;
  if (reg) { const ps = PEOPLE.filter(p => p.region === reg.id);
    rp.innerHTML = `<h3>${esc(reg.name)}</h3>${ps.length ? `<ul>${ps.map(p => `<li><b>${esc(p.name)}</b>, ${esc(p.org)}${p.town || p.place ? ' (' + esc(p.town || p.place) + ')' : ''}</li>`).join('')}</ul>` : '<p class="empty">No members from this region yet.</p>'}`; }
}
function setRegion(r){ regionFilter = regionFilter === r ? '' : r; drawMap(); }

/* ---------- links (paged, no endless scroll) ---------- */
/* Home "Featured links" box: Ben's chosen items from Articles and links (matched by title), newest first */
const FEATURED = ['Midwest Nice: Ortiz presentation', "Greater Minnesota's Resident Recruitment Advantage", "Getting to Know Minnesota's Rural Resident Recruitment Initiatives", 'MACS Census 2030 resource', 'Moving to the Country: Unpacking the Persistent Increase in Rural Housing Demand'];
function renderFeatured(){
  const all = allLinks(), box = $('#home-feat'); if (!box) return;
  /* newest first: a meeting link's date, or the month and year in a pick's source (e.g. "September 2021") */
  const when = l => { if (l.date) return l.date; const t = String(l.source || ''), y = (t.match(/\b(19|20)\d{2}\b/) || [''])[0], m = MON.findIndex(n => t.includes(n));
    return y ? `${y}-${String(m + 1 || 0).padStart(2, '0')}` : ''; };
  box.innerHTML = FEATURED.map(t => all.find(l => l.title === t)).filter(Boolean).sort((a, b) => when(b).localeCompare(when(a))).map(l => { const u = safeUrl(l.url);
    const src = l.src === 'pick' ? l.source || '' : [KIND[l.kind] || 'Link', l.shared_by, l.date ? shortDate(l.date) + ' meeting' : ''].filter(Boolean).join(' · ');
    return `<li>${u ? `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(l.title)}</a>` : `<b>${esc(l.title)}</b>`}<span>${esc(src)}</span></li>`; }).join('');
}
let lSrc = '', lPage = 0; const PER = 24;
const allLinks = () => [...PICKS.map(p => ({...p, src:'pick'})), ...LINKS.map(l => ({...l, src:'meeting'})),
  ...LIVE.additions.filter(a => a.type === 'link').map(a => ({url:a.url, title:a.title, note:a.text, shared_by:a.who, date:a.meeting, kind:'article', src:'meeting'}))];
function renderLinks(){
  const q = $('#l-q').value.trim().toLowerCase(), k = $('#l-kind').value, all = allLinks();
  const list = all.filter(l => (!lSrc || l.src === lSrc) && (!k || l.kind === k) && (!q || [l.title, l.note, l.source, l.shared_by, l.url].join(' ').toLowerCase().includes(q)));
  const pages = Math.max(1, Math.ceil(list.length / PER)); lPage = Math.min(lPage, pages - 1);
  $('#l-count').textContent = `${list.length} of ${all.length}`;
  $('#l-list').innerHTML = list.slice(lPage * PER, lPage * PER + PER).map(l => {
    const u = safeUrl(l.url), t = esc(l.title || l.url);
    const meta = l.src === 'pick' ? `<span class="tag pick">Ben's pick</span>${esc(l.source || '')}`
      : `<span class="tag">${esc(KIND[l.kind] || 'Link')}</span>${l.shared_by ? esc(l.shared_by) + ' · ' : ''}<a href="#meetings/${esc(l.date)}">${esc(shortDate(l.date))} meeting</a>`;
    return `<li class="lk">${u ? `<a class="t" href="${esc(u)}" target="_blank" rel="noopener">${t}</a>` : `<span class="t">${t}</span>`}<div class="m">${meta}</div>${l.note ? `<p class="n">${esc(l.note)}</p>` : ''}</li>`; }).join('') || '<li class="empty">No links match.</li>';
  $('#l-pager').innerHTML = pages > 1 ? `<button class="btn ghost small" ${lPage ? '' : 'disabled'} data-p="${lPage - 1}">← Previous</button><span class="count">Page ${lPage + 1} of ${pages}</span><button class="btn ghost small" ${lPage < pages - 1 ? '' : 'disabled'} data-p="${lPage + 1}">Next →</button>` : '';
  $('#l-pager').querySelectorAll('button').forEach(b => b.addEventListener('click', () => { lPage = +b.dataset.p; renderLinks(); window.scrollTo(0, 0); }));
}
function setupLinkFilters(){
  $('#l-src').innerHTML = [['','All'],['pick',"Ben's picks"],['meeting','From meetings']].map(([v, t]) => `<button type="button" class="chip ${v === lSrc ? 'on' : ''}" data-v="${v}">${t}</button>`).join('');
  $('#l-src').querySelectorAll('.chip').forEach(b => b.addEventListener('click', () => { lSrc = b.dataset.v; lPage = 0; setupLinkFilters(); renderLinks(); }));
  const kinds = [...new Set(allLinks().map(l => l.kind).filter(Boolean))].sort(), cur = $('#l-kind').value;
  $('#l-kind').innerHTML = '<option value="">All types</option>' + kinds.map(k => `<option value="${esc(k)}" ${k === cur ? 'selected' : ''}>${esc(KIND[k] || k)}</option>`).join('');
}
$('#l-q').addEventListener('input', () => { lPage = 0; renderLinks(); });
$('#l-kind').addEventListener('change', () => { lPage = 0; renderLinks(); });

/* ---------- files ---------- */
let fGroup = '';
function renderFiles(){
  if (!FILES) return;
  const fmt = b => b > 1e6 ? (b / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1e3)) + ' KB';
  const groups = [...new Set(FILES.files.map(f => f.group))].sort((a, b) => (a === 'Shared at meetings' ? -1 : b === 'Shared at meetings' ? 1 : a.localeCompare(b)));
  if (!fGroup) fGroup = groups[0];
  $('#f-groups').innerHTML = groups.map(g => `<button type="button" class="chip ${g === fGroup ? 'on' : ''}" data-g="${esc(g)}">${esc(g)} (${FILES.files.filter(f => f.group === g).length})</button>`).join('');
  $('#f-groups').querySelectorAll('.chip').forEach(b => b.addEventListener('click', () => { fGroup = b.dataset.g; renderFiles(); }));
  const rows = FILES.files.filter(f => f.group === fGroup).sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const mfor = f => { for (const [d, fs] of Object.entries(FILEMAP)) if (fs.includes(f)) return d; return ''; };
  $('#f-list').innerHTML = `<div class="scroll"><table class="ftable"><tbody>${rows.map(f => { const m = mfor(f);
    return `<tr><td class="n">${m ? `<a href="#meetings/${esc(m)}">${esc(shortDate(m))}</a>` : esc(f.date ? shortDate(f.date) : '')}</td><td><a href="${esc(safeUrl(f.href))}" target="_blank" rel="noopener">${esc(f.title)}</a></td><td class="n"><span class="ext">${esc(f.ext)}</span></td><td class="n">${fmt(f.bytes)}</td></tr>`; }).join('')}</tbody></table></div>`;
}

/* ---------- people ---------- */
/* Ben's People Google Sheet is the master list (names and organizations; read through Apps Script, emails never leave it).
   Each sheet row is matched to data/participants.json by name or the sheet's spelling (aka) to get the home town.
   The cleaned organization is used while the sheet still has the text it was cleaned from (org_src); a new sheet value wins.
   Optional sheet columns Town and Region place new people; otherwise they go under Other. */
function mergePeople(){
  if (!LIVE.people) { PEOPLE = PEOPLE_BASE.filter(p => !p.hide); return; }
  const key = s => String(s || '').toLowerCase().replace(/[^a-z]/g, ''), idx = {};
  PEOPLE_BASE.forEach(p => [p.name, ...(p.aka || [])].forEach(n => { idx[key(n)] = p; }));
  const regs = GEO ? GEO.regions : [], groups = ['Statewide','National','Beyond Minnesota','Researchers','Press','Other'];
  const regionOf = v => { const k = key(v); if (!k) return ''; const r = regs.find(r => key(r.id) === k || key(r.name) === k); return r ? r.id : groups.find(g => key(g) === k) || ''; };
  const seen = new Set();
  PEOPLE = LIVE.people.map(r => {
    const s = idx[key(r.name)]; if (s && (s.hide || seen.has(s))) return null; if (s) seen.add(s);
    const raw = String(r.org || '').trim(), org = !raw || /^https?:/i.test(raw) || (s && (raw === s.org_src || raw === s.org)) ? (s ? s.org : '') : raw;
    const town = String(r.town || '').trim(), reg = regionOf(r.region), t = GEO && GEO.towns[town];
    const loc = t ? {town, region:t.r, place:''}                                                   // a mapped town from the sheet
      : town || reg ? {town:'', region:reg || (s ? s.region : 'Other'), place:town}                  // an unmapped town and/or a region
      : s ? {town:s.town, region:s.region, place:s.place || ''} : {town:'', region:'Other', place:''};
    return {name: s ? s.name : String(r.name).trim(), org, ...loc};
  }).filter(Boolean);
}
const byLast = (a, b) => { const k = n => { const w = String(n).trim().split(/\s+/); return (w[w.length - 1] + ' ' + w.join(' ')).toLowerCase(); }; return k(a.name).localeCompare(k(b.name)); };   // last name, then full name
function renderPeople(){
  const q = $('#p-q').value.trim().toLowerCase();
  const list = PEOPLE.filter(p => !q || [p.name, p.org, p.town, p.place].join(' ').toLowerCase().includes(q));
  $('#p-count').textContent = `${list.length} of ${PEOPLE.length} people`;
  const col = {}; (GEO ? GEO.regions : []).forEach(r => col[r.id] = r.color);
  const groups = [...(GEO ? [...GEO.regions].sort((a, b) => rank(a.id) - rank(b.id)).map(r => [r.id, r.name]) : []), ['Statewide','Statewide'], ['National','National'], ['Beyond Minnesota','Beyond Minnesota'], ['Researchers','Researchers'], ['Press','Press'], ['Other','Other']];
  $('#p-list').innerHTML = groups.map(([id, name]) => { const ps = list.filter(p => p.region === id).sort(byLast); if (!ps.length) return '';
    return `<div class="pg"><h3>${id === 'Statewide' ? '<i class="flag" role="img" aria-label="Minnesota state flag"></i>' : col[id] ? `<i style="background:${esc(col[id])}"></i>` : ''}${esc(name)}</h3><ul>${ps.map(p => `<li><b>${esc(p.name)}</b>${p.org ? `<br><span>${esc(p.org)}${p.town ? ', ' + esc(p.town) : p.place ? ', ' + esc(p.place) : ''}</span>` : ''}</li>`).join('')}</ul></div>`; }).join('') || '<p class="empty">No one matches.</p>';
}
$('#p-q').addEventListener('input', renderPeople);

/* ---------- share an update ---------- */
function setupShare(){
  $('#share-off').hidden = !!API; $('#share-form').hidden = !API;
  const past = MEET.filter(m => m.date <= today() && m.date.length > 7).slice(0, 3);
  $('#s-meeting').innerHTML = UPCOMING.map((d, i) => `<option value="${iso(d)}">${esc(fmtDate(iso(d)))}${i === 0 ? ' (next meeting)' : ''}</option>`).join('') + past.map(m => `<option value="${esc(m.date)}">${esc(fmtDate(m.date))} (past)</option>`).join('');
}
$('#share-form').addEventListener('submit', async e => {
  e.preventDefault();
  const v = id => $(id).value.trim(), msg = $('#s-msg'); msg.className = 'msg';
  if (!v('#s-name')) { msg.textContent = 'Please add your name.'; return; }
  if (v('#s-text').length < 10) { msg.textContent = 'Please write a sentence or two about your update.'; return; }
  if (v('#s-link') && !/^https?:\/\/\S+\.\S+/i.test(v('#s-link'))) { msg.textContent = 'Links need to start with https://'; return; }
  $('#s-go').disabled = true; msg.textContent = 'Sending…';
  try {
    const r = await fetch(API, {method:'POST', body:JSON.stringify({action:'submit', name:v('#s-name'), org:v('#s-org'), town:v('#s-town'), meeting:$('#s-meeting').value, text:v('#s-text'), link:v('#s-link'), email:v('#s-email'), website:$('#s-website').value})}).then(r => r.json());
    if (!r.ok) throw new Error(r.error);
    const md = $('#s-meeting').value;
    $('#share-form').reset(); document.querySelectorAll('#share-form .clear').forEach(b => b.hidden = true); setupShare();
    msg.className = 'msg ok'; msg.innerHTML = `Thank you! Your update is on the <a href="#meetings/${esc(md)}">${esc(fmtDate(md))} meeting page</a>. Ben adds it to the official minutes.`;
    refreshLive();
  } catch (err) { msg.textContent = 'That did not go through. Please try again, or email your update to benw@umn.edu.'; }
  $('#s-go').disabled = false;
});

/* ---------- hidden admin panel (#admin) ---------- */
let AKEY = '', ADATA = null, aTab = 'approved';
try { AKEY = sessionStorage.getItem('rr-admin') || ''; } catch (e) {}
const amsg = t => { $('#a-msg').textContent = t || ''; };
async function adminLoad(){
  if (!API) { $('#a-login-msg').textContent = 'The Google Apps Script address is not set yet (site/config.js).'; return; }
  try { const r = fixDates(await fetch(`${API}?action=admin&key=${encodeURIComponent(AKEY)}`).then(r => r.json()));
    if (!r.ok) throw new Error(r.error);
    ADATA = r; $('#a-login').hidden = true; $('#a-main').hidden = false; adminRender();
  } catch (e) { AKEY = ''; try { sessionStorage.removeItem('rr-admin'); } catch (x) {} $('#a-login').hidden = false; $('#a-main').hidden = true; $('#a-login-msg').textContent = 'That key did not work.'; }
}
function adminOpen(){ if (AKEY && !ADATA) adminLoad(); else if (ADATA) adminRender(); }
async function apost(body){
  amsg('Saving…');
  try { const r = await fetch(API, {method:'POST', body:JSON.stringify({...body, key:AKEY})}).then(r => r.json()); if (!r.ok) throw new Error(r.error);
    amsg('Saved.'); await adminLoad(); await loadLive(); return true; } catch (e) { amsg('Could not save: ' + (e.message || 'error')); return false; }
}
function meetingOptions(sel){ return MEET.map(m => `<option value="${esc(m.date)}" ${m.date === sel ? 'selected' : ''}>${esc(fmtDate(m.date))}${m.date > today() ? ' (upcoming)' : ''}</option>`).join(''); }
function adminRender(){
  if (!ADATA) return;
  const ups = ADATA.updates || [], by = s => ups.filter(u => (u.status || 'pending') === s);
  if (aTab === 'minuted') aTab = 'approved';
  const tabs = [['approved', `New updates (${by('approved').length})`], ['agenda', 'Agenda'], ['add', 'Add to a meeting'], ['added', `Added items (${(ADATA.additions || []).filter(a => a.type !== 'agenda').length})`], ['rejected', `Hidden (${by('rejected').length})`], ...(by('pending').length ? [['pending', `Held (${by('pending').length})`]] : [])];
  $('#a-tabs').innerHTML = tabs.map(([k, t]) => `<button type="button" class="chip ${k === aTab ? 'on' : ''}" data-k="${k}">${esc(t)}</button>`).join('');
  $('#a-tabs').querySelectorAll('.chip').forEach(b => b.addEventListener('click', () => { aTab = b.dataset.k; adminRender(); }));
  const body = $('#a-body');
  if (['pending','approved','rejected'].includes(aTab)) {
    const st = aTab, card = (u, s) => `<div class="acard" data-id="${esc(u.id)}">
      <div><b>${esc(u.name)}</b>${u.org ? ', ' + esc(u.org) : ''}${u.town ? ' · ' + esc(u.town) : ''} <span class="count">· sent ${esc(String(u.submitted).slice(0, 10))}${u.email ? ' · ' + esc(u.email) : ''}</span></div>
      <textarea aria-label="Update text">${esc(u.text)}</textarea>${u.link ? `<div class="count">Link: ${esc(u.link)}</div>` : ''}
      <div class="row"><label class="count">Meeting <select class="a-meet">${meetingOptions(u.meeting)}</select></label>
        ${s === 'minuted' ? '<button class="btn ghost small" data-s="approved">Remove from minutes</button>' : s !== 'approved' ? '<button class="btn small" data-s="approved">Show on site</button>' : ''}
        ${s !== 'minuted' ? '<button class="btn small maroon" data-s="minuted">Add to minutes</button>' : ''}
        <button class="btn ghost small" data-act="save">Save edits</button>
        ${s !== 'rejected' ? '<button class="btn ghost small" data-s="rejected">Hide</button>' : ''}
      </div></div>`;
    const list = by(st), done = st === 'approved' ? by('minuted').sort((a, b) => String(b.meeting).localeCompare(String(a.meeting))) : [];
    body.innerHTML = (list.length ? list.map(u => card(u, st)).join('') : `<p class="empty">${st === 'approved' ? 'No new updates to review.' : 'Nothing here.'}</p>`)
      + (done.length ? `<details class="apprv"><summary>Approved, in the minutes (${done.length})</summary>${done.map(u => `<details class="apone"><summary><span class="d">${esc(fmtDate(u.meeting))}</span> · <b>${esc(u.name)}</b>${u.org ? ', ' + esc(u.org) : ''}</summary>${card(u, 'minuted')}</details>`).join('')}</details>` : '');
    body.querySelectorAll('.acard').forEach(c => {
      const id = c.dataset.id, meet = () => c.querySelector('.a-meet').value;
      c.querySelectorAll('[data-s]').forEach(b => b.addEventListener('click', async () => { await apost({action:'edit', id, text:c.querySelector('textarea').value, meeting:meet()}); await apost({action:'status', id, status:b.dataset.s, meeting:meet()}); }));
      c.querySelector('[data-act=save]').addEventListener('click', () => apost({action:'edit', id, text:c.querySelector('textarea').value, meeting:meet()}));
    });
  } else if (aTab === 'add') {
    const last = (MEET.find(m => m.date < today() && m.date.length > 7) || {}).date, addDates = [last, ...UPCOMING.slice(0, 4).map(iso)].filter(Boolean);
    if (!addMeet) addMeet = iso(UPCOMING[0]);
    const nAdd = d => (ADATA.additions || []).filter(a => a.meeting === d && a.type !== 'agenda').length;
    body.innerHTML = `<form class="form" id="a-add" novalidate>
      <div class="wide"><label>Meeting</label>${calTiles(addDates, addOther ? '' : addMeet, d => d === last ? 'Last meeting' : nAdd(d) ? nAdd(d) + ' added' : '', {on: addOther})}</div>
      <div class="wide" ${addOther ? '' : 'hidden'}><label for="a-new">Other date (YYYY-MM-DD)</label><div class="field"><input id="a-new" type="text" placeholder="2027-01-12" maxlength="10"></div></div>
      <div><label for="a-type">What are you adding?</label><select id="a-type"><option value="update">Member update</option><option value="link">Link or article</option><option value="file">File (link to Drive or web)</option><option value="note">Discussion note</option><option value="meeting">Meeting title and summary</option></select></div>
      <div><label for="a-title">Title</label><div class="field"><input id="a-title" type="text" maxlength="200"></div></div>
      <div><label for="a-who">Who</label><div class="field"><input id="a-who" type="text" maxlength="80"></div></div>
      <div><label for="a-org">Organization</label><div class="field"><input id="a-org" type="text" maxlength="120"></div></div>
      <div class="wide"><label for="a-url">Web address</label><div class="field"><input id="a-url" type="url" placeholder="https://"></div></div>
      <div class="wide"><label for="a-text">Text</label><div class="field"><textarea id="a-text" maxlength="4000"></textarea></div></div>
      <div class="wide"><button class="btn maroon" type="submit">Add to the meeting record</button></div></form>`;
    body.querySelectorAll('.field input, .field textarea').forEach(addClear);
    onTiles(body, d => { addOther = d === 'other'; if (!addOther) addMeet = d;
      body.querySelectorAll('.caltile').forEach(b => b.setAttribute('aria-pressed', String(addOther ? b.dataset.d === 'other' : b.dataset.d === addMeet)));
      $('#a-new').closest('.wide').hidden = !addOther; if (addOther) $('#a-new').focus(); });
    $('#a-add').addEventListener('submit', e => { e.preventDefault();
      const meeting = addOther ? $('#a-new').value.trim() : addMeet;
      if (!/^\d{4}-\d{2}(-\d{2})?$/.test(meeting)) { amsg('Pick a meeting or type a date like 2027-01-12.'); return; }
      apost({action:'add', meeting, type:$('#a-type').value, title:$('#a-title').value, url:$('#a-url').value, who:$('#a-who').value, org:$('#a-org').value, text:$('#a-text').value}); });
  } else if (aTab === 'agenda') {
    renderAgendaEditor(body);
  } else if (aTab === 'added') {
    const adds = [...(ADATA.additions || [])].filter(a => a.type !== 'agenda').sort((a, b) => String(b.meeting).localeCompare(String(a.meeting)));
    body.innerHTML = adds.length ? adds.map(a => `<div class="acard"><span class="tag">${esc(a.type)}</span><a href="#meetings/${esc(a.meeting)}">${esc(fmtDate(a.meeting))}</a> · <b>${esc(a.title || a.who || '')}</b> ${esc(a.text || '')} ${a.url ? esc(a.url) : ''}<div class="row"><button class="btn ghost small" data-id="${esc(a.id)}">Remove</button></div></div>`).join('') : '<p class="empty">Nothing added yet.</p>';
    body.querySelectorAll('[data-id]').forEach(b => b.addEventListener('click', () => apost({action:'remove', id:b.dataset.id})));
  }
}
/* ---------- calendar tiles for picking a meeting in the admin panel ---------- */
const WD = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
function calTiles(dates, sel, status, other){
  return `<div class="caltiles" role="group" aria-label="Meetings">${dates.map(d => { const p = d.split('-').map(Number), dt = new Date(p[0], p[1] - 1, p[2]);
    return `<button type="button" class="caltile" data-d="${esc(d)}" aria-pressed="${d === sel}" aria-label="${esc(fmtDate(d))}"><span class="mo">${MON[p[1] - 1].slice(0, 3).toUpperCase()} ${p[0]}</span><span class="dy">${p[2]}</span><span class="wk">${d === today() ? 'Today' : WD[dt.getDay()]}</span><span class="st">${status ? status(d) : ''}</span></button>`; }).join('')}${other ? `<button type="button" class="caltile other" data-d="other" aria-pressed="${other.on}"><span class="mo">OTHER</span><span class="dy">…</span><span class="wk">date</span><span class="st"></span></button>` : ''}</div>`;
}
const onTiles = (root, fn) => root.querySelectorAll('.caltile').forEach(b => b.addEventListener('click', () => fn(b.dataset.d)));
let addMeet = '', addOther = false;
/* ---------- agenda editor (admin): one box to paste the agenda into ---------- */
/* Stored through the script's 'agenda' action as one item per line (up to 30 lines, 200 characters each). */
const AG_MAX_LINES = 30, AG_MAX_LEN = 200;
/* Icebreakers: Minnesota-themed or reflective. s = season they suit (w winter, p spring, u summer, f fall); none = any time. */
const ICEBREAKERS = [
  {q:'What’s your go-to hotdish, and who taught you to make it?'},
  {q:'Which Minnesota lake, trail or small town would you send a newcomer to first?'},
  {q:'Lefse, wild rice soup or bars: which would you bring to welcome a new neighbor?'},
  {q:'What’s the best “Minnesota nice” moment you’ve seen a newcomer experience?'},
  {q:'What’s your favorite thing about winter in your town? (There has to be one.)', s:'w'},
  {q:'If your town had its own State Fair food on a stick, what would it be?', s:'u'},
  {q:'What’s the most Minnesotan thing you did this past month?'},
  {q:'Which local festival or event would you take a visitor to first, and why?'},
  {q:'What’s a hidden gem in your region that even longtime residents miss?'},
  {q:'Up north, out west or down south: where did you grow up, and what brought you here?'},
  {q:'Duck, duck, gray duck: what’s one Minnesota quirk you had to explain to a newcomer?'},
  {q:'What does your town do especially well when the snow flies?', s:'w'},
  {q:'What season is your community at its best, and how do you show it off to newcomers?'},
  {q:'Which fall tradition in your area should every newcomer try once?', s:'f'},
  {q:'What’s your favorite spot to watch the leaves turn in your region?', s:'f'},
  {q:'What’s the first sign of spring in your town?', s:'p'},
  {q:'Where would you take a newcomer on a perfect summer evening?', s:'u'},
  {q:'What winter tradition in your community do newcomers end up loving?', s:'w'},
  {q:'Think of your first week where you live now. Who made you feel welcome, and how?'},
  {q:'What’s one small welcoming gesture that made a big difference for someone you know?'},
  {q:'What do you wish someone had told you when you moved to your community?'},
  {q:'What’s one thing a newcomer taught your community recently?'},
  {q:'What’s a recent win, big or small, in your recruitment or welcoming work?'},
  {q:'What question do you hear most from people thinking about moving to your area?'},
  {q:'If you had one extra hour a week for this work, what would you do with it?'},
  {q:'What’s one idea you borrowed from another community that worked?'},
  {q:'What story do you tell about your town that makes people want to stay?'},
  {q:'What surprised you most about the people moving to your area this year?'},
  {q:'Who’s a newcomer in your community doing something great?'},
  {q:'What would your community’s welcome basket include if money were no object?'},
  {q:'Describe your town in three words a newcomer would use.'},
  {q:'What’s one barrier to staying in your community you’d fix tomorrow if you could?'},
  {q:'What book, podcast or article changed how you think about rural places?'},
  {q:'Where’s the best seat in your town to watch the world go by?'},
  {q:'Boomerangs or brand-new residents: who’s moving to your area lately, and why?'},
  {q:'What’s the best advice about small-town life you’ve ever been given?'},
  {q:'What are you looking forward to this season, at work or at home?'},
  {q:'What’s a place in your town that feels like a living room for the community?'}
];
const seasonOf = d => { const m = +String(d).slice(5, 7); return [12,1,2,3].includes(m) ? 'w' : [4,5].includes(m) ? 'p' : [6,7,8].includes(m) ? 'u' : 'f'; };
/* five suggestions for a meeting: skips questions already used in saved agendas, puts in-season ones first, changes with "Show different questions" */
function icebreakersFor(date, round){
  const used = (ADATA.additions || []).filter(a => a.type === 'agenda').map(a => String(a.text || '')).join(' ');
  const season = seasonOf(date), pool = ICEBREAKERS.filter(x => !used.includes(x.q) && (!x.s || x.s === season));
  let seed = [...String(date)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) + round * 9973;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const shuffled = pool.map(x => [rnd() - (x.s ? .35 : 0), x]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
  return shuffled.slice(0, 5).map(x => x.q);
}
let AG = null, agDirty = false, agRound = 0, agIdeas = false;
const agToText = a => a ? a.items.map(x => [[x.time, x.topic].filter(Boolean).join(' '), x.who ? '— ' + x.who : '', x.note ? '\n' + x.note : ''].filter(Boolean).join(' ')).join('\n') : '';
/* a saved agenda opens read-only; a meeting without one opens ready to paste */
function agLoad(date){ const a = agendaFor(date, ADATA.additions || []); AG = {meeting:date, text:agToText(a), saved:!!a, editing:!a}; agDirty = false; agRound = 0; agIdeas = !a; }
function renderAgendaEditor(body){
  if (!AG) agLoad(iso(UPCOMING[0]));
  const head = `<div class="form" style="max-width:none;grid-template-columns:minmax(0,1fr)">
      <div><label>Meeting</label>${calTiles(UPCOMING.slice(0, 6).map(iso), AG.meeting, d => agendaFor(d, ADATA.additions || []) ? '✓ Agenda' : 'No agenda')}</div></div>
    <p class="count" style="margin:10px 0 6px">${AG.saved ? (AG.editing ? 'Editing the saved agenda.' : 'Saved agenda.') : 'No agenda saved for this meeting yet.'} <a href="#meetings/${esc(AG.meeting)}">View the meeting page</a></p>`;
  if (!AG.editing) {
    body.innerHTML = head + `<div class="agtext">${AG.text.split('\n').filter(l => l.trim()).map(l => `<div>${esc(l)}</div>`).join('')}</div>
      <div class="row" style="display:flex;flex-wrap:wrap;gap:8px;margin-top:12px">
        <button type="button" class="btn maroon small" id="ag-edit">Edit agenda</button>
        <button type="button" class="btn ghost small" id="ag-del">Delete agenda</button></div>`;
    onTiles(body, d => { agLoad(d); renderAgendaEditor(body); });
    $('#ag-edit').addEventListener('click', () => { AG.editing = true; agIdeas = false; renderAgendaEditor(body); const b = $('#ag-text'); if (b) b.focus(); });
    $('#ag-del').addEventListener('click', async () => { if (!confirm(`Delete the agenda for ${fmtDate(AG.meeting)}?`)) return; if (await apost({action:'agenda', meeting:AG.meeting, items:[]})) { agLoad(AG.meeting); renderAgendaEditor(body); } });
    return;
  }
  const ideas = agIdeas ? icebreakersFor(AG.meeting, agRound) : [];
  body.innerHTML = head + `
    ${agIdeas ? `<div class="panel icebox"><div class="bar" style="margin:0 0 6px"><h3 style="margin:0">Icebreaker ideas for ${esc(shortDate(AG.meeting))}</h3><button type="button" class="btn ghost small" id="ag-more">Show different questions</button><button type="button" class="btn ghost small" id="ag-hide">Hide</button></div>
      ${ideas.length ? `<ul class="ice">${ideas.map((q, i) => `<li><span>${esc(q)}</span><button type="button" class="btn ghost small" data-ice="${i}">Add to agenda</button></li>`).join('')}</ul>` : '<p class="empty">You have used every icebreaker on the list. Ask Claude for more.</p>'}</div>`
      : `<p style="margin:0 0 8px"><button type="button" class="btn ghost small" id="ag-show">Icebreaker ideas</button></p>`}
    <div class="field" style="max-width:none"><textarea id="ag-text" class="agbox" spellcheck="true" placeholder="Paste the agenda here, one item per line.">${esc(AG.text)}</textarea></div>
    <p class="count" id="ag-count" style="margin:6px 0 0"></p>
    <div class="row" style="display:flex;flex-wrap:wrap;gap:8px;margin-top:10px">
      <button type="button" class="btn maroon small" id="ag-save">Submit</button>
      <button type="button" class="btn ghost small" id="ag-discard">Discard</button></div>`;
  const box = $('#ag-text'); addClear(box);
  const lines = () => box.value.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const count = () => { const ls = lines(), long = ls.filter(l => l.length > AG_MAX_LEN).length;
    $('#ag-count').textContent = `${ls.length} line${ls.length === 1 ? '' : 's'}` + (ls.length > AG_MAX_LINES ? ` · only ${AG_MAX_LINES} lines fit` : '') + (long ? ` · ${long} line${long === 1 ? ' is' : 's are'} over ${AG_MAX_LEN} characters` : ''); };
  box.addEventListener('input', () => { AG.text = box.value; agDirty = true; count(); }); count();
  onTiles(body, d => { if (d === AG.meeting) return; if (agDirty && !confirm('Leave without submitting? Your changes will be discarded.')) return; agLoad(d); renderAgendaEditor(body); });
  const more = $('#ag-more'); if (more) more.addEventListener('click', () => { agRound++; renderAgendaEditor(body); });
  const hide = $('#ag-hide'); if (hide) hide.addEventListener('click', () => { agIdeas = false; renderAgendaEditor(body); });
  const show = $('#ag-show'); if (show) show.addEventListener('click', () => { agIdeas = true; renderAgendaEditor(body); });
  body.querySelectorAll('[data-ice]').forEach(b => b.addEventListener('click', () => {
    const line = 'Icebreaker: ' + ideas[+b.dataset.ice];
    AG.text = AG.text.trim() ? AG.text.replace(/\s*$/, '') + '\n' + line : line; agDirty = true; renderAgendaEditor(body); amsg('Added. Move it where you like, then Submit.'); }));
  $('#ag-discard').addEventListener('click', () => {
    if (agDirty && !confirm('Discard your changes?')) return;
    agLoad(AG.meeting); renderAgendaEditor(body); amsg(AG.saved ? 'Changes discarded.' : ''); });
  $('#ag-save').addEventListener('click', async () => {
    const ls = lines();
    if (!ls.length) { amsg('The box is empty. Paste the agenda, or Discard.'); return; }
    if (ls.length > AG_MAX_LINES) { amsg(`That is ${ls.length} lines; ${AG_MAX_LINES} fit. Combine a few lines and submit again.`); return; }
    if (ls.some(l => l.length > AG_MAX_LEN)) { amsg(`Lines can be up to ${AG_MAX_LEN} characters. Split the long ones and submit again.`); return; }
    if (await apost({action:'agenda', meeting:AG.meeting, title:'', items:ls.map(topic => ({topic}))})) { agLoad(AG.meeting); renderAgendaEditor(body); amsg('Agenda saved.'); } });
}
const unlock = () => { AKEY = $('#a-key').value.trim(); if (!AKEY) return; try { sessionStorage.setItem('rr-admin', AKEY); } catch (x) {} adminLoad(); };
$('#a-unlock').addEventListener('click', unlock);
$('#a-key').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); unlock(); } });
$('#a-refresh').addEventListener('click', () => { adminLoad(); loadLive(); });
$('#a-lock').addEventListener('click', () => { AKEY = ''; ADATA = null; try { sessionStorage.removeItem('rr-admin'); } catch (x) {} $('#a-key').value = ''; $('#a-main').hidden = true; $('#a-login').hidden = false; });

/* ---------- load ---------- */
function renderAll(){ mergePeople(); buildMeetings(); renderHome(); setupLinkFilters(); renderLinks(); renderFeatured(); renderFiles(); renderPeople(); drawMap(); setupShare(); route(); }
/* Google Sheets can turn a meeting date into a date-time (2026-12-08T06:00:00.000Z, midnight Central); keep just the day */
const fixDates = r => { [...(r.updates || []), ...(r.additions || [])].forEach(x => { const s = String(x.meeting || ''); if (/^\d{4}-\d{2}-\d{2}T/.test(s)) x.meeting = s.slice(0, 10); }); return r; };
async function fetchLive(){
  const r = fixDates(await fetch(`${API}?action=public&t=${Date.now()}`).then(r => r.json()));
  if (!r.ok) return false;
  const next = {updates:r.updates || [], additions:r.additions || [], people:Array.isArray(r.people) && r.people.length ? r.people : null}, changed = JSON.stringify(next) !== JSON.stringify(LIVE);
  LIVE = next; return changed;
}
async function loadLive(){
  if (!API) return;
  try { if (await fetchLive()) renderAll(); } catch (e) {}
}
/* during a meeting people watch updates arrive: refresh about once a minute while the page is open, without moving the page */
async function refreshLive(){
  if (!API) return;
  try { if (!(await fetchLive())) return; } catch (e) { return; }
  const y = window.scrollY, h = decodeURIComponent(location.hash.slice(1)).split('/')[0];
  mergePeople(); buildMeetings(); renderHome(); setupLinkFilters(); renderLinks(); renderPeople(); drawMap();
  if (h === 'meetings') showMeeting(curMeeting);
  window.scrollTo(0, y);
}
setInterval(() => { if (document.visibilityState === 'visible') refreshLive(); }, 60000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refreshLive(); });
const get = u => fetch(u).then(r => { if (!r.ok) throw new Error(u); return r.json(); });
/* data files carry the same ?v= as app.js in index.html, so a new version reaches visitors right away */
const DV = ((document.querySelector('script[src^="app.js"]') || {}).src || '').split('v=')[1] || '';
Promise.all([...['minutes','links','picks','participants','regions','files'].map(n => get(`data/${n}.json${DV ? '?v=' + DV : ''}`)), get(`data/events.json${DV ? '?v=' + DV : ''}`).catch(() => [])])
  .then(([mi, li, pk, pe, geo, fi, ev]) => { MIN = mi; LINKS = li; PICKS = pk; PEOPLE_BASE = pe; PEOPLE = pe.filter(p => !p.hide); GEO = geo; FILES = fi; EVENTS = ev; renderAll(); loadLive(); })
  .catch(() => { $('#m-detail').innerHTML = '<p class="empty">The page data could not be loaded. Please reload.</p>'; route(); });
}
