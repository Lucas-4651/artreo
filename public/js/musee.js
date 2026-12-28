/* Art'reo — musée virtuel 3D, pensé pour le mobile (Three.js local, compatible CSP). */
(() => {
  'use strict';
  const T = window.THREE;
  const $ = (id) => document.getElementById(id);
  const root = $('main'), cv = $('musee'), sheet = $('sheet'), hint = $('hint');
  const loader = $('loader'), loadFill = $('load-fill'), loadText = $('load-text');
  const say = (msg) => { hint.textContent = msg; hint.style.animation = 'none'; };
  const hideLoader = (instant) => {
    if (!loader) return;
    if (instant) { loader.hidden = true; return; }
    loader.classList.add('is-done');
    setTimeout(() => { loader.hidden = true; }, 400);
  };

  let renderer;
  try { renderer = new T.WebGLRenderer({ canvas: cv, antialias: true }); }
  catch { hideLoader(true); return say(root.dataset.nogl); }

  const full = $('full');
  if (!document.fullscreenEnabled) full.hidden = true;
  else full.onclick = () => (document.fullscreenElement ? document.exitFullscreen() : root.requestFullscreen().catch(() => {}));

  fetch(cv.dataset.api, { headers: { Accept: 'application/json' } })
    .then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then((json) => start((json.works || []).slice(0, 32)))
    .catch((e) => { console.error('[musee]', e); hideLoader(true); say(root.dataset.error); });

  function start(list) {
    /* ---------- Outils : tout est « peint » d'avance, aucune ombre à calculer ---------- */
    const mg = document.documentElement.lang === 'mg';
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

    // Plinthes basses et moulures de plafond
    const trim = basic({ color: '#4a2e1c' });
    const crown = basic({ color: '#d8c9b2' });
    const trimH = 0.22, trimD = 0.06;
    add(new T.BoxGeometry(trimD, trimH, P), trim, -L / 2 + trimD / 2, trimH / 2, 0);
    add(new T.BoxGeometry(trimD, trimH, P), trim, L / 2 - trimD / 2, trimH / 2, 0);
    add(new T.BoxGeometry(L, trimH, trimD), trim, 0, trimH / 2, P / 2 - trimD / 2);
    add(new T.BoxGeometry(L, trimH, trimD), trim, 0, trimH / 2, -P / 2 + trimD / 2);
    add(new T.BoxGeometry(trimD, 0.12, P), crown, -L / 2 + trimD / 2, H - 0.06, 0);
    add(new T.BoxGeometry(trimD, 0.12, P), crown, L / 2 - trimD / 2, H - 0.06, 0);
    add(new T.BoxGeometry(L - trimD * 2, 0.12, trimD), crown, 0, H - 0.06, P / 2 - trimD / 2);
    add(new T.BoxGeometry(L - trimD * 2, 0.12, trimD), crown, 0, H - 0.06, -P / 2 + trimD / 2);

    // Plafonniers et halos chauds
    const lampBase = basic({ color: '#2b2119' });
    const bulb = basic({ color: '#fff1c9' });
    const glowBeam = halo('rgba(255,238,190,.42)', 'rgba(255,238,190,0)');
    for (let z = P / 2 - 2.4; z > -P / 2 + 2; z -= 4) {
      for (const x of [-1.7, 1.7]) {
        add(new T.CylinderGeometry(0.17, 0.17, 0.06, 16), lampBase, x, H - 0.03, z);
        add(new T.CircleGeometry(0.115, 16), bulb, x, H - 0.062, z).rotation.x = Math.PI / 2;
        add(plane(1.8, 1.8), basic({ map: glowBeam, transparent: true, depthWrite: false }), x, H - 0.08, z).rotation.x = Math.PI / 2;
      }
    }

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
    const labelDraws = [];
    const artistName = root.dataset.name || '';
    const drawFitted = (g, text, x, y, maxW, weight, family, start, min) => {
      let size = start;
      do {
        g.font = `${weight} ${size}px ${family}`;
        if (g.measureText(text).width <= maxW) break;
        size -= 2;
      } while (size > min);
      g.fillText(text, x, y);
    };
    const makeLabel = (title, sub) => {
      const c = document.createElement('canvas');
      c.width = 512; c.height = 160;
      const g = c.getContext('2d');
      const draw = () => {
        g.fillStyle = '#F2E9DA'; g.fillRect(0, 0, 512, 160);
        g.strokeStyle = '#3a2416'; g.lineWidth = 4; g.strokeRect(2, 2, 508, 156);
        g.fillStyle = '#A94227'; g.fillRect(18, 24, 6, 112);
        g.textAlign = 'left'; g.textBaseline = 'middle';
        g.fillStyle = '#191310';
        drawFitted(g, title, 42, 58, 440, 600, 'Fraunces, Georgia, serif', 42, 22);
        g.fillStyle = '#6b5748';
        drawFitted(g, sub.toUpperCase(), 42, 112, 440, 600, "'Instrument Sans', sans-serif", 21, 13);
      };
      draw();
      const t = new T.CanvasTexture(c);
      t.colorSpace = T.SRGBColorSpace;
      labelDraws.push(() => { draw(); t.needsUpdate = true; });
      return t;
    };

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
      const lamp = add(new T.BoxGeometry(1, 0.07, 0.16), basic({ color: '#a97a3a' }), 0, 0, 0.12, g);
      const lampGlow = add(new T.BoxGeometry(1, 0.025, 0.07), basic({ color: '#fff3d1' }), 0, 0, 0.18, g);
      const title = (mg && w.title_mg) || w.title || '';
      const label = add(plane(1.15, 0.36), basic({ map: makeLabel(title, artistName) }), 0, 0, 0.02, g);
      art.userData.i = i;
      const item = { w, g, n, art };
      item.size = (r) => {
        const aw = r >= 1 ? 2 : 2 * r, ah = r >= 1 ? 2 / r : 2;
        item.width = aw + 0.24; item.height = ah + 0.24;
        art.scale.set(aw, ah, 1); mat.scale.set(aw + 0.14, ah + 0.14, 1);
        frame.scale.set(aw + 0.24, ah + 0.24, 1); light.scale.set(aw + 1.6, ah + 2, 1);
        label.position.y = -item.height / 2 - 0.28;
        lamp.scale.x = lampGlow.scale.x = Math.max(0.55, aw + 0.5);
        const lampY = item.height / 2 + 0.22;
        lamp.position.y = lampY;
        lampGlow.position.y = lampY - 0.048;
      };
      item.size(0.8);
      return item;
    });

    document.fonts.load('600 42px Fraunces').finally(() => labelDraws.forEach((redraw) => redraw()));

    // Images réduites à 768 px, 3 à la fois : pas de saccade, mémoire épargnée
    let queued = 0, loaded = 0;
    const totalArts = arts.length;
    const updateProgress = () => {
      const pct = totalArts ? Math.round((loaded / totalArts) * 100) : 100;
      if (loadFill) loadFill.style.width = pct + '%';
      if (loadText) loadText.textContent = `${(loader && loader.dataset.label) || ''} ${loaded} / ${totalArts}`.trim();
    };
    const oneLoaded = () => {
      loaded++;
      updateProgress();
      if (loaded >= totalArts) hideLoader();
    };
    const loadNext = () => {
      const a = arts[queued++];
      if (!a) return;
      if (!a.w.cover) { oneLoaded(); return loadNext(); }
      const img = new Image();
      img.onload = () => {
        const r = (img.naturalWidth || 4) / (img.naturalHeight || 5);
        const cw = Math.round(r >= 1 ? 768 : 768 * r), ch = Math.round(r >= 1 ? 768 / r : 768);
        a.art.material.map = tex(cw, ch, (g) => g.drawImage(img, 0, 0, cw, ch));
        a.art.material.color.set('#fff');
        a.art.material.needsUpdate = true;
        a.size(r);
        oneLoaded();
        loadNext();
      };
      img.onerror = () => { oneLoaded(); loadNext(); };
      img.src = a.w.cover;
    };
    if (totalArts === 0) { updateProgress(); hideLoader(); }
    else { updateProgress(); for (let i = 0; i < 3; i++) loadNext(); }

    /* ---------- Avatar style jeu vidéo ---------- */
    const skin = '#8d5a3a', hairC = '#1a1310', jacket = '#A94227', shirt = '#F2E9DA';
    const pants = '#1D3557', shoe = '#191310', sash = '#CF9236';

    const av = new T.Group();
    av.position.set(0, 0, P / 2 - 3.2);
    av.rotation.y = Math.PI;
    scene.add(av);

    // Ombre douce sous les pieds
    add(new T.CircleGeometry(0.55, 28), basic({ map: halo('rgba(0,0,0,.55)', 'rgba(0,0,0,0)'), transparent: true, depthWrite: false }), 0, 0.012, 0, av).rotation.x = -Math.PI / 2;

    const body = new T.Group();
    av.add(body);

    // Jambes articulées : hanche -> genou -> pied
    const makeLeg = (side) => {
      const hip = new T.Group();
      hip.position.set(side * 0.115, 0.9, 0);
      body.add(hip);
      add(new T.CapsuleGeometry(0.085, 0.28, 4, 10), lam(pants), 0, -0.2, 0, hip);
      const knee = new T.Group();
      knee.position.y = -0.43;
      hip.add(knee);
      add(new T.CapsuleGeometry(0.07, 0.26, 4, 10), lam(pants), 0, -0.19, 0, knee);
      add(new T.BoxGeometry(0.15, 0.11, 0.28), lam(shoe), 0, -0.4, 0.055, knee);
      return { hip, knee };
    };
    const legs = [makeLeg(-1), makeLeg(1)];

    // Torse, chemise et écharpe lamba
    const torso = new T.Group();
    torso.position.y = 1.18;
    body.add(torso);
    add(new T.CapsuleGeometry(0.185, 0.32, 6, 14), lam(jacket), 0, 0, 0, torso).scale.set(1.22, 1, 0.78);
    add(new T.BoxGeometry(0.17, 0.34, 0.045), lam(shirt), 0, 0.04, 0.135, torso);
    const band = add(new T.CylinderGeometry(0.205, 0.205, 0.085, 18), lam(sash), 0, -0.24, 0, torso);
    band.scale.set(1.18, 1, 0.8);

    // Cou, tête et visage
    add(new T.CylinderGeometry(0.055, 0.065, 0.1, 10), lam(skin), 0, 1.54, 0, body);
    const head = new T.Group();
    head.position.y = 1.68;
    body.add(head);
    add(new T.SphereGeometry(0.165, 22, 18), lam(skin), 0, 0, 0, head).scale.set(0.94, 1.06, 0.95);
    const hairCap = add(new T.SphereGeometry(0.174, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.45), lam(hairC), 0, 0.012, -0.008, head);
    hairCap.rotation.x = -0.14;
    for (const side of [-1, 1]) {
      add(new T.SphereGeometry(0.018, 10, 8), lam(hairC), side * 0.058, 0.012, 0.143, head).scale.z = 0.6;
      add(new T.SphereGeometry(0.032, 10, 8), lam(skin), side * 0.155, 0, 0.005, head).scale.set(0.55, 1, 0.8);
    }
    add(new T.SphereGeometry(0.023, 10, 8), lam('#7a4c31'), 0, -0.025, 0.158, head).scale.set(0.8, 1.1, 1.1);

    // Bras articulés : épaule -> coude -> main
    const makeArm = (side) => {
      const sh = new T.Group();
      sh.position.set(side * 0.255, 1.39, 0);
      body.add(sh);
      const rest = side * 0.08;
      sh.rotation.z = rest;
      add(new T.CapsuleGeometry(0.062, 0.2, 4, 10), lam(jacket), 0, -0.16, 0, sh);
      const elbow = new T.Group();
      elbow.position.y = -0.33;
      sh.add(elbow);
      add(new T.CapsuleGeometry(0.052, 0.19, 4, 10), lam(jacket), 0, -0.14, 0, elbow);
      add(new T.SphereGeometry(0.06, 12, 10), lam(skin), 0, -0.31, 0, elbow);
      elbow.rotation.x = -0.22;
      return { sh, elbow, rest };
    };
    const arms = [makeArm(-1), makeArm(1)];

    /* ---------- Visite et fiche ---------- */
    let yaw = 0, focus = null, goal = null, sheetH = 0, shift = 0, W = 1, Hpx = 1;
    let stride = 0, strideBlend = 0, time = 0, touring = false;
    const clamp = (v, m) => Math.max(-m, Math.min(m, v));
    const tourTag = $('tour-tag');
    function look(i) {
      focus = (i + N) % N;
      const { w, g, n } = arts[focus];
      $('s-title').textContent = (mg && w.title_mg) || w.title;
      $('desc').textContent = w.description || '';
      $('count').textContent = `${focus + 1} / ${N}`;
      $('link').href = `/oeuvres/${encodeURIComponent(w.slug)}`;
      goal = { x: g.position.x + n * 1.7, z: g.position.z };
      yaw = (n * Math.PI) / 2;
      root.classList.add('focus');
      av.visible = false;
      tourTag.hidden = !touring;
      sheetH = sheet.offsetHeight;
    }
    function close() {
      focus = null; touring = false; tourTag.hidden = true;
      root.classList.remove('focus'); av.visible = true;
    }
    $('tour').onclick = () => { touring = true; look(0); };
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
    const eye = new T.Vector3(0, 2.15, P / 2 - 0.25), aim = new T.Vector3(0, 1.25, P / 2 - 5);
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
      const ix = key('KeyD', 'ArrowRight') - key('KeyA', 'ArrowLeft');
      const iy = key('KeyS', 'ArrowDown') - key('KeyW', 'ArrowUp');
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

      // Orientation et animation humaine du personnage
      time += dt;
      const speed = Math.hypot(vel.x, vel.z);
      if (speed > 0.2) {
        const turn = Math.atan2(vel.x, vel.z) - av.rotation.y;
        av.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-dt * 12));
      }
      const targetBlend = focus === null ? Math.min(1, speed / 1.4) : 0;
      strideBlend += (targetBlend - strideBlend) * (1 - Math.exp(-dt * 9));
      if (strideBlend > 0.02) stride += dt * (1.4 + speed * 2.3);
      const swing = Math.sin(stride) * strideBlend;
      body.position.y = Math.abs(Math.sin(stride)) * 0.045 * strideBlend + Math.sin(time * 1.8) * 0.006;
      body.rotation.x = 0.055 * strideBlend;
      legs[0].hip.rotation.x = swing * 0.62;
      legs[1].hip.rotation.x = -swing * 0.62;
      legs[0].knee.rotation.x = Math.max(0, -Math.sin(stride)) * 0.8 * strideBlend + 0.06 * strideBlend;
      legs[1].knee.rotation.x = Math.max(0, Math.sin(stride)) * 0.8 * strideBlend + 0.06 * strideBlend;
      arms[0].sh.rotation.x = -swing * 0.55;
      arms[1].sh.rotation.x = swing * 0.55;
      arms[0].sh.rotation.z = arms[0].rest - Math.abs(swing) * 0.04;
      arms[1].sh.rotation.z = arms[1].rest + Math.abs(swing) * 0.04;
      arms[0].elbow.rotation.x = -0.22 - Math.max(0, -swing) * 0.4;
      arms[1].elbow.rotation.x = -0.22 - Math.max(0, swing) * 0.4;

      if (focus !== null) {
        // Recul exact pour que le tableau tienne entre le titre et la fiche
        const a = arts[focus], focal = Hpx / 2 / Math.tan(T.MathUtils.degToRad(camera.fov / 2));
        const d = Math.min(L - 0.4, Math.max((a.width * focal) / (W * 0.88), (a.height * focal) / Math.max(80, Hpx - sheetH - 80)));
        wantEye.copy(a.g.position); wantEye.x += a.n * d;
        wantAim.copy(a.g.position);
      } else {
        wantEye.set(clamp(p.x + s * 3.4, L / 2 - 0.25), 2.15, clamp(p.z + c * 3.4, P / 2 - 0.25));
        wantAim.set(p.x - s * 1.4, 1.25, p.z - c * 1.4);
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
