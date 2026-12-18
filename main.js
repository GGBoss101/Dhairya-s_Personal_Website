{
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- Skills, written as sets ---------- */
const SETS = [
  ['Languages', ['Python', 'TypeScript', 'JavaScript', 'Java', 'C', 'C++', 'R', 'HTML/CSS', 'Bash']],
  ['Frameworks', ['React', 'React Native', 'Expo', 'Next.js', 'Node.js', 'FastAPI', 'REST APIs', 'MongoDB', 'NumPy', 'pandas']],
  ['AI and ML', ['LLM APIs', 'Prompt engineering', 'Computer vision', 'Machine learning', 'Model evaluation']],
  ['Tools', ['Git', 'GitHub Actions (CI/CD)', 'Jest', 'pytest', 'Linux/Unix', 'HPC clusters', 'Vite', 'Sphinx', 'Jupyter', 'SSH']]
];
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const setsEl = document.getElementById('sets');
if (setsEl) setsEl.innerHTML = SETS.map(([name, els]) =>
  `<div class="set"><h3>${esc(name)} =</h3><div class="els"><span class="br">{</span>${els.map((e, i) => `<span class="el">${esc(e)}</span>${i < els.length - 1 ? '<span aria-hidden="true">,</span>' : ''}`).join('')}<span class="br">}</span></div></div>`
).join('');

/* ---------- Fonts and KaTeX load in the background, so a slow connection never holds up the page ---------- */
const sheet = id => new Promise((done, fail) => {
  const pre = document.getElementById(id), l = document.createElement('link');
  l.rel = 'stylesheet'; l.onload = done; l.onerror = fail; l.href = pre.href;
  document.head.append(l);
});
sheet('css-fonts').catch(() => {});
let mathReady = false; // until then, the plain-text formulas already in the page are shown
Promise.all([sheet('css-math'), new Promise((done, fail) => {
  const s = document.getElementById('js-math'); // comes after this script, so it can't have finished yet
  s.addEventListener('load', done); s.addEventListener('error', fail);
})]).then(() => {
  mathReady = true;
  document.querySelectorAll('.math[data-tex]').forEach(el => {
    try { katex.render(el.dataset.tex, el, { throwOnError: false, displayMode: false }); } catch (e) {}
  });
  formula();
}).catch(() => {});

/* ---------- Hero: live domain colouring of f(z) ---------- */
const canvas = document.getElementById('dc');
const plane = document.getElementById('plane');
const MAX = 16;
const BASE = [ // x, y, +1 zero / -1 pole, orbit phase
  [-1.15, 0.35, 1, 0.0], [0.55, -0.45, 1, 1.7], [1.35, 0.55, 1, 3.1],
  [0.15, 0.75, -1, 4.2], [-0.45, -0.7, -1, 2.4]
];
let pts = BASE.map(p => p.slice());
let sign = 1;
const cursor = { x: 0.3, y: 0.1, tx: 0.3, ty: 0.1, on: true };
let gl = null, prog = null, uRes, uT, uN, uP, uS;
const SCALE = 3.4;

const VS = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
const FS = `precision highp float;
uniform vec2 res;uniform float t;uniform int n;uniform vec3 P[${MAX}];uniform float sc;
void main(){
  vec2 z=(gl_FragCoord.xy-.5*res)/res.y*sc;
  float a=0.,m=0.;
  for(int i=0;i<${MAX};i++){ if(i>=n) break; vec2 d=z-P[i].xy; a+=P[i].z*atan(d.y,d.x); m+=P[i].z*.5*log(dot(d,d)+1e-7); }
  float h=a/6.2831853+t*.02;
  vec3 c=.5+.5*cos(6.2831853*(h+vec3(0.,.33,.67)));
  c=mix(c,c*c*1.25,.35);
  float r=fract(m/.6931472-t*.25);
  float ring=.72+.28*smoothstep(0.,.95,r);
  float ph=fract(a/6.2831853*12.);
  float line=.86+.14*smoothstep(0.,.08,ph)*smoothstep(1.,.92,ph);
  c*=ring*line;
  float v=length((gl_FragCoord.xy-.5*res)/res.y);
  c*=1.-.25*smoothstep(.4,1.1,v);
  gl_FragColor=vec4(c,1.);
}`;

function initGL() {
  if (!canvas) return false;
  gl = canvas.getContext('webgl', { antialias: false, premultipliedAlpha: false });
  if (!gl) return false;
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  try {
    prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error('link');
  } catch (e) { gl = null; return false; }
  gl.useProgram(prog);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'p');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  uRes = gl.getUniformLocation(prog, 'res'); uT = gl.getUniformLocation(prog, 't');
  uN = gl.getUniformLocation(prog, 'n'); uP = gl.getUniformLocation(prog, 'P'); uS = gl.getUniformLocation(prog, 'sc');
  return true;
}

