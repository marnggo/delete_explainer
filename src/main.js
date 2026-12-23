import { gsap } from 'gsap';
import { Drive, PIECES } from './drive.js';
import { STORED, EXTRA, src, fileName } from './photos.js';
import { IDEAS, discover } from './ideas.js';
import { createGuide } from './guide.js';

const $ = (q, el = document) => el.querySelector(q);
const main = $('#main'); const body = document.body; const toastEl = $('#toast'); const canvas = $('#scene');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const phone = matchMedia('(max-width: 860px)');
const PAGES = { playground: 'Playground', erase: 'Erase for good', sources: 'Sources' };
const NUMBER = ['none', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const word = (n) => NUMBER[n] ?? String(n);

const ICON = {
  drive: 'M5 5h14l2.5 8v5a1 1 0 0 1-1 1h-17a1 1 0 0 1-1-1v-5zM2.5 13h19M6.5 16h.01M10 16h.01',
  done: 'M5 12.5l4.5 4.5L19 7.5',
};
const icon = (n) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICON[n]}"/></svg>`;
// The playground is worked by hand, so its actions are quiet text links beside the picture.
const link = (href, ico, label) => `<a class="button" href="${href}">${icon(ico)}${label}</a>`;
const quiet = (action, label) => `<button class="text-button" data-action="${action}">${label}</button>`;
const quietLink = (href, label) => `<a class="text-button" href="${href}">${label}</a>`;
const why = (text, ask = 'Why?') => `<details class="why"><summary class="text-button">${ask}</summary><p>${text}</p></details>`;
const pieces = (list, id) => {
  const mine = list.filter((d) => d?.id === id).length;
  return `<div class="pieces${mine ? '' : ' lost'}" role="img" aria-label="${mine} of twelve squares still hold ${fileName(id)}">${list.map((d) => (d ? `<i style="background-image:url(${src(d.id)});background-position:${(d.piece % 4) / 3 * 100}% ${Math.floor(d.piece / 4) / 2 * 100}%"></i>` : '<i></i>')).join('')}</div>`;
};

// Every scene call goes through here, so the page still works when 3D cannot start.
let scene = new Proxy({}, { get: (_, k) => (k === 'tied' ? null : () => null) });
let toastTimer; let clearTimer; let motionOn = !reduced;
function toast(text) {
  toastEl.textContent = text; toastEl.classList.add('on');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => toastEl.classList.remove('on'), 4200);
}

let entrance;
/** Bring new text in. The last entrance must stop first: GSAP measures removed elements by putting them back in the page. */
function render(el, html) { entrance?.kill(); el.innerHTML = html; }
function enter(targets) {
  if (!reduced) entrance = gsap.from(targets, { opacity: 0, y: 14, duration: 0.55, stagger: 0.05, ease: 'power3.out', clearProps: 'all' });
}

// ---- The playground ----
// linked: the photo that was just saved, whose threads are shown in place of those of the chosen photo.
const NEW = { id: 'coast', latest: null, linked: null, found: null, view: 'drive', touched: false };
const play = { drive: new Drive(STORED), gap: 1, ...NEW };
const ideas = new Set();
let page = 'playground';

// Both views show every sheet, so whatever changes can be seen from either one.
const VIEWS = {
  drive: { layers: ['drive', 'squares', 'table', 'folder'], layout: 'stack' },
  files: { layers: ['squares', 'table', 'folder'], layout: 'row' },
};
const squaresWord = (n) => `${word(n)} ${n === 1 ? 'square' : 'squares'}`;
const overwrote = (lost) => lost.map(([x, n]) => `${squaresWord(n)} of ${fileName(x)}`).join(' and ');

