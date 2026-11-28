const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
let paused = false;
document.documentElement.classList.add('js');

// shortcut: images load from gnani.ai's own CDN, build_share.py embeds copies for the share page
const CDN = 'https://cdn.prod.website-files.com/6848bfb15c1067d1b767ceb1/';
const asset = f => (window.GNANI_DATA && window.GNANI_DATA[f]) || CDN + f;
$$('[data-asset]').forEach(img => { if (img.tagName === 'image') img.setAttribute('href', asset(img.dataset.asset)); else img.src = asset(img.dataset.asset); });

// Film grain: one small noise tile, made once and laid over the page by CSS (body::after)
{
  const c = document.createElement('canvas'); c.width = c.height = 160;
  const g = c.getContext('2d'), d = g.createImageData(160, 160);
  for (let i = 0; i < d.data.length; i += 4) { d.data[i] = d.data[i + 1] = d.data[i + 2] = Math.random() * 255; d.data[i + 3] = 70; }
  g.putImageData(d, 0, 0);
  document.documentElement.style.setProperty('--grain', `url(${c.toDataURL()})`);
}

// [file, name]
const logos = [
  ['6a2818b15bbe979127a9a6ee_Frame%201261161785.webp', 'Samsung Venture Investment'],
  ['6a2818b1ceca839e6e80d032_Frame%201261161783.webp', 'Amazon Web Services'],
  ['6a2818b18c56ddbad80a2936_Frame%201261161782.webp', 'Microsoft'],
  ['6a2818b1fad8941e39a9af10_Frame%201261161781.webp', 'Google'],
  ['6a2818b10ed88bdc123bdd26_Frame%201261161777.webp', 'NVIDIA'],
  ['6a2818b15a5c26998560d28a_Frame%201261161786.webp', 'Intel'],
  ['6a2818b128bf91f09504a3dd_Frame%201261161784.webp', 'Cisco'],
  ['6a2818b12e1575c59c1e94bc_Frame%201261161778.webp', 'Samsung'],
  ['6a2818b1296c2070612a5b31_Frame%201261161779.webp', 'Allianz'],
  ['6a2818b16e173e3721822e08_Frame%201261161780.webp', 'Haier'],
  ['6a2818b1ab8fe8b9c5162dac_Frame%201261161776.webp', 'Concentrix'],
  ['6a2818b15a9c8bbbb0866418_Frame%201261161774.webp', 'Teleperformance'],
  ['6a2818b1e1b45bb992bdb4eb_Frame%201261161773.webp', 'Maximus'],
  ['6a2818b1bc9573c46964d19b_Frame%201261161775.webp', 'Horsepower Financial Services'],
  ['6a32be2f5dd3d9ec1f8ca2ea_Frame%201261161776.webp', 'Bank of Baroda'],
  ['6a32be2fa5c48692833b75c8_Frame%201261161789.webp', 'Crompton'],
  ['6a32be2fca7d68640edf73b6_Frame%201261161791.webp', 'matrimony.com'],
  ['6a32be2fb1a3bd7e2c4888c7_Frame%201261161787.webp', 'Equitas Small Finance Bank'],
  ['6a32be2f47de1b20d0290ef8_Frame%201261161796.webp', 'TeleVox'],
  ['6ab61bc3ae02f300d8e124f5_65dd1c5d64a95ac455fc7c40f3bc0f66_fibe%20logo%20_website.jpg', 'Fibe']
];
// each row is written twice so the loop has no seam; the copy is hidden from screen readers
const row = list => {
  const ul = `<ul>${list.map(([f, n]) => `<li><img src="${asset(f)}" alt="${n}"></li>`).join('')}</ul>`;
  return ul + ul.replace('<ul>', '<ul aria-hidden="true">');
};
$('#row1').innerHTML = row(logos.slice(0, 10));
$('#row2').innerHTML = row(logos.slice(10));

// Waveform bars: data-ranges marks where there is sound, the rest is silence
$$('.bars').forEach(el => {
  const n = +el.dataset.n || 64;
  const ranges = (el.dataset.ranges || '0-1').split(',').map(r => r.split('-').map(Number));
  let s = +el.dataset.seed || 7, html = '';
  for (let i = 0; i < n; i++) {
    s = (s * 9301 + 49297) % 233280;
    const x = i / n, on = ranges.some(([a, b]) => x >= a && x < b);
    const h = on ? Math.round((s / 233280 * 0.65 + 0.35) * (Math.sin(x * 19) ** 2 * 0.6 + 0.4) * 100) : 4;
    html += `<i style="--i:${x.toFixed(3)};--h:${h}%"></i>`;
  }
  el.innerHTML = html;
});
$$('.view li').forEach(li => li.style.setProperty('--k', [...li.parentNode.children].indexOf(li)));