function size() {
  if (!gl) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  const w = Math.max(1, Math.round(canvas.clientWidth * dpr)), h = Math.max(1, Math.round(canvas.clientHeight * dpr));
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  gl.viewport(0, 0, w, h);
}

function toPlane(ev) {
  const r = canvas.getBoundingClientRect();
  return { x: (ev.clientX - r.left - r.width / 2) / r.height * SCALE, y: -(ev.clientY - r.top - r.height / 2) / r.height * SCALE };
}

// The formula on the graph is the function being drawn: the counts are the zeros and poles on
// screen right now, and c is the zero that follows the cursor.
const fz = document.getElementById('fz'), fc = document.getElementById('fc');
function formula(added) {
  if (!mathReady || !fz) return;
  const zeros = pts.filter(p => p[2] > 0).length, poles = pts.length - zeros;
  const n = (k, s) => added === s ? `\\htmlClass{fz-n}{${k}}` : k;
  const src = `\\displaystyle f(z)=\\frac{(z-\\htmlClass{fz-c}{c})\\prod_{k=1}^{${n(zeros, 1)}}(z-a_k)}{\\prod_{k=1}^{${n(poles, -1)}}(z-b_k)}`;
  try { katex.render(src, fz, { strict: false, trust: ctx => ctx.command === '\\htmlClass' }); } catch (e) {}
}
let shown = '';
function showC() {
  const s = `${cursor.x < 0 ? '−' : ''}${Math.abs(cursor.x).toFixed(2)} ${cursor.y < 0 ? '−' : '+'} ${Math.abs(cursor.y).toFixed(2)}`;
  if (fc && s !== shown) { shown = s; fc.innerHTML = s + '<i>i</i>'; }
}

const data = new Float32Array(MAX * 3);
let visible = true;
function frame(ms) {
  const t = reduce ? 0 : ms / 1000;
  const ease = reduce ? 1 : 0.12;
  cursor.x += (cursor.tx - cursor.x) * ease;
  cursor.y += (cursor.ty - cursor.y) * ease;
  let n = 0;
  for (const p of pts) {
    if (n >= MAX - 1) break;
    const wob = reduce ? 0 : 0.12;
    data[n * 3] = p[0] + wob * Math.cos(t * 0.35 + p[3]);
    data[n * 3 + 1] = p[1] + wob * Math.sin(t * 0.27 + p[3] * 1.3);
    data[n * 3 + 2] = p[2];
    n++;
  }
  if (cursor.on) { data[n * 3] = cursor.x; data[n * 3 + 1] = cursor.y; data[n * 3 + 2] = 1; n++; }
  showC();
  size();
  gl.uniform2f(uRes, canvas.width, canvas.height);
  gl.uniform1f(uT, t);
  gl.uniform1i(uN, n);
  gl.uniform1f(uS, SCALE);
  gl.uniform3fv(uP, data);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  if (!reduce && visible) requestAnimationFrame(frame);
}

