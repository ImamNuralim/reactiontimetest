// Animasi halaman publik. Kategori dan artinya diambil dari js/data.js.
(function () {
  const $ = (s) => document.querySelector(s);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  function countTo(el, to, duration) {
    const from = Number(el.textContent) || 0;
    const id = (el.countId = (el.countId || 0) + 1);
    if (reduced) { el.textContent = to; return; }
    const start = performance.now();
    const tick = (now) => {
      if (id !== el.countId) return; // digantikan hitungan baru
      const t = Math.min(Math.max((now - start) / duration, 0), 1);
      el.textContent = Math.round(from + (to - from) * (1 - (1 - t) ** 3));
      if (t < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  // ---------- TOPBAR & ANIMASI MASUK ----------
  const onScroll = () => $('#topbar').classList.toggle('scrolled', scrollY > 8);
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  const reveal = new IntersectionObserver((entries) => entries.forEach((e) => {
    if (!e.isIntersecting) return;
    e.target.classList.add('in');
    reveal.unobserve(e.target);
    if (e.target.id === 'score') selectScore('Normal');
  }), { threshold: 0.2 });
  document.querySelectorAll('.reveal').forEach((el) => reveal.observe(el));

  // ---------- METERAN SKOR ----------
  const RANGE = [150, 700];
  const SCORES = [['Normal', 150, 240, 210], ['Kelelahan Ringan', 240, 410, 325], ['Kelelahan Sedang', 410, 580, 495], ['Kelelahan Berat', 580, 700, 640]];
  const angle = (ms) => ((ms - RANGE[0]) / (RANGE[1] - RANGE[0])) * 180 - 90; // -90 kiri, 90 kanan
  const point = (deg) => {
    const rad = ((deg - 90) * Math.PI) / 180;
    return `${(160 + 135 * Math.cos(rad)).toFixed(2)} ${(160 + 135 * Math.sin(rad)).toFixed(2)}`;
  };
  const color = (kategori) => `var(--${CATEGORIES[kategori].cls})`;

  $('#gaugeArcs').innerHTML = SCORES.map(([k, from, to]) =>
    `<path data-k="${k}" style="stroke:${color(k)}" d="M${point(angle(from) + 0.8)} A135 135 0 0 1 ${point(angle(to) - 0.8)}"/>`).join('');
  $('#scoreTabs').innerHTML = SCORES.map(([k]) =>
    `<button type="button" data-k="${k}"><i style="background:${color(k)}"></i>${k}<span>${CATEGORIES[k].rentang}</span></button>`).join('');
  $('#gaugeNeedle').style.transform = 'rotate(-90deg)';

  function selectScore(kategori) {
    const value = SCORES.find(([k]) => k === kategori)[3];
    document.querySelectorAll('#gaugeArcs path').forEach((p) => p.classList.toggle('on', p.dataset.k === kategori));
    document.querySelectorAll('#scoreTabs button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.k === kategori));
    $('#gaugeNeedle').style.transform = `rotate(${angle(value)}deg)`;
    countTo($('#gaugeValue'), value, 800);
    const { arti, saran } = CATEGORIES[kategori];
    $('#scoreDetail').innerHTML = `<p>${arti}</p><p><strong>Saran:</strong> ${saran}</p>`;
  }
  $('#scoreTabs').addEventListener('click', (e) => {
    const button = e.target.closest('button');
    if (button) selectScore(button.dataset.k);
  });
  $('#gaugeValue').textContent = RANGE[0];
})();