// The Drive tab opens with how that type of drive treats a deleted photo.
const HABIT = {
  disk: 'A hard disk leaves a deleted photo in its squares until something else is saved there.',
  ssd: 'A solid state drive usually clears the squares of a deleted photo by itself, soon after you delete it.',
};
/** What the panel says about the chosen photo. */
function say() {
  const { drive, id, found, touched } = play; const f = fileName(id); const s = drive.status(id); const ssd = drive.type === 'ssd'; const left = drive.readable(id);
  const back = quiet('close', 'Back to the drive');
  if (found) {
    const n = found.count;
    if (n === PIECES) return { title: 'The whole photo came back', text: 'Nothing had been saved over it since you deleted it.', main: back,
      why: why('A recovery program read all twelve squares and joined them together. If this happens to you, use the computer as little as possible until the file is back, because any new file could land on it.', 'What if it happens to me?') };
    if (n) return { title: `Only ${squaresWord(n)} came back`, text: `Newer photos have overwritten the other ${word(PIECES - n)}.`, main: back,
      why: why('The recovery program can only read what a square holds now. A real program would often show a damaged picture like this, or fail to open the file at all.') };
    return { title: 'Nothing came back', text: 'None of the twelve squares hold that photo any more.', main: back,
      why: why(ssd ? 'The drive wiped them after you deleted the photo. Some drives take longer to do this, so trying straight away is still worthwhile, and a backup is safer.' : 'Saving over a square once is enough to replace what a hard disk kept there.') };
  }
  if (s === 'saved') return { main: quiet('delete', `Delete ${f}`),
    title: touched ? 'This photo is saved' : 'What happens when you delete a file?',
    text: play.view === 'drive' ? `${HABIT[drive.type]} ${phone.matches ? 'Delete a photo to try it.' : 'Drag a photo into the trash can to try it.'}` : touched ? `${f} has a line in the file table, and that line points to its twelve squares.` : phone.matches ? 'Choose any photo, delete it, and try to get it back.' : 'Drag any photo into the trash can, save new ones over it, and try to get it back.',
    why: why('The folder shows your photo, the file table remembers where it is kept, and the drive holds the picture in small squares. These are example photos, so your own files are safe.', 'How does it work?') };
  const recover = quiet('recover', `Recover ${f}`);
  if (left === PIECES) return ssd
    ? { title: 'This drive clears up by itself', text: 'The squares can still be read for a moment.', main: recover, why: why('Windows tells a solid state drive which squares are free, and the drive can wipe them without waiting for a new file. How soon it does so depends on the drive. On your own computer, a deleted file usually waits in the Recycle Bin first, and this happens once you empty it.') }
    : { title: 'The whole photo is still here', text: 'The computer only forgot where it was kept, and its squares are free for a new photo.', main: recover, why: why('Deleting it marked its line in the file table as free, so nothing points to the yellow squares any more. On your own computer, a deleted file usually waits in the Recycle Bin first, and this happens once you empty it.') };
  const now = drive.read(id); const newer = [...new Set(now.filter((d) => d && d.id !== id).map((d) => d.id))];
  if (left) return { title: `${newer.length > 1 ? 'New photos' : 'Your new photo'} overwrote ${squaresWord(PIECES - left)}`, main: recover,
    text: `${newer.map(fileName).join(' and ')} went where the deleted photo used to be, so only ${word(left)} of its twelve squares can still be read.`,
    why: why('The computer had marked those squares as free, so it used them without a warning. Whatever they held before has been replaced.') };
  return now.some((d) => !d)
    ? { title: 'The drive cleared it by itself', text: 'It wiped the freed squares without waiting for a new file.', main: recover, why: why('Windows told the drive which squares were free. To see the difference, choose HDD at the top, press Undo and delete the photo again.', 'What if it was a hard disk?') }
    : { title: 'Nothing is left of the photo', text: 'The photos you saved overwrote all twelve of its squares.', main: recover, why: why('Saving over a square once is enough to replace what a hard disk kept there.') };
}
function tools(v) {
  return `${v.main}${play.drive.past.length ? quiet('undo', 'Undo') : ''}`;
}
function colourKey() {
  const { drive, id, latest } = play;
  const rows = [drive.readable(id) && ['yellow', fileName(id)], latest && latest !== id && ['orange', fileName(latest)], ['blue', 'Other photos'], ['pale', 'Empty']];
  return rows.filter(Boolean).map(([c, t]) => `<li><i class="${c}"></i>${t}</li>`).join('');
}
const playView = () => `<div class="play"><div class="stage"></div>
  <section class="panel"><label class="pick">Chosen photo<select id="pick"></select></label><div id="say"></div><div class="tools quiet"></div><div id="left"></div></section>
  <section class="tray" aria-label="New photos to save"><div><p>${phone.matches ? 'Tap a new photo to save it' : 'Drag in a new photo, or click it'}</p><ul class="key" id="key" aria-label="Colours of the squares"></ul></div>
  <ul class="shelf">${EXTRA.map((x) => `<li><button data-photo="${x}" aria-label="Save ${fileName(x)}"><img src="${src(x)}" alt="" draggable="false"></button></li>`).join('')}</ul></section></div>`;