if (initGL()) {
  plane.style.background = 'none';
  formula();
  const io = new IntersectionObserver(es => {
    const was = visible; visible = es[0].isIntersecting;
    if (visible && !was && !reduce) requestAnimationFrame(frame);
  });
  io.observe(plane);
  requestAnimationFrame(frame);
  const redraw = () => { if (reduce) requestAnimationFrame(frame); };
  document.getElementById('top').addEventListener('pointermove', ev => {
    if (ev.pointerType === 'touch') return;
    const q = toPlane(ev); cursor.tx = q.x; cursor.ty = q.y; redraw();
  });
  plane.addEventListener('click', ev => {
    // Each click leaves a zero or a pole in turn; only the last six marks stay.
    if (pts.length >= BASE.length + 6) pts.splice(BASE.length, 1);
    const q = toPlane(ev);
    cursor.tx = q.x + 0.5; cursor.ty = q.y;
    pts.push([q.x, q.y, sign, Math.random() * 6.28]);
    formula(sign);
    sign = -sign;
    const r = plane.getBoundingClientRect(), dot = document.createElement('i');
    dot.className = 'ripple'; dot.style.left = ev.clientX - r.left + 'px'; dot.style.top = ev.clientY - r.top + 'px';
    plane.append(dot); setTimeout(() => dot.remove(), 750);
    redraw();
  });
  const ro = new ResizeObserver(() => redraw());
  ro.observe(canvas);
} else if (canvas) {
  canvas.remove();
  document.getElementById('hint').remove();
}

const $ = id => document.getElementById(id);
const wait = ms => new Promise(r => setTimeout(r, reduce ? 0 : ms));

/* ---------- Polo: snap the poster (a replay, no model call) ---------- */
{
  const box = $('snap'), go = $('snap-go'), rows = [...box.querySelectorAll('.ticket div')];
  go.addEventListener('click', async () => {
    go.disabled = true;
    rows.forEach(r => r.classList.remove('in'));
    box.classList.add('shooting');
    go.textContent = 'Reading the poster';
    await wait(600);
    for (const r of rows) { r.classList.add('in'); await wait(260); }
    box.classList.remove('shooting');
    go.textContent = 'Take it again'; go.disabled = false;
  });
}

/* ---------- Karole: normal queue vs the backend's line_up_time rule ---------- */
{
  const COLORS = { Aiko: '#ff7aa3', Ben: '#ffc531', Chen: '#5cc8ff', Dana: '#5fdb9a' };
  const lineUp = (k, t) => k <= 1 ? t : t + Math.min(10 + 5 * (k - 2), 30);
  const seen = {};
  const fifo = ['Aiko', 'Aiko', 'Aiko', 'Ben', 'Chen', 'Dana'].map((who, t) => {
    const k = seen[who] = (seen[who] || 0) + 1;
    return { who, k, line: lineUp(k, t) };
  });
  const fair = fifo.slice().sort((a, b) => a.line - b.line);
  const list = $('fq-list');
  for (const s of fifo) {
    s.el = document.createElement('li');
    s.el.innerHTML = `<i style="background:${COLORS[s.who]}">${s.who[0]}</i>${s.who}<em>song ${s.k}</em>`;
  }
  const show = (order, move) => {
    const before = move && !reduce ? order.map(s => s.el.getBoundingClientRect().top) : null;
    order.forEach(s => list.append(s.el));
    if (before) order.forEach((s, i) => {
      const dy = before[i] - s.el.getBoundingClientRect().top;
      if (dy) s.el.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 550, easing: 'cubic-bezier(.3,1.3,.5,1)' });
    });
    const ahead = order.findIndex(s => s.who === 'Dana');
    $('fq-say').textContent = order === fair
      ? `Dana waits through ${ahead} songs instead of 5. Each extra song you add waits longer, so everyone gets a turn.`
      : `Dana sits through ${ahead} songs, three of them Aiko's. Switch to Karole's queue.`;
  };
  const btns = [...$('fq').querySelectorAll('[data-q]')];
  btns.forEach(b => b.addEventListener('click', () => {
    btns.forEach(x => x.setAttribute('aria-pressed', x === b));
    show(b.dataset.q === 'fair' ? fair : fifo, true);
  }));
  show(fifo, false);
}