// The glyph wave: a grid of letters from many scripts, lit where the voice is.
// Three layers (dim, spectrum, bright spectrum) are drawn once; each frame only moves a clip.
const GLYPHS = ['अ', 'क', 'ज्ञ', 'ह', 'ಕ', 'ಜ್ಞ', 'ನ', 'த', 'ஞ', 'అ', 'తె', 'জ্ঞ', 'বা', 'ગુ', 'മ', 'ਗ', 'ଓ', 'ع', 'ש', '言', '語', 'あ', '말', 'Ω', 'Я', 'ก', 'A', 'g', 'a', 'é', 'ñ', 'ç'];
function wave(cv, { mid, amp }) {
  const cx = cv.getContext('2d');
  let W, H, cell, cols, rows, layers = [], ptr = -99, gain = 1, talk = 1, tk = 1, seen = false, running = false;
  function build() {
    const d = Math.min(devicePixelRatio || 1, 2);
    if (!cv.clientWidth) return;
    W = cv.width = Math.round(cv.clientWidth * d);
    H = cv.height = Math.round(cv.clientHeight * d);
    cell = Math.round((cv.clientWidth < 700 ? 22 : 30) * d);
    cols = Math.ceil(W / cell); rows = Math.ceil(H / cell);
    // colours come from the theme tokens, so the wave is rebuilt when the theme changes
    const cs = getComputedStyle(cv);
    const stops = ['--cyan', '--violet', '--peach'].map(v => { const h = cs.getPropertyValue(v).trim().slice(1); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)); });
    const spectrum = u => { const t = Math.min(u * 2, 1.999), i = Math.floor(t); return `rgb(${stops[i].map((c, k) => Math.round(c + (stops[i + 1][k] - c) * (t - i))).join(',')})`; };
    layers = [0.1, 0.6, 1].map((alpha, n) => {
      const c = document.createElement('canvas'); c.width = W; c.height = H;
      const g = c.getContext('2d');
      g.globalAlpha = alpha; g.fillStyle = cs.color; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = `${Math.round(cell * 0.56)}px "Nirmala UI","Noto Sans","Segoe UI",sans-serif`;
      let s = 17;
      for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
        s = (s * 9301 + 49297) % 233280;
        if (n) g.fillStyle = spectrum(x / cols);
        g.fillText(GLYPHS[s % GLYPHS.length], x * cell + cell / 2, y * cell + cell / 2);
      }
      return c;
    });
    draw(still ? 4000 : performance.now());
  }
  function draw(now) {
    const t = now / 1000, m = Math.round(rows * mid);
    tk += (talk - tk) * 0.04;
    cx.clearRect(0, 0, W, H);
    cx.drawImage(layers[0], 0, 0);
    const lit = new Path2D(), hot = new Path2D();
    for (let x = 0; x < cols; x++) {
      const env = Math.sin(Math.PI * x / cols) ** 0.6;
      let v = env * (0.18 + 0.82 * Math.abs(Math.sin(x * 0.31 + t * 0.9) * Math.sin(x * 0.07 - t * 0.5))) * (0.6 + 0.4 * Math.sin(t * 2.1 + x * 0.4));
      v = v * gain * tk + Math.exp(-(((x - ptr) / 4) ** 2)) * 0.5 * Math.min(1, gain * 2);
      const a = Math.max(0, Math.round(v * rows * amp));
      lit.rect(x * cell, (m - a) * cell, cell, (2 * a + 1) * cell);
      hot.rect(x * cell, (m - a) * cell, cell, cell);
      if (a) hot.rect(x * cell, (m + a) * cell, cell, cell);
    }
    cx.save(); cx.clip(lit); cx.drawImage(layers[1], 0, 0); cx.restore();
    cx.save(); cx.clip(hot); cx.drawImage(layers[2], 0, 0); cx.restore();
  }
  function loop(now) {
    if (!seen || paused || still) { running = false; return; }
    draw(now); requestAnimationFrame(loop);
  }
  const kick = () => { if (!running && seen && !paused && !still) { running = true; requestAnimationFrame(loop); } };
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; kick(); }).observe(cv);
  const host = cv.parentElement;
  host.addEventListener('pointermove', e => { const r = cv.getBoundingClientRect(); ptr = (e.clientX - r.left) / r.width * cols; });
  host.addEventListener('pointerleave', () => { ptr = -99; });
  addEventListener('resize', build);
  build();
  return { gain: v => { gain = Math.max(0, v); }, talk: v => { talk = v; }, kick, build };
}
const waves = $$('canvas.wave').map(cv => wave(cv, cv.closest('.hero') ? { mid: 0.25, amp: 0.15 } : { mid: 0.5, amp: 0.36 }));
const heroWave = waves[0];