let lastTitle = null; let lastText = null;
/** Draw the state of the drive. `did` is the action that led here, when there was one. */
function draw({ did, animate = true, seconds = animate ? 1.3 : 0 } = {}) {
  const { drive: d, id, latest, linked, found } = play; const v = say(); const held = document.activeElement?.closest('.tools');
  body.dataset.view = play.view; document.title = `${v.title} | Delete a file`;
  const retitled = v.title !== lastTitle; const reworded = v.text !== lastText;
  if (retitled || reworded || did) { render($('#say'), `<h1 tabindex="-1">${v.title}</h1><p>${v.text}</p>${v.why}`); if (retitled) enter('#say > *'); else if (reworded) enter('#say > p'); }
  lastTitle = v.title; lastText = v.text;
  $('#pick').innerHTML = Object.values(d.state.files).map((x) => `<option value="${x.id}"${x.id === id ? ' selected' : ''}>${fileName(x.id)}${x.status === 'saved' ? '' : ', deleted'}</option>`).join('');
  $('#left').innerHTML = found ? '' : pieces(d.read(id), id);
  $('.tools').innerHTML = tools(v); if (held) $('.tools button').focus({ preventScroll: true });
  $('#key').innerHTML = colourKey();
  document.querySelectorAll('[data-photo]').forEach((b) => b.setAttribute('aria-disabled', d.status(b.dataset.photo) === 'saved'));
  document.querySelectorAll('#views [name="view"]').forEach((x) => { x.checked = !found && x.value === play.view; });

  const marks = {}; if (latest) marks[latest] = 'orange'; marks[id] = 'yellow';
  if (!found) scene.hideBoard();
  scene.sync(d, { marks, tracked: id, animate });
  const show = linked ?? id;
  if (found) scene.clearRopes();
  else if (d.status(show) === 'saved') scene.tie(show, d.file(show).squares, marks[show], true);
  else if (scene.tied?.id === show) scene.cutRopes(); // its line in the table has just been freed
  else if (did !== 'clear') scene.clearRopes();
  scene.show({ ...VIEWS[play.view], gap: play.gap, board: !!found, rect: rect() }, seconds);
  if (did === 'recover') scene.showBoard(found.pieces, found.squares, id);
  guide.refresh();
}
function drawIdeas(found = []) {
  found.forEach((i) => ideas.add(i));
  $('#ideas ul').innerHTML = IDEAS.map(([ask, answer], i) => `<li${ideas.has(i) ? ' class="done"' : ''}><i>${ideas.has(i) ? icon('done') : ''}</i><div><b>${ask}</b>${ideas.has(i) ? `<p>${answer}</p>` : ''}</div></li>`).join('');
  document.querySelectorAll('.dots b').forEach((b, i) => b.classList.toggle('on', ideas.has(i)));
  $('#ideas-button').setAttribute('aria-label', `Ideas to try, ${ideas.size} of ${IDEAS.length} found`);
}
/** A solid state drive clears freed squares a moment after a photo is deleted. */
function clearSoon() {
  clearTimeout(clearTimer); if (play.drive.type !== 'ssd') return;
  clearTimer = setTimeout(() => {
    const wiped = play.drive.clearFreed().length; if (!wiped || page !== 'playground') return;
    drawIdeas(discover(play.drive, { wiped })); draw({ did: 'clear' });
  }, 3200);
}

