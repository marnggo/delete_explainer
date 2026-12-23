// A small label beside the mouse. It only names things that carry no name of their own.
export function createGuide(el, read) {
  let mouse = null; let queued = false;
  const hide = () => el.classList.remove('on');
  function show(text, x, y) {
    if (!text) { hide(); return; }
    if (el.textContent !== text) el.textContent = text;
    const w = el.offsetWidth; const h = el.offsetHeight;
    const left = x + 14 + w > innerWidth - 8 ? x - w - 10 : x + 14; const top = y + 18 + h > innerHeight - 8 ? y - h - 10 : y + 18;
    el.style.translate = `${Math.max(8, left)}px ${Math.max(8, top)}px`; el.classList.add('on');
  }
  const update = () => { queued = false; if (mouse) show(read(document.elementFromPoint(mouse.x, mouse.y), mouse.x, mouse.y), mouse.x, mouse.y); };
  const refresh = () => { if (!queued) { queued = true; requestAnimationFrame(update); } };
  addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') { mouse = { x: e.clientX, y: e.clientY }; refresh(); } });
  addEventListener('scroll', () => (mouse ? refresh() : hide()));
  document.documentElement.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') { mouse = null; hide(); } });
  /** `touch` shows a label once beside a tap, because nothing hovers there. */
  return { refresh, hide, touch(text, x, y) { mouse = null; show(text, x, y); } };
}
