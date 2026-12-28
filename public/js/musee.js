/* Art'reo — musée virtuel 3D, pensé pour le mobile (Three.js local, compatible CSP). */
(() => {
  'use strict';
  const T = window.THREE;
  const $ = (id) => document.getElementById(id);
  const root = $('main'), cv = $('musee'), sheet = $('sheet'), hint = $('hint');
  const say = (msg) => { hint.textContent = msg; hint.style.animation = 'none'; };

  let renderer;
  try { renderer = new T.WebGLRenderer({ canvas: cv, antialias: true }); }
  catch { return say(root.dataset.nogl); }

  const full = $('full');
  if (!document.fullscreenEnabled) full.hidden = true;
  else full.onclick = () => (document.fullscreenElement ? document.exitFullscreen() : root.requestFullscreen().catch(() => {}));

  fetch(cv.dataset.api, { headers: { Accept: 'application/json' } })
    .then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then((json) => start((json.works || []).slice(0, 32)))
    .catch((e) => { console.error('[musee]', e); say(root.dataset.error); });

  function start(list) {
    /* ---------- Outils : tout est « peint » d'avance, aucune ombre à calculer ---------- */
    const scene = new T.Scene();
    scene.background = new T.Color('#1D3557');
    scene.fog = new T.Fog('#1D3557', 12, 34);
    const camera = new T.PerspectiveCamera(70, 1, 0.1, 60);
    scene.add(new T.HemisphereLight(0xffffff, 0x6b5a48, 2.6));

    const tex = (w, h, draw) => {
      const c = document.createElement('canvas');
      c.width = w; c.height = h; draw(c.getContext('2d'));
      const t = new T.CanvasTexture(c);
      t.colorSpace = T.SRGBColorSpace;
      return t;
    };
    const basic = (o) => new T.MeshBasicMaterial(o);
    const lam = (color) => new T.MeshLambertMaterial({ color });
    const plane = (w, h) => new T.PlaneGeometry(w, h);
    const add = (geo, mat, x, y, z, parent = scene) => {
      const m = new T.Mesh(geo, mat);
      m.position.set(x, y, z); parent.add(m); return m;
    };
    const halo = (inner, outer) => tex(128, 128, (g) => {
      const d = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      d.addColorStop(0, inner); d.addColorStop(1, outer);
      g.fillStyle = d; g.fillRect(0, 0, 128, 128);
    });

    /* ---------- La salle ---------- */
    const N = list.length, L = 7, H = 4, GAP = 3.2;
    const P = Math.max(1, Math.ceil(N / 2)) * GAP + 6;
    const wall = basic({ map: tex(4, 256, (g) => {
      const d = g.createLinearGradient(0, 0, 0, 256);
      [['#cdbd9f', 0], ['#f3ead8', 0.3], ['#eadfc9', 0.75], ['#bfac8a', 1]].forEach(([c, s]) => d.addColorStop(s, c));
      g.fillStyle = d; g.fillRect(0, 0, 4, 256);
    }) });
    add(plane(P, H), wall, -L / 2, H / 2, 0).rotation.y = Math.PI / 2;
    add(plane(P, H), wall, L / 2, H / 2, 0).rotation.y = -Math.PI / 2;
    add(plane(L, H), wall, 0, H / 2, P / 2).rotation.y = Math.PI;
    add(plane(L, H), basic({ color: '#1D3557' }), 0, H / 2, -P / 2);
    add(plane(L, P), basic({ color: '#f6efe2' }), 0, H, 0).rotation.x = Math.PI / 2;

    // Frise inspirée des rayures du lamba
    const lamba = basic({ map: tex(4, 64, (g) => {
      [['#A94227', 0, 22], ['#F2E9DA', 22, 6], ['#191310', 28, 8], ['#F2E9DA', 36, 6], ['#CF9236', 42, 22]]
        .forEach(([c, y, h]) => { g.fillStyle = c; g.fillRect(0, y, 4, h); });
    }) });
    add(plane(P, 0.22), lamba, -L / 2 + 0.01, 3.4, 0).rotation.y = Math.PI / 2;
    add(plane(P, 0.22), lamba, L / 2 - 0.01, 3.4, 0).rotation.y = -Math.PI / 2;

    const wood = tex(256, 256, (g) => {
      for (let i = 0; i < 8; i++) {
        g.fillStyle = `hsl(28,42%,${26 + ((i * 7) % 11)}%)`; g.fillRect(i * 32, 0, 32, 256);
        g.fillStyle = '#0005'; g.fillRect(i * 32, 0, 1, 256); g.fillRect(i * 32, (i * 97) % 256, 32, 1);
      }
    });
    wood.wrapS = wood.wrapT = T.RepeatWrapping;
    wood.repeat.set(L / 2.4, P / 2.4);
    wood.anisotropy = 4;
    const floor = add(plane(L, P), basic({ map: wood }), 0, 0, 0);
    floor.rotation.x = -Math.PI / 2;

    document.fonts.load('600 96px Fraunces').finally(() => {
      const map = tex(1024, 256, (g) => {
        g.fillStyle = '#F2E9DA'; g.font = '600 96px Fraunces, serif';
        g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(root.dataset.name, 512, 128, 980);
      });
      add(plane(L - 1, (L - 1) / 4), basic({ map, transparent: true }), 0, 2.4, -P / 2 + 0.02);
    });

    /* ---------- Les œuvres ---------- */
    const glow = halo('rgba(255,246,220,.9)', 'rgba(255,246,220,0)'); // faux spot, gratuit pour le GPU
    const arts = list.map((w, i) => {
      const n = i % 2 ? -1 : 1; // direction vers la salle : mur gauche +1, droit -1
      const g = new T.Group();
      g.position.set(-n * (L / 2 - 0.06), 1.85, P / 2 - 4.8 - Math.floor(i / 2) * GAP);
      g.rotation.y = (n * Math.PI) / 2;
      scene.add(g);
      const light = add(plane(1, 1), basic({ map: glow, transparent: true, depthWrite: false }), 0, 0.35, -0.045, g);
      const frame = add(new T.BoxGeometry(1, 1, 0.08), basic({ color: '#3a2416' }), 0, 0, 0, g);
      const mat = add(plane(1, 1), basic({ color: '#f8f3e8' }), 0, 0, 0.043, g);
      const art = add(plane(1, 1), basic({ color: '#d5c7ab' }), 0, 0, 0.047, g);
      art.userData.i = i;
      const item = { w, g, n, art };
      item.size = (r) => {
        const aw = r >= 1 ? 2 : 2 * r, ah = r >= 1 ? 2 / r : 2;
        item.width = aw + 0.24; item.height = ah + 0.24;
        art.scale.set(aw, ah, 1); mat.scale.set(aw + 0.14, ah + 0.14, 1);
        frame.scale.set(aw + 0.24, ah + 0.24, 1); light.scale.set(aw + 1.6, ah + 2, 1);
      };
      item.size(0.8);
      return item;
    });

    // Images réduites à 768 px, 3 à la fois : pas de saccade, mémoire épargnée
    let queued = 0;
    const loadNext = () => {
      const a = arts[queued++];
      if (!a) return;
      if (!a.w.cover) return loadNext();
      const img = new Image();
      img.onload = () => {
        const r = (img.naturalWidth || 4) / (img.naturalHeight || 5);
        const cw = Math.round(r >= 1 ? 768 : 768 * r), ch = Math.round(r >= 1 ? 768 / r : 768);
        a.art.material.map = tex(cw, ch, (g) => g.drawImage(img, 0, 0, cw, ch));
        a.art.material.color.set('#fff');
        a.art.material.needsUpdate = true;
        a.size(r);
        loadNext();
      };
      img.onerror = loadNext;
      img.src = a.w.cover;
    };
    for (let i = 0; i < 3; i++) loadNext();

    /* ---------- L'avatar ---------- */
    const av = new T.Group();
    scene.add(av);
    add(plane(1, 1), basic({ map: halo('rgba(0,0,0,.55)', 'rgba(0,0,0,0)'), transparent: true, depthWrite: false }), 0, 0.01, 0, av).rotation.x = -Math.PI / 2;
    add(new T.CylinderGeometry(0.19, 0.3, 0.74, 20), lam('#A94227'), 0, 1.06, 0, av);
    add(new T.CylinderGeometry(0.236, 0.252, 0.13, 20), lam('#F2E9DA'), 0, 1.16, 0, av);
    add(new T.SphereGeometry(0.2, 20, 16), lam('#8d5a3a'), 0, 1.65, 0, av);
    add(new T.SphereGeometry(0.215, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), lam('#191310'), 0, 1.68, -0.015, av).rotation.x = -0.35;
    const limb = (x, y, len, r, color) => {
      const pivot = new T.Group();
      pivot.position.set(x, y, 0); av.add(pivot);
      add(new T.CylinderGeometry(r, r * 0.8, len, 10), lam(color), 0, -len / 2, 0, pivot);
      return pivot;
    };
    const limbs = [limb(-0.12, 0.72, 0.72, 0.085, '#1D3557'), limb(0.12, 0.72, 0.72, 0.085, '#1D3557'),
      limb(-0.28, 1.36, 0.6, 0.06, '#8d5a3a'), limb(0.28, 1.36, 0.6, 0.06, '#8d5a3a')];
    av.position.set(0, 0, P / 2 - 3.2);
    av.rotation.y = Math.PI;

    /* ---------- Visite et fiche ---------- */
    let yaw = 0, focus = null, last = 0, goal = null, sheetH = 0, shift = 0, phase = 0, W = 1, Hpx = 1;
    const clamp = (v, m) => Math.max(-m, Math.min(m, v));
    const mg = document.documentElement.lang === 'mg';
    function look(i) {
      focus = last = (i + N) % N;
      const { w, g, n } = arts[focus];
      $('s-title').textContent = (mg && w.title_mg) || w.title;
      $('desc').textContent = w.description || '';
      $('count').textContent = `${focus + 1} / ${N}`;
      $('link').href = `/oeuvres/${encodeURIComponent(w.slug)}`;
      goal = { x: g.position.x + n * 1.7, z: g.position.z };
      yaw = (n * Math.PI) / 2;
      root.classList.add('focus');
      av.visible = false;
      sheetH = sheet.offsetHeight;
    }
    function close() { focus = null; root.classList.remove('focus'); av.visible = true; }
    $('tour').onclick = () => look(last);
    $('prev').onclick = () => look(focus - 1);
    $('next').onclick = () => look(focus + 1);
    $('close').onclick = close;
    if (!N) { $('tour').hidden = true; say(root.dataset.empty); }

    /* ---------- Toucher : un tap marche ou admire, un glissé regarde ---------- */
    const ray = new T.Raycaster(), ndc = new T.Vector2();
    function pick(e) {
      ndc.set((e.clientX / W) * 2 - 1, -(e.clientY / Hpx) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      const hit = ray.intersectObjects([...arts.map((a) => a.art), floor])[0];
      if (hit && hit.object !== floor) return look(hit.object.userData.i);
      if (focus !== null) return close();
      if (hit) goal = { x: clamp(hit.point.x, L / 2 - 0.6), z: clamp(hit.point.z, P / 2 - 0.6) };
    }
    let down = null;
    cv.addEventListener('pointerdown', (e) => {
      if (down) return;
      cv.setPointerCapture(e.pointerId);
      down = { id: e.pointerId, x: e.clientX, y: e.clientY, last: e.clientX, t: performance.now() };
    });
    cv.addEventListener('pointermove', (e) => {
      if (e.pointerId !== down?.id) return;
      if (focus === null) yaw -= (e.clientX - down.last) * 0.006;
      down.last = e.clientX;
    });
    cv.addEventListener('pointerup', (e) => {
      if (e.pointerId !== down?.id) return;
      const dx = e.clientX - down.x;
      const tap = Math.hypot(dx, e.clientY - down.y) < 10 && performance.now() - down.t < 500;
      down = null;
      if (tap) return pick(e);
      if (focus !== null && Math.abs(dx) > 50) look(focus + (dx < 0 ? 1 : -1)); // balayer = œuvre suivante
    });
    cv.addEventListener('pointercancel', () => { down = null; });

    let jx = 0, jy = 0;
    const joy = $('joy'), stick = $('stick');
    const drag = (e) => {
      const r = joy.getBoundingClientRect();
      const x = (e.clientX - r.left - r.width / 2) / 40, y = (e.clientY - r.top - r.height / 2) / 40;
      const m = Math.max(1, Math.hypot(x, y));
      jx = x / m; jy = y / m;
      stick.style.transform = `translate(${jx * 30}px,${jy * 30}px)`;
    };
    joy.onpointerdown = (e) => { joy.setPointerCapture(e.pointerId); drag(e); };
    joy.onpointermove = (e) => { if (joy.hasPointerCapture(e.pointerId)) drag(e); };
    joy.onlostpointercapture = () => { jx = jy = 0; stick.style.transform = ''; };

    const keys = new Set();
    addEventListener('keydown', (e) => { if (e.code === 'Escape') close(); keys.add(e.code); });
    addEventListener('keyup', (e) => keys.delete(e.code));
    addEventListener('blur', () => keys.clear());
    const key = (a, b) => (keys.has(a) || keys.has(b) ? 1 : 0);

    /* ---------- Rendu fluide ---------- */
    let dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    function resize() {
      W = cv.clientWidth; Hpx = cv.clientHeight;
      renderer.setPixelRatio(dpr);
      renderer.setSize(W, Hpx, false);
      camera.aspect = W / Hpx;
      camera.fov = W < Hpx ? 70 : 55;
      camera.updateProjectionMatrix();
      sheetH = sheet.offsetHeight;
    }
    addEventListener('resize', resize);
    resize();

    const clock = new T.Clock();
    const vel = { x: 0, z: 0 };
    const eye = new T.Vector3(0, 2.35, P / 2 - 0.25), aim = new T.Vector3(0, 1.45, P / 2 - 5);
    const wantEye = new T.Vector3(), wantAim = new T.Vector3();
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let frames = 0, spent = 0;

    renderer.setAnimationLoop(() => {
      const raw = Math.min(clock.getDelta(), 0.1), dt = Math.min(raw, 0.05);
      // Résolution adaptative : sous 45 images/s, on baisse un peu la netteté
      spent += raw;
      if (++frames === 60) {
        if (spent > 60 / 45 && dpr > 1) { dpr = Math.max(1, dpr - 0.25); resize(); }
        frames = spent = 0;
      }

      const p = av.position, s = Math.sin(yaw), c = Math.cos(yaw);
      const ix = jx + key('KeyD', 'ArrowRight') - key('KeyA', 'ArrowLeft');
      const iy = jy + key('KeyS', 'ArrowDown') - key('KeyW', 'ArrowUp');
      let wx = c * ix + s * iy, wz = c * iy - s * ix;
      if (Math.hypot(ix, iy) > 0.15) {
        goal = null;
        if (focus !== null) close();
      } else if (goal) {
        wx = goal.x - p.x; wz = goal.z - p.z;
        if (Math.hypot(wx, wz) < 0.1) goal = null;
      }
      const m = Math.max(1, Math.hypot(wx, wz));
      const ease = 1 - Math.exp(-dt * 10);
      vel.x += ((wx / m) * 3.2 - vel.x) * ease;
      vel.z += ((wz / m) * 3.2 - vel.z) * ease;
      p.x = clamp(p.x + vel.x * dt, L / 2 - 0.6);
      p.z = clamp(p.z + vel.z * dt, P / 2 - 0.6);

      const speed = Math.hypot(vel.x, vel.z);
      if (speed > 0.2) {
        const turn = Math.atan2(vel.x, vel.z) - av.rotation.y;
        av.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * ease;
        phase += speed * dt * 2.8;
      }
      const swing = Math.sin(phase) * Math.min(1, speed / 3) * 0.6;
      limbs.forEach((l, i) => { l.rotation.x = i === 0 || i === 3 ? swing : -swing; });

      if (focus !== null) {
        // Recul exact pour que le tableau tienne entre le titre et la fiche
        const a = arts[focus], focal = Hpx / 2 / Math.tan(T.MathUtils.degToRad(camera.fov / 2));
        const d = Math.min(L - 0.4, Math.max((a.width * focal) / (W * 0.88), (a.height * focal) / Math.max(80, Hpx - sheetH - 80)));
        wantEye.copy(a.g.position); wantEye.x += a.n * d;
        wantAim.copy(a.g.position);
      } else {
        wantEye.set(clamp(p.x + s * 3, L / 2 - 0.25), 2.35, clamp(p.z + c * 3, P / 2 - 0.25));
        wantAim.set(p.x - s * 1.5, 1.45, p.z - c * 1.5);
      }
      const k = calm ? 1 : 1 - Math.exp(-dt * 6); // caméra amortie, identique à 30 ou 120 Hz
      eye.lerp(wantEye, k);
      aim.lerp(wantAim, k);
      shift += ((focus !== null ? (sheetH - 60) / 2 : 0) - shift) * k;
      camera.position.copy(eye);
      camera.lookAt(aim);
      camera.setViewOffset(W, Hpx, 0, shift, W, Hpx);
      renderer.render(scene, camera);
    });
  }
})();