function finish(did, count) {
  play.touched = true; drawIdeas(discover(play.drive, { count })); draw({ did });
}
function act(name) {
  const { drive: d, id } = play; hush(); Object.assign(play, { found: null, linked: null }); let count;
  if (name === 'delete') { d.delete(id); clearSoon(); }
  if (name === 'recover') { const squares = [...d.file(id).squares]; play.found = { ...d.recover(id), squares }; ({ count } = play.found); }
  if (name === 'undo') { d.undo(); if (!d.file(play.latest)) play.latest = null; if (!d.file(id)) play.id = 'coast'; clearSoon(); }
  finish(name, count);
}
function save(id, near = null) {
  const d = play.drive; const r = d.save(id, near);
  if (r.error === 'exists') return toast(`${fileName(id)} is already on the drive.`);
  if (r.error) return toast(`There are only ${d.free().length} free squares and a photo needs twelve. Delete one first.`);
  Object.assign(play, { latest: id, linked: id, found: null });
  const lost = Object.entries(r.replaced);
  if (!r.replaced[play.id]) toast(lost.length ? `Your new photo overwrote ${overwrote(lost)}.` : `${fileName(id)} went into empty squares.`);
  finish('save');
}
function choose(id) { Object.assign(play, { id, touched: true, found: null, linked: null }); draw(); }
function restart() { clearTimeout(clearTimer); play.drive.reset(); Object.assign(play, NEW); draw(); }

// ---- Erase and Sources ----
const eraseView = `<div class="erase"><div class="stage"></div><h1 tabindex="-1">How to erase a file for good</h1>
  <p>Emptying the Recycle Bin is enough for everyday files, but a private one needs one of these.</p>
  <dl><div><dt>You are giving the computer away</dt><dd>In Windows, choose Reset this PC, then Remove everything, and turn on Clean data.${why('Microsoft says this makes removed files harder to recover, but that it does not meet government or industry erasure standards.', 'How safe is it?')}</dd></div>
  <div><dt>You are keeping it, and it has a hard disk</dt><dd>Use SDelete, a free tool from Microsoft that writes over a file as it deletes it.${why('It can also clean the free space, where older deleted files may remain.', 'What about older files?')}</dd></div>
  <div><dt>It has a solid state drive</dt><dd>Use the erase command from the maker of the drive, which is meant to clear all of it.${why('Writing over one file is not reliable here, because the drive may store the new data somewhere else.')}</dd></div></dl>
  <div class="actions">${link('#playground', 'drive', 'Try it in the playground')}${quietLink('#sources', 'See the sources')}</div></div>`;
