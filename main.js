(() => {
  // Mobile menu
  const burger = document.querySelector('.burger');
  const menu = document.getElementById('menu');
  const setMenu = (open) => {
    menu.classList.toggle('is-open', open);
    burger.setAttribute('aria-expanded', String(open));
    burger.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
  };
  burger.addEventListener('click', () => setMenu(!menu.classList.contains('is-open')));
  menu.addEventListener('click', (e) => { if (e.target.closest('a')) setMenu(false); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape') setMenu(false); });

  // Eye tracking — the only thing on the page that moves.
  // The photo's eyes are plain golden domes; each pupil is drawn on top, clipped to
  // the eye, and slides toward the cursor. Coordinates are in photo pixels.
  const svg = document.querySelector('.stage__eyes');
  const VB_W = 2336, VB_H = 1744;
  const MAX_X = 20, MAX_Y = 14;   // pupil travel
  const REACH = 0.42;             // cursor distance (fraction of hero height) for ~3/4 travel
  const eyes = [...svg.querySelectorAll('.eye')].map((el) => ({
    el, pupil: el.querySelector('.pupil'),
    cx: +el.dataset.cx, cy: +el.dataset.cy, tilt: +el.dataset.tilt,
    x: 0, y: 0, tx: 0, ty: 0,
  }));
  let raf = 0;

  // Both eyes share one gaze, measured from the point between them, so they
  // always move together and reach their limits at the same time.
  const MID_X = (eyes[0].cx + eyes[1].cx) / 2, MID_Y = (eyes[0].cy + eyes[1].cy) / 2;
  const aim = (mx, my) => {
    const r = svg.getBoundingClientRect();
    const dx = mx - (r.left + (MID_X / VB_W) * r.width);
    const dy = my - (r.top + (MID_Y / VB_H) * r.height);
    const tx = Math.tanh(dx / (r.height * REACH)) * MAX_X;
    const ty = Math.tanh(dy / (r.height * REACH)) * MAX_Y;
    eyes.forEach((e) => { e.tx = tx; e.ty = ty; });
    if (!raf) raf = requestAnimationFrame(tick);
  };

  const tick = () => {
    raf = 0;
    let moving = false;
    eyes.forEach((e) => {
      e.x += (e.tx - e.x) * 0.18;
      e.y += (e.ty - e.y) * 0.18;
      if (Math.abs(e.tx - e.x) > 0.02 || Math.abs(e.ty - e.y) > 0.02) moving = true;
      // The eye is a dome: the pupil narrows as it nears the rim.
      const squeeze = 1 - 0.15 * Math.abs(e.x) / MAX_X;
      e.el.setAttribute('transform', `translate(${(e.cx + e.x).toFixed(2)} ${(e.cy + e.y).toFixed(2)})`);
      e.pupil.setAttribute('transform', `rotate(${e.tilt}) scale(${squeeze.toFixed(3)} 1)`);
    });
    if (moving) raf = requestAnimationFrame(tick);
  };

  const centerGaze = () => {
    eyes.forEach((e) => { e.tx = 0; e.ty = 0; });
    if (!raf) raf = requestAnimationFrame(tick);
  };
  document.documentElement.addEventListener('pointerleave', centerGaze);

  // Reset only at the start of a downward gesture, including scrollbar drags.
  let previousY = Math.max(0, scrollY), lastDown = -Infinity;
  addEventListener('scroll', () => {
    const y = Math.max(0, scrollY);
    if (y > previousY) {
      const now = performance.now();
      if (now - lastDown > 180) centerGaze();
      lastDown = now;
    } else if (y < previousY) {
      lastDown = -Infinity;
    }
    previousY = y;
  }, { passive: true });

  let pointerX, pointerY;
  addEventListener('pointermove', (e) => {
    const { clientX: x, clientY: y } = e;
    if (x === pointerX && y === pointerY) return;
    pointerX = x; pointerY = y;
    if (e.pointerType === 'mouse' && (e.buttons || x < 0 || x >= document.documentElement.clientWidth)) return;
    aim(x, y);
  }, { passive: true });

  // Tongue: rests out, and every few seconds flickers, slips back into the mouth,
  // and flicks out again. Seen from above, a tongue waving up and down reads as
  // getting shorter and longer, so the flicker is a quick squash in length.
  const tongue = document.querySelector('.tongue');
  if (tongue && tongue.animate && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const rnd = (a, b) => a + Math.random() * (b - a);
    const pose = (len, wide = 1, tilt = 0) => ({ transform: `rotate(${tilt}deg) scale(${wide}, ${len})` });
    const play = (frames, duration) =>
      tongue.animate(frames, { duration, easing: 'ease-in-out', fill: 'forwards' }).finished;
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const flicker = (times) => {
      const frames = [pose(1)];
      for (let i = 0; i < times; i++) {
        frames.push(pose(rnd(.7, .82), 1.05, rnd(-3, 3)), pose(rnd(.96, 1.03), 1, rnd(-1, 1)));
      }
      frames.push(pose(1));
      return play(frames, times * 150);
    };
    (async () => {
      for (;;) {
        await wait(rnd(2600, 6500));
        if (document.hidden) continue;
        await flicker(Math.random() < .5 ? 2 : 3);
        await play([pose(1), pose(0, .85)], 150);          // slips in
        await wait(rnd(450, 1500));
        await play([pose(0, .85), pose(1.04)], 130);       // flicks out
        await flicker(Math.random() < .6 ? 2 : 1);
      }
    })();
  }

  // Venom: while the pointer is over the fangs, a drop swells at each tip and falls.
  const fangs = document.querySelector('.fangs');
  if (fangs) {
    const zone = fangs.querySelector('.fangs__zone');
    const tips = [...fangs.querySelectorAll('.fangs__tip')];
    let over = false, timer = 0;
    const drop = (tip) => {
      const d = document.createElement('i');
      d.className = 'venom';
      d.style.setProperty('--fall', Math.round(fangs.offsetHeight * (.26 + Math.random() * .1)) + 'px');
      d.style.setProperty('--t', (1.5 + Math.random() * .5).toFixed(2) + 's');
      d.addEventListener('animationend', () => d.remove());
      tip.appendChild(d);
    };
    const loop = () => {
      if (!over) return;
      drop(tips[Math.floor(Math.random() * tips.length)]);
      timer = setTimeout(loop, 700 + Math.random() * 900);
    };
    zone.addEventListener('pointerenter', () => {
      if (over) return;
      over = true;
      drop(tips[0]);
      setTimeout(() => over && drop(tips[1]), 260);
      timer = setTimeout(loop, 1100);
    });
    const stop = () => { over = false; clearTimeout(timer); };
    zone.addEventListener('pointerleave', stop);
    zone.addEventListener('pointercancel', stop);
  }

  // Profile eye: the slit pupil slides toward the pointer, like the eyes in the hero.
  const jewel = document.querySelector('.jewel');
  if (jewel) {
    const box = jewel.ownerSVGElement;
    const CX = 1177, CY = 860, JX = 46, JY = 10;
    let x = 0, y = 0, tx = 0, ty = 0, run = 0;
    const step = () => {
      x += (tx - x) * .16; y += (ty - y) * .16;
      jewel.setAttribute('transform', `translate(${(CX + x).toFixed(2)} ${(CY + y).toFixed(2)}) scale(${(1 - .12 * Math.abs(x) / JX).toFixed(3)} 1)`);
      run = Math.abs(tx - x) + Math.abs(ty - y) > .05 ? requestAnimationFrame(step) : 0;
    };
    const look = (mx, my) => {
      const r = box.getBoundingClientRect();
      if (r.bottom < 0 || r.top > innerHeight) return;
      tx = Math.tanh((mx - (r.left + (CX / 2336) * r.width)) / (r.width * .45)) * JX;
      ty = Math.tanh((my - (r.top + (CY / 1744) * r.height)) / (r.height * .45)) * JY;
      if (!run) run = requestAnimationFrame(step);
    };
    addEventListener('pointermove', (e) => look(e.clientX, e.clientY), { passive: true });
    document.documentElement.addEventListener('pointerleave', () => { tx = ty = 0; if (!run) run = requestAnimationFrame(step); });
  }

  // Scroll scene: p runs 0-1 through .pin. Only transform and opacity change.
  const pin = document.querySelector('.pin');
  if (pin) {
    const q = (s) => document.querySelector(s);
    const stage = q('.stage'), world = q('.world'), rider = q('.rider'), front = q('.stage__front');
    const rest = q('.stage__rest'), clean = q('.word--clean'), shade = q('.hero__shade'), veil = q('.veil');
    const ui = [...document.querySelectorAll('.hero__lede, .rail')];
    const text = q('.grip__text'), facts = q('.grip__facts');
    const still = matchMedia('(max-aspect-ratio: 1 / 1), (prefers-reduced-motion: reduce)');
    const cl = (v) => Math.max(0, Math.min(1, v));
    const ss = (a, b, v) => { const x = cl((v - a) / (b - a)); return x * x * (3 - 2 * x); };
    // Head and neck skin. Rows above the back of the head are shifted sideways along a
    // travelling wave, so the neck bends like a body instead of sliding as a flat cut-out.
    const skin = q('.rider__skin'), headImg = q('.stage__img--head'), sx = skin.getContext('2d');
    const pic = new Image(); let picOk = false, last = [0, 0];
    pic.onload = () => { picOk = true; rider.classList.add('has-skin'); draw(last[0], last[1]); };
    pic.src = skin.dataset.src;
    const JOIN = 1078 / 2048, REACH = 760 / 2048, SWAY = 24 / 1365;
    const draw = (phase, amp) => {
      last = [phase, amp];
      if (!picOk) return;
      const w = Math.min(1365, Math.round(skin.clientWidth * Math.min(devicePixelRatio || 1, 2)));
      if (!w) return;
      const hgt = Math.round(w * 2048 / 1365);
      if (skin.width !== w || skin.height !== hgt) { skin.width = w; skin.height = hgt; }
      sx.globalCompositeOperation = 'source-over';
      sx.clearRect(0, 0, w, hgt);
      const k = pic.naturalHeight / hgt, join = Math.round(JOIN * hgt), step = 2;
      sx.drawImage(pic, 0, join * k, pic.naturalWidth, pic.naturalHeight - join * k, 0, join, w, hgt - join);
      for (let y = 0; y < join; y += step) {
        const d = (join - y) / hgt, e = cl(d / REACH), grow = e * e * (3 - 2 * e);
        const dx = amp * SWAY * w * grow * Math.sin(phase - d * 2.4);
        sx.drawImage(pic, 0, y * k, pic.naturalWidth, (step + .6) * k, dx, y, w, step + .6);
      }
      // Shade the neck toward the top so it comes out of the dark, as in the photo.
      const g = sx.createLinearGradient(0, 0, 0, join);
      g.addColorStop(0, 'rgba(2, 6, 3, .6)'); g.addColorStop(.6, 'rgba(2, 6, 3, .5)'); g.addColorStop(.8, 'rgba(2, 6, 3, .26)');
      g.addColorStop(.95, 'rgba(2, 6, 3, .04)'); g.addColorStop(1, 'rgba(2, 6, 3, 0)');
      sx.globalCompositeOperation = 'source-atop';
      sx.fillStyle = g; sx.fillRect(0, 0, w, join);
    };
    // slow: the same scroll position, eased much more heavily. It drives the neck so the body
    // settles slowly after the scroll, without any back-and-forth.
    const scene = (p, slow = p) => {
      const t = still.matches ? 0 : cl(p / .8), H = stage.offsetHeight;
      const ts = still.matches ? 0 : cl(slow / .8), drift = ss(0, 1, ts);
      const m = .6 * t + .4 * ss(0, 1, t);
      world.style.transform = `translate3d(0, ${(-1.2 * H * m).toFixed(2)}px, 0)`;
      // One slow drift from a slight lean one way to a slight lean the other. No repeats.
      const phase = -.9 + 2 * drift, bend = ss(.14, .5, ts);
      rider.style.transform = `translate3d(${(Math.sin(phase) * .004 * H * bend).toFixed(2)}px, ${(.085 * H * m).toFixed(2)}px, 0) rotate(${(Math.sin(phase + .4) * .7 * bend).toFixed(3)}deg) scale(${(1 + .05 * m).toFixed(4)})`;
      draw(phase, bend);
      front.style.transform = `translate3d(0, ${(-2.55 * H * ss(.04, .9, t)).toFixed(2)}px, 0)`;
      clean.style.opacity = ss(.04, .22, t);
      shade.style.setProperty('--foot', (1 - ss(.02, .3, t)).toFixed(3));
      const out = 1 - ss(.02, .2, t);
      ui.forEach((e) => { e.style.opacity = out; e.style.translate = `0 ${(-30 * (1 - out)).toFixed(2)}vh`; e.style.pointerEvents = out < .5 ? 'none' : ''; });
      veil.style.opacity = ss(.45, 1, t);
      const a = ss(.6, .92, t), f = ss(.68, 1, t);
      text.style.opacity = a; text.style.transform = `translateY(${(14 * (1 - a)).toFixed(2)}vh)`;
      facts.style.opacity = f; facts.style.transform = `translateY(${(18 * (1 - f)).toFixed(2)}vh)`;
    };
    window.__scene = scene;
    let cur = 0, slow = 0, target = 0, run = 0;
    const read = () => {
      target = cl(-pin.getBoundingClientRect().top / Math.max(1, pin.offsetHeight - innerHeight));
      if (!run) run = requestAnimationFrame(step);
    };
    const step = () => {
      cur += (target - cur) * .16; slow += (target - slow) * .045;
      if (Math.abs(target - cur) < .0004) cur = target;
      if (Math.abs(target - slow) < .0004) slow = target;
      scene(cur, slow);
      run = cur === target && slow === target ? 0 : requestAnimationFrame(step);
    };
    addEventListener('scroll', read, { passive: true });
    addEventListener('resize', read);
    still.addEventListener('change', read);
    cur = cl(-pin.getBoundingClientRect().top / Math.max(1, pin.offsetHeight - innerHeight));
    target = slow = cur; scene(cur);
  }

  // Footer sign-up: a design concept, so nothing is sent anywhere.
  const signup = document.querySelector('.signup');
  if (signup) signup.addEventListener('submit', (e) => {
    e.preventDefault();
    const input = signup.querySelector('input');
    input.value = ''; input.placeholder = 'Thanks — you are on the list.';
  });
})();
