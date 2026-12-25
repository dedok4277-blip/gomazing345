(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // копирование IP
  document.addEventListener('click', async e => {
    const b = e.target.closest('[data-copy]'); if (!b) return;
    const keep = b.innerHTML;
    try { await navigator.clipboard.writeText(b.dataset.copy); b.textContent = 'Скопировано'; } catch { b.textContent = b.dataset.copy; }
    setTimeout(() => (b.innerHTML = keep), 1500);
  });

  // тень у шапки при прокрутке
  const top = document.getElementById('top');
  let ticking = false;
  addEventListener('scroll', () => {
    if (ticking) return; ticking = true;
    requestAnimationFrame(() => { top.classList.toggle('scrolled', scrollY > 8); ticking = false; });
  }, { passive: true });

  // свет под курсором на карточках
  if (matchMedia('(hover: hover)').matches && !reduce) {
    let raf = 0;
    document.addEventListener('pointermove', e => {
      const el = e.target.closest && e.target.closest('.spot'); if (!el || raf) return;
      raf = requestAnimationFrame(() => {
        const r = el.getBoundingClientRect();
        el.style.setProperty('--mx', (e.clientX - r.left) + 'px');
        el.style.setProperty('--my', (e.clientY - r.top) + 'px');
        raf = 0;
      });
    }, { passive: true });
  }

  // появление при прокрутке + счётчики
  const counters = el => el.querySelectorAll('[data-count]').forEach(c => {
    const to = Number(c.dataset.count) || 0;
    if (reduce || to === 0) return;
    const t0 = performance.now(), dur = 1200;
    const step = t => {
      const k = Math.min(1, (t - t0) / dur), v = Math.round(to * (1 - Math.pow(1 - k, 3)));
      c.textContent = v.toLocaleString('ru-RU');
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
  const items = document.querySelectorAll('.rv');
  if (!('IntersectionObserver' in window) || reduce) { items.forEach(i => i.classList.add('in')); return; }
  const io = new IntersectionObserver(list => list.forEach(x => {
    if (!x.isIntersecting) return;
    x.target.classList.add('in'); counters(x.target); io.unobserve(x.target);
  }), { rootMargin: '0px 0px -8% 0px' });
  items.forEach((el, i) => { el.style.setProperty('--d', (i % 4) * 80 + 'ms'); io.observe(el); });
})();

// снег
(function(){
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const c = document.createElement('canvas'); c.className = 'snow'; document.body.prepend(c);
  const ctx = c.getContext('2d'); let w, h, flakes = [];
  const resize = () => { w = c.width = window.innerWidth; h = c.height = window.innerHeight; };
  window.addEventListener('resize', resize); resize();
  const count = Math.floor(w * h / 9000);
  for (let i = 0; i < count; i++) flakes.push({ x: Math.random() * w, y: Math.random() * h, s: Math.random() * 2.5 + 1, o: Math.random(), d: Math.random() * 0.02 + 0.01 });
  const draw = () => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    flakes.forEach(f => {
      f.y += f.s; f.x += Math.sin(f.y * f.d) * 1;
      if (f.y > h) { f.y = -10; f.x = Math.random() * w; }
      ctx.globalAlpha = f.o;
      ctx.beginPath(); ctx.arc(f.x, f.y, f.s * 1.2, 0, Math.PI * 2); ctx.fill();
    });
    requestAnimationFrame(draw);
  };
  draw();
})();