/* ---------- Insight UBC: guess the higher average (means computed from the project's dataset) ---------- */
{
  const PAIRS = [
    [['cpsc', '320', 'Algorithms', 70.03], ['cpsc', '310', 'Software engineering', 77.99]],
    [['phil', '120', 'Logic and critical thinking', 70.67], ['math', '220', 'Mathematical proof', 64.73]],
    [['hist', '102', 'History since 1500', 64.49], ['math', '200', 'Calculus III', 67.09]],
    [['cpsc', '340', 'Machine learning', 75.69], ['psyc', '101', 'Intro psychology', 68.34]],
    [['math', '101', 'Integral calculus', 65.47], ['phys', '101', 'Energy and waves', 73.34]]
  ];
  let n = 0, right = 0;
  const pair = $('qz-pair'), say = $('qz-say'), next = $('qz-next');
  const query = p => JSON.stringify({
    WHERE: { AND: [
      { OR: p.map(c => ({ AND: [{ IS: { sections_dept: c[0] } }, { IS: { sections_id: c[1] } }] })) },
      { GT: { sections_year: 1900 } }
    ] },
    OPTIONS: { COLUMNS: ['sections_dept', 'sections_id', 'mean'], ORDER: { dir: 'DOWN', keys: ['mean'] } },
    TRANSFORMATIONS: { GROUP: ['sections_dept', 'sections_id'], APPLY: [{ mean: { AVG: 'sections_avg' } }] }
  }, null, 2);
  const deal = () => {
    const p = PAIRS[n];
    next.hidden = true;
    say.textContent = n ? `${right} of ${n} so far.` : 'Take a guess.';
    $('qz-out').textContent = query(p);
    pair.innerHTML = p.map(c => `<button type="button"><b>${c[0].toUpperCase()} ${c[1]}</b><span>${c[2]}</span><strong>${c[3].toFixed(1)}%</strong></button>`).join('');
    const bs = [...pair.children], win = p[0][3] > p[1][3] ? 0 : 1;
    bs.forEach((b, i) => b.addEventListener('click', () => {
      bs.forEach((x, k) => { x.disabled = true; x.classList.add('shown'); x.classList.toggle('win', k === win); });
      if (i === win) right++;
      n++;
      const last = n === PAIRS.length;
      say.textContent = (i === win ? 'Right.' : 'Nope.') + (last ? ` You got ${right} of ${n}.` : '');
      next.textContent = last ? 'Play again' : 'Next pair';
      next.hidden = false;
    }));
  };
  next.addEventListener('click', () => { if (n === PAIRS.length) { n = 0; right = 0; } deal(); pair.firstElementChild.focus({ preventScroll: true }); });
  deal();
}

/* ---------- Robust PCA: wipe between the real video and the pixels the model flagged ---------- */
{
  // Both sheets hold 60 consecutive 64x64 frames, ten to a row, exported from the project's code.
  const cv = $('road'), x = cv.getContext('2d'), S = cv.width, box = $('wipe'), range = $('wipe-r');
  const load = src => { const im = new Image(); im.onload = () => draw(performance.now()); im.src = src; return im; };
  let touched = false, on = false, t0 = 0;
  const draw = ms => {
    if (!touched && !reduce) range.value = 50 + 25 * Math.sin((ms - t0) / 1100);
    const pct = Number(range.value), cut = S * pct / 100;
    box.style.setProperty('--x', pct + '%');
    const f = reduce ? 8 : Math.floor(ms / 125) % 60, sx = f % 10 * 64, sy = Math.floor(f / 10) * 64;
    x.imageSmoothingQuality = 'high';
    if (video.naturalWidth) x.drawImage(video, sx, sy, 64, 64, 0, 0, S, S);
    if (found.naturalWidth) {
      x.save(); x.beginPath(); x.rect(cut, 0, S - cut, S); x.clip();
      x.drawImage(found, sx, sy, 64, 64, 0, 0, S, S);
      x.restore();
    }
  };
  const video = load('assets/cars-video.png'), found = load('assets/cars-found.png');
  const loop = ms => { draw(ms); if (on && !reduce) requestAnimationFrame(loop); };
  range.addEventListener('pointerdown', () => { touched = true; });
  range.addEventListener('input', () => { touched = true; if (reduce) draw(0); });
  const wio = new IntersectionObserver(es => {
    const was = on; on = es[0].isIntersecting;
    if (on && !was && !reduce) { t0 = performance.now(); requestAnimationFrame(loop); }
  });
  wio.observe(cv);
}

