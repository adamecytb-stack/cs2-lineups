// The few helpers the lineups need.
const $ = s => document.querySelector(s);
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const anim = (x, frames, ms, more) => calm.matches ? null : x.animate(frames, { duration: ms, easing: 'cubic-bezier(.32,.72,0,1)', ...more });
function slideTo(box) {
  const b = box.querySelector('[aria-pressed=true]'); let i = box.querySelector('i.slide');
  if (!b || !b.offsetWidth) { if (i) i.style.opacity = 0; return; }
  const fresh = !i || i.style.opacity === '0';
  if (!i) { i = document.createElement('i'); i.className = 'slide'; box.prepend(i); }
  if (fresh) i.style.transition = 'none';
  i.style.width = b.offsetWidth + 'px'; i.style.height = b.offsetHeight + 'px'; i.style.transform = `translate(${b.offsetLeft}px,${b.offsetTop}px)`; i.style.opacity = 1;
  if (fresh) { i.offsetWidth; i.style.transition = ''; }
}