// Day and dark mode: dark is the default (set in index.html before paint); the toggle sets data-theme on <html>
const root = document.documentElement, themeBtn = $('.theme');
const isDark = () => root.dataset.theme !== 'light';
function paintTheme() {
  themeBtn.setAttribute('aria-pressed', isDark());
  themeBtn.setAttribute('aria-label', isDark() ? 'Switch to day mode' : 'Switch to dark mode');
  waves.forEach(w => w.build());
}
themeBtn.addEventListener('click', () => {
  root.dataset.theme = isDark() ? 'light' : 'dark';
  try { localStorage.setItem('theme', root.dataset.theme); } catch (e) { /* private window: the choice lasts for this visit */ }
  paintTheme();
});
paintTheme();

// Scroll: every [data-scrub] gets --p from 0 to 1, and CSS does the rest
const scrubs = $$('[data-scrub]'), bar = $('.bar'), nav = $('.nav'), hero = $('.hero');
const steps = $$('.step'), con = $('.console'), sig = $('.signal');
let lastY = 0, tick = false;
function frame() {
  tick = false;
  const vh = innerHeight, y = scrollY;
  for (const el of scrubs) {
    const r = el.getBoundingClientRect();
    if (r.bottom < -vh || r.top > 2 * vh) continue;
    const exit = el.dataset.scrub === 'exit';
    let p = still ? (exit ? 0 : 1)
      : exit ? -r.top / r.height                     // leaving the top of the screen
      : el.pinned ? -r.top / (r.height - vh)          // pinned scene: progress through its scroll length
      : (vh * 0.9 - r.top) / r.height;                // plain block: done when its end is on screen
    p = Math.min(1, Math.max(0, p));
    el.style.setProperty('--p', p.toFixed(4));
    if (el === hero) heroWave.gain(1 - p * 1.5);
  }
  bar.classList.toggle('solid', y > 40);
  if (!nav.classList.contains('open')) bar.classList.toggle('away', y > lastY && y > vh * 0.9);
  lastY = y;
  const line = vh * (innerWidth < 961 ? 0.85 : 0.6);
  let k = 0;
  steps.forEach((s, i) => { if (s.getBoundingClientRect().top < line) k = i; });
  con.dataset.view = k;
  steps.forEach((s, i) => s.classList.toggle('on', i === k));
  sig.style.setProperty('--y', (y / Math.max(1, document.documentElement.scrollHeight - vh)).toFixed(4));
}
steps.forEach(st => st.addEventListener('click', () => st.scrollIntoView({ block: 'center', behavior: still ? 'auto' : 'smooth' })));
function measure() {
  scrubs.forEach(el => { el.pinned = getComputedStyle(el).getPropertyValue('--pin').trim() === '1'; });
  frame();
}
addEventListener('scroll', () => { if (!tick) { tick = true; requestAnimationFrame(frame); } }, { passive: true });
addEventListener('resize', measure);
measure();