/* ---------- Pickup UBC: every piece of litter you bin brings part of the scene back ---------- */
{
  // Small litter sprites, drawn one character per pixel to sit beside the club's own art.
  const INK = { k: '#1d1433', w: '#f4ecd8', s: '#b9c0d4', S: '#848cab', r: '#f2545b', R: '#b8323f', b: '#b5794a', g: '#4fb36a', c: '#9fe3ff', C: '#5fb4e0', y: '#ffd84f', o: '#ffab3d' };
  const px = art => {
    const rows = art.trim().split(/\s+/), c = document.createElement('canvas');
    c.width = rows[0].length; c.height = rows.length;
    const g = c.getContext('2d');
    rows.forEach((r, y) => [...r].forEach((ch, x) => { if (INK[ch]) { g.fillStyle = INK[ch]; g.fillRect(x, y, 1, 1); } }));
    return c.toDataURL();
  };
  const A = 'assets/pickup-';
  const bag = A + 'trash-bag.webp';
  const can = px('..kkkkkk.. .kssssSSk. kkkkkkkkkk krrrrrrrRk krwwrrrrRk krrwwwrrRk krrrrwwwRk krrrrrrrRk krrrrrrrRk kkkkkkkkkk .kssssSSk. ..kkkkkk..');
  const cup = px('..kkkkkkkk.. .kwwwwwwwwk. kkkkkkkkkkkk .kwwwwwwwsk. .kwwwwwwwsk. .kbbbbbbbbk. .kbbbggbbbk. .kbbbggbbbk. .kbbbbbbbbk. ..kwwwwwsk.. ..kwwwwwsk.. ..kwwwwwsk.. ..kkkkkkkk..');
  const bottle = px('...kkkk... ...krrk... ...kkkk... ...kcCk... ..kccCCk.. .kcwcccCk. .kcwcccCk. .kwwwwwwk. .kwggggwk. .kwggggwk. .kwwwwwwk. .kcwcccCk. .kcwcccCk. .kcccccCk. ..kkkkkk..');
  const apple = px('.....kk... ....kbk... .kkkkkkkk. krrrrrrrRk .krrwwrRk. ..kkwwkk.. ...kwwk... ...kkwk... ...kwwk... ..kkwwkk.. .krrwwrRk. krrrrrrrRk .kkkkkkkk.');
  const sun = px('.....yyyyyy..... ...yyyyyyyyyy... ..yyyyyyyyyyyy.. .yyywwyyyyyyyyy. .yywwyyyyyyyyyy. yyywyyyyyyyyyyyy yyyyyyyyyyyyyyyy yyyyyyyyyyyyyyyo yyyyyyyyyyyyyyyo yyyyyyyyyyyyyyoo yyyyyyyyyyyyyyoo .yyyyyyyyyyyyoo. .yyyyyyyyyyyooo. ..yyyyyyyyyooo.. ...yyyyyoooo.... .....ooooo......');
  const LITTER = [[bag, 3, 34, 'trash bag'], [can, 14, 74, 'can'], [cup, 24, 18, 'coffee cup'], [bag, 34, 62, 'trash bag'], [bottle, 45, 22, 'bottle'], [apple, 54, 70, 'apple core'], [bag, 63, 20, 'trash bag'], [can, 72, 66, 'can']];
  // sprite, left %, bottom, width (in the scene's own units, see --s in the CSS); "sky" ones drift in instead of growing
  const GROW = [['bush', 14, 100, 170], ['cloud-long', 4, 270, 230, 'sky'], ['flower', 36, 108, 34], ['tree', 1, 96, 168], ['mushroom', 47, 106, 64], ['cloud', 70, 240, 150, 'sky'], ['flag', 57, 106, 62], ['flower', 69, 108, 42]];
  const yard = $('yard'), bags = $('yd-bags'), bin = $('yd-bin'), say = $('yd-say'), sub = $('yd-sub'), again = $('yd-again'), grow = $('yd-grow');
  $('yd-sun').src = sun;
  let best = Infinity, round = 0;
  grow.innerHTML = GROW.map(([n, l, b, w, sky]) => `<img src="${A + n}.webp" alt="" class="${sky || ''}" style="left:${l}%;bottom:calc(var(--lawn) + ${b - 126}*var(--s));width:calc(${w}*var(--s))">`).join('');
  const at = (el, cls, x, y) => { el.className = cls; el.style.left = x + 'px'; el.style.top = y + 'px'; yard.append(el); setTimeout(() => el.remove(), 900); };
  const glints = (x, y, n, far) => {
    for (let i = 0; i < n; i++) {
      const s = new Image(); s.src = A + 'sparkles.webp'; s.alt = '';
      const t = i / n * 6.28 + .5;
      s.style.setProperty('--dx', Math.cos(t) * far + 'px'); s.style.setProperty('--dy', Math.sin(t) * far + 'px');
      at(s, 'glint', x, y);
    }
  };
  const start = () => {
    const mine = ++round;
    let done = 0, t0 = 0;
    yard.classList.remove('done'); yard.style.setProperty('--p', 0);
    [...grow.children].forEach(g => g.classList.remove('up'));
    bin.src = A + 'bin-green.webp';
    say.textContent = 'Tap the trash!';
    sub.textContent = best < Infinity ? `Time to beat: ${best.toFixed(1)} seconds.` : 'Clean up and see what grows back.';
    bags.innerHTML = LITTER.map(([src, l, b, name], i) => `<button type="button" class="bag" style="--l:${l}%;bottom:calc(var(--lawn)*${(b / 126).toFixed(2)});--i:${i};z-index:${100 - b}" aria-label="Pick up the ${name}"><img src="${src}" alt=""></button>`).join('');
    for (const el of bags.children) el.addEventListener('click', ev => {
      if (el.disabled) return;
      if (!done) t0 = performance.now();
      const y = yard.getBoundingClientRect(), a = el.getBoundingClientRect(), z = bin.getBoundingClientRect();
      const cx = a.left + a.width / 2 - y.left, cy = a.top - y.top;
      el.style.transform = `translate(${z.left + z.width / 2 - a.left - a.width / 2}px,${z.top - a.top}px) rotate(200deg) scale(.4)`;
      el.classList.add('gone'); el.disabled = true;
      const plus = document.createElement('p'); plus.textContent = '+XP'; at(plus, 'plus', cx - 20, cy - 10);
      glints(cx, cy + a.height / 2, 3, z.width * .44);
      grow.children[done].classList.add('up');
      done++;
      yard.style.setProperty('--p', done / LITTER.length);
      setTimeout(() => { bin.classList.remove('gulp'); void bin.offsetWidth; bin.classList.add('gulp'); }, reduce ? 0 : 450);
      if (ev.detail === 0) [...bags.children].find(b => !b.disabled)?.focus(); // keep keyboard players moving
      if (done < LITTER.length) { say.textContent = `${LITTER.length - done} to go`; return; }
      const secs = (performance.now() - t0) / 1000, record = secs < best;
      const again2 = best < Infinity;
      best = Math.min(best, secs);
      say.textContent = `Clean in ${secs.toFixed(1)}s${again2 && record ? '. New best!' : ''}`;
      sub.textContent = 'The real club has picked up 918 lb.';
      setTimeout(() => {
        if (mine !== round) return;
        bin.src = A + 'bin-full.webp';
        yard.classList.add('done');
        glints(y.width / 2, y.height * .5, 10, Math.min(260, y.width * .4));
        if (ev.detail === 0) again.focus();
      }, reduce ? 0 : 700);
    });
  };
  again.addEventListener('click', start);
  start();
}

/* ---------- Lightbox for screenshots ---------- */
const lb = $('lb'), lbi = $('lbi');
if (lb && lb.showModal) {
  document.querySelectorAll('.shot').forEach(f => {
    const img = f.querySelector('img');
    f.setAttribute('tabindex', '0');
    f.setAttribute('role', 'button');
    f.setAttribute('aria-label', 'Enlarge: ' + img.alt);
    const open = () => { lbi.src = img.src; lbi.alt = img.alt; lb.showModal(); };
    f.addEventListener('click', open);
    f.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
  });
  $('lbx').addEventListener('click', () => lb.close());
  lb.addEventListener('click', e => { if (e.target === lb) lb.close(); });
}
}