const SOURCES = [
  ['Recover lost files on Windows', 'https://support.microsoft.com/en-us/windows/recover-lost-files-on-windows-10-61f5b28a-f5b8-3cc2-0f8e-a63cb4e1d4c4', 'Microsoft Support', 'A deleted file’s space is marked as free, and the data can stay until something is saved over it.'],
  ['Fsutil behavior', 'https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/fsutil-behavior', 'Microsoft Learn', 'Windows tells a drive which space has been freed, and this is on by default for NTFS.'],
  ['SDelete', 'https://learn.microsoft.com/en-us/sysinternals/downloads/sdelete', 'Microsoft Sysinternals', 'Deleted data can be recovered from disk unless a secure delete tool is used.'],
  ['Reset your PC', 'https://support.microsoft.com/en-us/windows/reset-your-pc-0ef73740-b927-549b-b7c9-e6f2b48d275e', 'Microsoft Support', 'What Clean data does, and the standards it does not meet.'],
  ['Guidelines for Media Sanitization, SP 800-88 Rev. 2', 'https://csrc.nist.gov/pubs/sp/800/88/r2/final', 'NIST, 2025', 'How storage should be cleared before it changes hands.'],
  ['Reliably Erasing Data from Flash-Based Solid State Drives', 'https://www.usenix.org/conference/fast11/reliably-erasing-data-flash-based-solid-state-drives', 'Wei and others, USENIX FAST, 2011', 'Writing over single files is unreliable on solid state drives.'],
  ['SSD Forensic', 'https://arxiv.org/abs/2307.10192', 'arXiv preprint 2307.10192, 2023', 'With this clean-up switched on, a test of one drive could not recover its deleted files.'],
];
const sourcesView = `<div class="sources"><header><h1 tabindex="-1">Sources</h1><p>These are the pages behind the explanations. Published tests of solid state drives do not all agree, so we say that recovery often fails there and not that it always does.</p><p class="credit">Holiday photos from Unsplash. The drives are 3D models made for this page, and the file sizes and square numbers are examples.</p></header>
  <ul>${SOURCES.map(([t, u, by, why]) => `<li><div><a href="${u}" target="_blank" rel="noopener">${t}</a><span>${by}</span></div><p>${why}</p></li>`).join('')}</ul></div>`;

// ---- Pages ----
function rect() {
  const el = $('.stage'); if (!el) return null;
  const r = el.getBoundingClientRect(); return { left: r.left + scrollX, top: r.top + scrollY, width: r.width, height: r.height };
}
function go({ first = false } = {}) {
  const next = location.hash.slice(1); if (next === 'main') return;
  page = PAGES[next] ? next : 'playground'; body.dataset.page = page; clearTimeout(clearTimer); hush();
  document.querySelectorAll('.sheet').forEach((x) => x.hidePopover());
  document.querySelectorAll('#menu a').forEach((a) => { a.hash === `#${page}` ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); });
  scene.run(page !== 'sources' && !(page === 'erase' && phone.matches));
  if (page === 'playground') {
    play.found = null; lastTitle = first ? lastTitle : null; render(main, playView()); scene.setType(play.drive.type); scrollTo(0, 0);
    draw({ did: 'open', animate: false, seconds: first ? 2 : 1.3 }); clearSoon();
  } else {
    render(main, page === 'erase' ? eraseView : sourcesView); document.title = `${PAGES[page]} | Delete a file`; scrollTo(0, 0);
    if (page === 'erase') { scene.hideBoard(); scene.clearRopes(); scene.setType('disk'); scene.sync(play.drive, { marks: { [play.id]: 'yellow' }, tracked: play.id, animate: false }); scene.show({ layers: ['drive'], layout: 'stack', gap: 1, board: false, rect: rect() }); }
    enter('main > div > :not(.stage)');
  }
  if (!first) $('h1').focus({ preventScroll: true });
}