// Fade up on scroll, and count numbers up once
function count(el) {
  const end = +el.dataset.count, t0 = performance.now();
  const step = now => {
    const p = still ? 1 : Math.min(Math.max((now - t0) / 1600, 0), 1);
    el.textContent = Math.round(end * (1 - (1 - p) ** 3));
    if (p < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
const seenIO = new IntersectionObserver(entries => entries.forEach(e => {
  if (!e.isIntersecting) return;
  e.target.classList.add('in');
  $$('[data-count]', e.target).forEach(count);
  seenIO.unobserve(e.target);
}), { threshold: 0.12 });
$$('.reveal').forEach(el => seenIO.observe(el));

// Controls
$('.pause').addEventListener('click', e => {
  paused = !paused;
  document.body.classList.toggle('paused', paused);
  e.currentTarget.textContent = paused ? '▶︎' : '❚❚';
  e.currentTarget.setAttribute('aria-pressed', paused);
  e.currentTarget.setAttribute('aria-label', paused ? 'Play motion' : 'Pause motion');
  waves.forEach(w => w.kick());
});
$$('.arrows button').forEach(b => b.addEventListener('click', () => {
  const t = $('.track');
  t.scrollBy({ left: b.dataset.dir * (t.firstElementChild.offsetWidth + 20), behavior: still ? 'auto' : 'smooth' });
}));
$('.burger').addEventListener('click', e => {
  const open = nav.classList.toggle('open');
  e.currentTarget.setAttribute('aria-expanded', open);
});
// Use-case picker. For each use case: which products fit, and why (wording from gnani.ai's product pages).
// shortcut: this mapping is our suggestion, to be confirmed by the gnani.ai product team before it goes live
const USES = {
  'collections': { name: 'Collections', agents: 'Calls borrowers with payment reminders and collects on voice, WhatsApp and chat.', assist: 'Guides your collectors in real time, with the next best action on every call.' },
  'customer-service': { name: 'Customer service', agents: 'Answers customer support on voice, WhatsApp, chat and SMS.', assist: 'Guides your people in real time on the cases handed to them.' },
  'lead-qualification': { name: 'Lead qualification', agents: 'Qualifies leads in conversation, in 40+ languages.' },
  'renewals-retention': { name: 'Renewals and retention', agents: 'Calls with renewal and premium reminders.', workforce: 'Verifies the policy in your systems.' },
  'user-onboarding': { name: 'User onboarding', agents: 'Walks new customers through onboarding.', workforce: 'Runs the KYC checks in the back office.' },
  'feedback-surveys': { name: 'Feedback and surveys', agents: 'Collects feedback and runs surveys in conversation.' },
  'claims-service-requests': { name: 'Claims and service requests', agents: 'Takes the claim or service request and gives status updates.', workforce: 'Processes the claim and checks documents against your rules.', assist: 'Guides your people on the cases that need a person.' }
};
function pickUse(key) {
  const use = USES[key], items = $$('.prods li');
  $$('.uses button').forEach(b => b.setAttribute('aria-pressed', b.dataset.use === key));
  $('#use-name').textContent = use.name;
  $('#use-link').href = 'https://www.gnani.ai/use-cases/' + key;
  $('#use-link').textContent = 'See ' + use.name.toLowerCase();
  items.forEach(li => li.classList.remove('on'));
  void $('.prods').offsetWidth;                       // restart the connector animation
  let k = 0;
  items.forEach(li => {
    const why = use[li.dataset.p];
    $('p', li).textContent = why || 'Not needed for this use case.';
    if (why) { li.style.setProperty('--k', k++); li.classList.add('on'); }
  });
}
$$('.uses button').forEach(b => b.addEventListener('click', () => pickUse(b.dataset.use)));
pickUse('collections');

// Voice samples: one shared player, so starting a clip stops the one before it.
// Every file is a real sample from gnani.ai (/text-to-speech-api and /resources/timbre-v3). Row: [file, title, line, small line]
const cap = s => s[0].toUpperCase() + s.slice(1), T = 'timbre/';
const VOICES = ['avinash', 'chetana', 'devansh', 'harshad', 'kalpana', 'lakshmi', 'prakash', 'riyaa', 'shivani', 'shubham', 'tarika', 'vasudha', 'yashraj'];
const TAGS = ['excited', 'laugh', 'giggle', 'whispers', 'shouting', 'slow', 'pauses', 'sigh', 'exhales', 'coughs', 'sniffles', 'yawns'];
const CLIPS = {
  'Use cases': [['hindi-collections-reminder', 'हिन्दी', 'Collections reminder', 'Hindi · BFSI'], ['tamil-banking-ivr', 'தமிழ்', 'Banking IVR', 'Tamil · Banking'],
    ['hinglish-loan-services', 'Hi+हि', 'Loan services', 'Hinglish · Finance'], ['telugu-telecom-ivr', 'తెలుగు', 'Telecom IVR', 'Telugu · Telecom'],
    ['marathi-loan-reminder', 'मराठी', 'Loan reminder', 'Marathi · NBFC'], ['bengali-healthcare-reminder', 'বাংলা', 'Healthcare reminder', 'Bengali · Health'],
    ['gujarati-payment-alert', 'ગુજરાતી', 'Payment alert', 'Gujarati']],
  'Voices': [[T + 'hero', 'Timbre', 'The sample that opens the Timbre page', '']].concat(VOICES.map(v => [T + 'voices-' + v, cap(v), 'Voice sample', ''])),
  'Audio tags': TAGS.flatMap(t => ['prakash', 'riyaa', 'shivani', 'yashraj'].map(v => [T + 'tags-' + t + '-' + v, '<' + t + '>', 'Voice: ' + cap(v), ''])),
  'Language switching': [['bn', 'Bengali'], ['hi', 'Hindi'], ['kn', 'Kannada'], ['pa', 'Punjabi'], ['ta', 'Tamil'], ['te', 'Telugu']].map(([k, n]) => [T + 'codeswitch-' + k, n, 'Code-switched speech', '']),
  'Creators': [['ads', 'Ads'], ['audiobooks', 'Audiobooks'], ['dubbing', 'Dubbing'], ['elearning', 'E-learning'], ['gaming', 'Gaming'], ['podcasts', 'Podcasts'], ['reels', 'Reels'], ['youtube', 'YouTube']].map(([k, n]) => [T + 'creators-' + k, n, 'Creator sample', '']),
  'Text normalisation': [[T + 'normalization-en', 'English', 'Numbers and dates read aloud', ''], [T + 'normalization-hi', 'Hindi', 'Numbers and dates read aloud', '']]
};
const player = new Audio();
let playing = null;
const clipSrc = f => (window.GNANI_DATA && window.GNANI_DATA['audio/' + f]) || 'assets/audio/' + f;
const stopClip = () => { if (playing) { playing.setAttribute('aria-pressed', 'false'); playing.style.removeProperty('--played'); playing = null; } };
function showClips(group) {
  player.pause(); stopClip();
  $$('.tabs button').forEach(b => b.setAttribute('aria-pressed', b.textContent.startsWith(group + ' ')));
  const tones = ['cyan', 'violet', 'peach', 'warp'];
  $('.clips').replaceChildren(...CLIPS[group].map(([f, title, line, sub], i) => {
    const li = document.createElement('li'), b = document.createElement('button');
    b.type = 'button'; b.className = 'clip t-' + tones[i % 4]; b.dataset.clip = f + '.mp3';
    b.setAttribute('aria-pressed', 'false'); b.setAttribute('aria-label', 'Play ' + title + ', ' + line);
    b.innerHTML = '<i class="pp" aria-hidden="true"></i><span><b></b><em></em><small></small></span>';
    $('b', b).textContent = title; $('em', b).textContent = line; $('small', b).textContent = sub;
    li.append(b); return li;
  }));
}
Object.keys(CLIPS).forEach(g => {
  const b = document.createElement('button');
  b.type = 'button'; b.textContent = g + ' ' + CLIPS[g].length;
  b.addEventListener('click', () => showClips(g));
  $('.tabs').append(b);
});
showClips('Use cases');
$('.clips').addEventListener('click', e => {
  const b = e.target.closest('.clip');
  if (!b) return;
  if (playing === b) { player.pause(); stopClip(); return; }
  stopClip();
  playing = b; b.setAttribute('aria-pressed', 'true');
  player.src = clipSrc(b.dataset.clip);
  player.play().catch(stopClip);
});
player.addEventListener('timeupdate', () => playing && player.duration && playing.style.setProperty('--played', player.currentTime / player.duration));
player.addEventListener('ended', stopClip);
// Hero demo: the same real clips as "Hear Timbre speak", so the first thing a visitor meets is a working agent
const HP = CLIPS['Use cases'], hp = $('.hp');
let hpI = 0, hpOn = false;
function hpPaint() {
  const [, title, line, sub] = HP[hpI];
  $('#hp-title').textContent = line; $('#hp-sub').textContent = sub;
  $$('.hp-chips button').forEach((b, i) => b.setAttribute('aria-pressed', i === hpI));
  $('.hp-play').setAttribute('aria-label', (hpOn ? 'Pause ' : 'Play ') + title + ', ' + line);
  hp.classList.toggle('on', hpOn);
}
function hpStop() { if (!hpOn) return; hpOn = false; hp.style.setProperty('--played', 0); heroWave.talk(0.35); hpPaint(); }
function hpPlay() { player.pause(); stopClip(); hpOn = true; player.src = clipSrc(HP[hpI][0] + '.mp3'); player.play().catch(hpStop); heroWave.talk(1); hpPaint(); }
$('.hp-chips').append(...HP.map(([, title], i) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = title; b.addEventListener('click', () => { hpI = i; hpPlay(); }); return b; }));
$('.hp-play').addEventListener('click', () => { if (hpOn) { player.pause(); hpStop(); } else hpPlay(); });
player.addEventListener('timeupdate', () => hpOn && player.duration && hp.style.setProperty('--played', player.currentTime / player.duration));
player.addEventListener('ended', hpStop);
$('.clips').addEventListener('click', hpStop, true);
$('.tabs').addEventListener('click', hpStop, true);
hpPaint(); heroWave.talk(0.35);
if (!still) setInterval(() => { if (!paused && !hpOn) { hpI = (hpI + 1) % HP.length; hpPaint(); } }, 3500);
if (still) $$('.reel video').forEach(v => { v.removeAttribute('autoplay'); v.pause(); });

// Lead form: the browser checks the fields; nothing is sent, because no CRM is connected yet
$('#demo-form').addEventListener('submit', e => {
  e.preventDefault();
  $('#form-note').innerHTML = 'This form is not connected yet, so nothing was sent. To book now, use <a href="https://www.gnani.ai/book-demo">gnani.ai/book-demo</a>.';
});
// Tap to open a section in the mobile menu (desktop uses hover and focus in CSS)
$$('.menu>li>button').forEach(b => b.addEventListener('click', () => b.parentElement.classList.toggle('show')));

// Theme check: every piece of text against the nearest solid background behind it (WCAG contrast ratio)
function lowContrast() {
  const rgb = c => { const n = (c.match(/-?[\d.]+/g) || []).map(Number), k = c.startsWith('color(') ? 255 : 1; return [n[0] * k, n[1] * k, n[2] * k, n[3] === undefined ? 1 : n[3]]; };
  const over = (top, under) => [0, 1, 2].map(i => top[i] * top[3] + under[i] * (1 - top[3]));
  const lum = c => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  const bad = [];
  for (const el of $$('body *')) {
    if (![...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) || !el.getClientRects().length) continue;
    const cs = getComputedStyle(el), fg = rgb(cs.color);
    if (!fg[3]) continue;
    const stack = [];
    for (let e = el; e; e = e.parentElement) {
      const b = rgb(getComputedStyle(e).backgroundColor);
      if (b[3]) { stack.push(b); if (b[3] === 1) break; }
    }
    const bg = stack.reverse().reduce((under, top) => over(top, under), [255, 255, 255]);
    const a = lum(over(fg, bg)), b = lum(bg), ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    if (ratio < (parseFloat(cs.fontSize) >= 24 ? 3 : 4)) bad.push(`${ratio.toFixed(1)} ${el.tagName}.${el.className} "${el.textContent.trim().slice(0, 24)}"`);
  }
  return bad;
}

// Self-check: open index.html?check
if (location.search.includes('check')) {
  addEventListener('load', () => {
    console.assert($('#row1 ul').children.length + $('#row2 ul').children.length === logos.length, 'logo rows');
    console.assert(document.documentElement.scrollWidth <= document.documentElement.clientWidth, 'horizontal overflow');
    console.assert(scrubs.every(el => { const p = +el.style.getPropertyValue('--p') || 0; return p >= 0 && p <= 1; }), 'scrub range');
    console.assert(['0', '1', '2'].includes(con.dataset.view), 'console view');
    console.assert(Object.keys(USES).every(k => { pickUse(k); return $$('.prods .on').length >= 1 && $('#use-name').textContent === USES[k].name; }), 'use-case picker');
    pickUse('collections');
    console.assert(Object.values(CLIPS).flat().length === 85 && Object.keys(CLIPS).every(g => { showClips(g); return $$('.clip').length === CLIPS[g].length; }), 'voice samples');
    showClips('Use cases');
    console.assert($$('.film').length === 3 && $$('.reel video').length === 3, 'videos');
    console.assert($$('.field').length === 4 && $$('.seals li').length === 4 && $('#demo-form').elements.length >= 6 && $$('.bento2 .tile').length === 7, 'marketing sections');
    console.assert($$('.chapter').length === 4 && $$('.s').every(el => el.style.getPropertyValue('--at')), 'demo steps');
    const broken = $$('img').filter(i => i.complete && !i.naturalWidth).map(i => i.src);
    console.assert(!broken.length, 'broken images', broken);
    const low = lowContrast();
    console.assert(!low.length, 'low contrast in ' + (isDark() ? 'dark' : 'day') + ' mode', low);
    console.log('check done', isDark() ? 'dark' : 'day', 'low contrast:', low.length);
  });
}
