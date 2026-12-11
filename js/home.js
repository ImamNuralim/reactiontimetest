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

  // ---------- ILUSTRASI MATA ----------
  const eye = $('#eye');
  const ticks = (n, r1, r2, cy) => Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    const p = (r) => [(240 + r * Math.cos(a)).toFixed(1), (cy + r * Math.sin(a)).toFixed(1)];
    const [x1, y1] = p(r1);
    const [x2, y2] = p(r2);
    return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
  }).join('');
  $('#eyeDial').innerHTML = ticks(72, 204, 212, 240);
  $('#eyeFibers').innerHTML = ticks(28, 35, 48, 236);

  const clamp = (v) => Math.min(Math.max(v, 0), 1);
  const ease = (v) => { const t = clamp(v); return t * t * (3 - 2 * t); };
  const LOOP = 9.5; // detik: fokus → mengantuk → tersadar → fokus
  const WAKE = 6.6;

  // Seberapa terbuka mata pada detik ke-t (1 = terbuka penuh)
  function openness(t) {
    const droop = 1 - 0.72 * ease((t - 2.2) / 3.6) + 0.1 * Math.sin(clamp((t - 4.2) / 1.4) * Math.PI);
    const open = t < WAKE ? droop : 0.28 + 0.72 * ease((t - WAKE) / 0.22);
    const blink = [1.3, 8.1].reduce((v, at) => v * (1 - Math.max(0, 1 - Math.abs(t - at) / 0.11)), 1);
    return open * blink;
  }

  const gaze = { x: 0, y: 0, toX: 0, toY: 0, movedAt: -Infinity };
  if (matchMedia('(hover: hover)').matches) {
    addEventListener('pointermove', (e) => {
      const box = eye.getBoundingClientRect();
      const dx = e.clientX - (box.left + box.width / 2);
      const dy = e.clientY - (box.top + box.height / 2);
      const far = Math.max(Math.hypot(dx, dy), 220);
      gaze.toX = (dx / far) * 46;
      gaze.toY = (dy / far) * 22;
      gaze.movedAt = performance.now();
    }, { passive: true });
  }

  function drawEye(t, seconds) {
    const open = openness(t);
    const alert = clamp((open - 0.28) / 0.72);
    const upper = `M92 240 Q240 ${240 + 40 - 188 * open} 388 240`;
    const lowerY = 318 + 54 * open;
    $('#eyeShape').setAttribute('d', `${upper} Q240 ${lowerY} 92 240 Z`);
    $('#eyeUpper').setAttribute('d', upper);
    $('#eyeShade').setAttribute('d', upper);
    $('#eyeLower').setAttribute('d', `M92 240 Q240 ${lowerY} 388 240`);
    $('#eyeCrease').setAttribute('d', `M112 196 Q240 ${112 - 50 * open} 368 196`);
    $('#eyePupil').setAttribute('r', 31 - 6 * alert);
    $('#eyeIris').setAttribute('transform', `translate(${gaze.x.toFixed(2)} ${(gaze.y + 16 * (1 - alert)).toFixed(2)})`);

    // Bingkai melonggar saat mengantuk, mengunci saat tersadar. Kedipan tidak memengaruhinya.
    const drowsy = t < WAKE ? ease((t - 2.2) / 3.6) : 1 - ease((t - WAKE) / 0.5);
    $('#eyeFrame').style.transform = `scale(${1 + 0.1 * drowsy})`;
    $('#eyeFrame').style.opacity = 1 - 0.65 * drowsy;
    $('#eyeDial').style.transform = `rotate(${seconds * 4}deg)`;
    const r = clamp((t - WAKE) / 1.1);
    $('#eyeRipple').style.transform = `scale(${1 + 0.3 * r})`;
    $('#eyeRipple').style.opacity = r > 0 && r < 1 ? 0.6 * (1 - r) : 0;
  }

  if (reduced) {
    drawEye(0, 0);
    $('#eyeToggle').hidden = true;
  } else {
    let paused = false;
    let visible = true;
    let seconds = 0;
    let last = performance.now();
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(eye);
    $('#eyeToggle').addEventListener('click', (e) => {
      paused = !paused;
      e.currentTarget.firstElementChild.className = paused ? 'ri-play-line' : 'ri-pause-line';
      e.currentTarget.setAttribute('aria-label', paused ? 'Lanjutkan animasi' : 'Jeda animasi');
    });
    const frame = (now) => {
      const dt = Math.min((now - last) / 1000, 0.1);
      last = now;
      if (!paused && visible) {
        seconds += dt;
        if (now - gaze.movedAt > 2500) { // tanpa kursor: melirik pelan
          gaze.toX = Math.sin(seconds * 0.7) * 22;
          gaze.toY = Math.sin(seconds * 0.45) * 7;
        }
        const follow = 1 - Math.exp(-dt * 7);
        gaze.x += (gaze.toX - gaze.x) * follow;
        gaze.y += (gaze.toY - gaze.y) * follow;
        drawEye(seconds % LOOP, seconds);
      }
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }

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