// ---- Pointer: naming things, turning the picture, dragging photos ----
let turning = null; let drag = null; let skipClick = false;
function hush() { guide.hide(); light(null); }
/** Light a photo on its card, its row and its squares at once. */
function light(id) { scene.hover(id, id ? play.drive.state.squares.flatMap((q, k) => ((q.data?.id ?? q.owner) === id ? [k] : [])) : []); }
const under = (x, y) => (page === 'playground' && scene.under(x + scrollX, y + scrollY)) || null;
function photoAt(at) { if (!at) return null; const q = at.square === null ? null : play.drive.state.squares[at.square]; return (q ? q.owner ?? q.data?.id : at.photo) ?? null; }
/** The label for a point of the picture. Cards and table rows already show their names, so only squares and the trash can get one. */
function label(at) {
  if (at?.bin && !phone.matches) return 'Drag a photo here to delete it';
  if (!at || at.square === null) return null;
  const { owner, data } = play.drive.state.squares[at.square];
  if (owner) return fileName(owner);
  return data ? `Free, but still holds ${fileName(data.id)}` : 'Empty';
}
function dragLabel() {
  if (drag.card) return drag.drop ? 'Let go to delete it' : null;
  if (!drag.drop) return null;
  const spots = play.drive.plan(drag.near); if (!spots) return 'Not enough free squares';
  if (drag.near === null) return 'Let go to save it';
  const lost = {}; spots.forEach((q) => { const x = play.drive.state.squares[q].data?.id; if (x && x !== drag.id) lost[x] = (lost[x] ?? 0) + 1; });
  return Object.keys(lost).length ? `Overwrites ${overwrote(Object.entries(lost))}` : 'Fits in empty squares';
}
const guide = createGuide($('#guide'), (target, x, y) => {
  if (drag?.ghost) return dragLabel();
  if (turning?.moved) return null;
  const at = target === canvas && !$('.sheet:popover-open') ? under(x, y) : null; const id = photoAt(at);
  light(id); canvas.style.cursor = id ? 'pointer' : '';
  const type = target?.closest('[data-name]'); if (type) return type.dataset.name;
  const b = target?.closest('[data-photo]'); if (!b) return label(at);
  return b.getAttribute('aria-disabled') === 'true' ? `${fileName(b.dataset.photo)} is on the drive` : fileName(b.dataset.photo);
});
canvas.addEventListener('pointerdown', (e) => {
  if (e.button) return;
  const at = e.pointerType === 'mouse' ? under(e.clientX, e.clientY) : null;
  if (at?.name === 'folder' && at.photo) { drag = { id: at.photo, card: true, x: e.clientX, y: e.clientY, ghost: null }; e.preventDefault(); return; }
  turning = { x: e.clientX, y: e.clientY, moved: false }; canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', (e) => {
  if (drag || !turning) return;
  const dx = e.clientX - turning.x; const dy = e.clientY - turning.y;
  if (!turning.moved && Math.hypot(dx, dy) < 6) return;
  if (!turning.moved) hush();
  Object.assign(turning, { x: e.clientX, y: e.clientY, moved: true }); body.classList.add('turning'); scene.turn(dx, dy);
});
canvas.addEventListener('pointerup', (e) => {
  if (!turning) return; const { moved } = turning; turning = null; body.classList.remove('turning');
  if (moved) { scene.release(); return; }
  const at = under(e.clientX, e.clientY); const id = photoAt(at);
  if (id && id !== play.id) choose(id);
  if (e.pointerType !== 'mouse') { light(id); guide.touch(label(at), e.clientX, e.clientY); }
});
canvas.addEventListener('pointercancel', () => { turning = null; body.classList.remove('turning'); scene.release(); });
addEventListener('pointermove', (e) => { if (!phone.matches) scene.pointer((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1); });

function endDrag(drop) {
  if (!drag) return; const d = drag; drag = null; body.classList.remove('dragging'); scene.preview(null);
  if (!d.ghost) { if (d.card && drop && d.id !== play.id) choose(d.id); return; }
  skipClick = true; setTimeout(() => { skipClick = false; });
  if (drop && d.drop) {
    d.ghost.remove(); if (!d.card) { save(d.id, d.near); return; }
    choose(d.id); scene.drop(d.id); act('delete'); return;
  }
  const home = d.el?.getBoundingClientRect() ?? { left: d.x - 49, top: d.y - 37, width: 98 };
  gsap.to(d.ghost, { x: home.left, y: home.top, width: home.width, rotation: 0, duration: reduced ? 0 : 0.4, ease: 'power3.inOut', onComplete: () => d.ghost.remove() });
}
main.addEventListener('pointerdown', (e) => {
  const b = e.target.closest('[data-photo]');
  if (!b || e.button || b.getAttribute('aria-disabled') === 'true') return;
  drag = { id: b.dataset.photo, el: b, x: e.clientX, y: e.clientY, near: null, ghost: null };
});
addEventListener('pointermove', (e) => {
  if (!drag) return;
  if (!drag.ghost) {
    if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return;
    drag.ghost = Object.assign(new Image(), { src: src(drag.id), className: 'ghost', alt: '' }); body.append(drag.ghost); body.classList.add('dragging');
    if (!reduced) gsap.from(drag.ghost, { width: drag.el?.offsetWidth ?? 98, duration: 0.3 });
    drag.tilt = gsap.quickTo(drag.ghost, 'rotation', { duration: 0.4 });
  }
  const w = drag.ghost.offsetWidth;
  gsap.set(drag.ghost, { x: e.clientX - w / 2, y: e.clientY - w * 0.62 });
  if (!reduced) drag.tilt(gsap.utils.clamp(-8, 8, e.movementX * 0.8));
  const at = under(e.clientX, e.clientY);
  if (drag.card) { drag.drop = !!at?.bin; return; }
  const near = at?.square ?? null; drag.drop = !!at;
  if (near !== drag.near) { drag.near = near; scene.preview(near === null ? null : play.drive.plan(near)); }
});
addEventListener('pointerup', () => endDrag(true));
addEventListener('pointercancel', () => endDrag(false));

// ---- Page controls ----
main.addEventListener('click', (e) => {
  const b = e.target.closest('[data-action], [data-photo]'); if (!b) return;
  if (b.dataset.action) act(b.dataset.action); else if (!skipClick) save(b.dataset.photo);
});
main.addEventListener('change', (e) => { if (e.target.id === 'pick') choose(e.target.value); });
const gap = $('#gap');
function setRange() { gap.style.setProperty('--v', (gap.value - gap.min) / (gap.max - gap.min)); }
gap.addEventListener('input', () => { play.gap = +gap.value; setRange(); scene.setGap(play.gap); });
setRange();
// Choosing a type of drive also opens the Drive tab, and leaves every photo as it was.
$('#views').addEventListener('change', (e) => {
  const { name, value } = e.target; Object.assign(play, { view: name === 'type' ? 'drive' : value, found: null });
  if (play.view === 'files') $('#nudge')?.remove();
  if (name === 'type') { play.drive.setType(value); scene.setType(value); clearSoon(); }
  draw();
});
$('#restart').addEventListener('click', () => { $('#options').hidePopover(); restart(); });
$('#motion').addEventListener('click', (e) => { motionOn = !motionOn; body.classList.toggle('still', !motionOn); scene.setAmbient(motionOn); e.target.textContent = motionOn ? 'Pause motion' : 'Play motion'; });
$('#menu').addEventListener('click', (e) => { if (e.target.closest('a')) $('#menu').hidePopover(); });
$('.skip').addEventListener('click', (e) => { e.preventDefault(); main.focus(); });
addEventListener('keydown', (e) => { if (e.key === 'Escape') { endDrag(false); hush(); } });
addEventListener('hashchange', () => go());
let resizing;
addEventListener('resize', () => { clearTimeout(resizing); resizing = setTimeout(() => { scene.resize(); scene.run(page !== 'sources' && !(page === 'erase' && phone.matches)); const r = rect(); if (r) scene.show({ rect: r }, 0); }, 80); });

drawIdeas();
go({ first: true });
try {
  await document.fonts.ready;
  const { createScene } = await import('./scene.js');
  scene = await createScene(canvas, { reduced, onLoad: (part) => $('.loader').style.setProperty('--part', part) });
  // The picture opens as a closed stack on the drive, and then opens up into its layers.
  if (!reduced) scene.show({ ...VIEWS.drive, gap: 0.12, rect: rect() }, 0);
  go({ first: true });
  body.classList.add('ready');
} catch (error) {
  console.error(error); body.classList.add('no-scene');
}
if (import.meta.env.DEV) window.__app = { get scene() { return scene; }, play };
