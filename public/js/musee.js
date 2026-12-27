/**
 * Art'reo — Moteur du musée virtuel 3D (Three.js).
 * CSP respecté : Three.js hébergé en local (public/js/vendor/three.min.js).
 *
 * Contrôles :
 *  - ZQSD / flèches : se déplacer
 *  - Souris : regarder autour de soi (clic verrouille le pointeur)
 *  - Clic sur un tableau : ouvrir la fiche
 *  - Échap : fermer la fiche / déverrouiller la souris
 *  - Bouton « Plein écran »
 */

(() => {
  'use strict';

  /* --------------------------------- Diagnostic --------------------------------- */
  const log = (...args) => console.log('[musee]', ...args);
  const err = (...args) => console.error('[musee]', ...args);

  const THREE = window.THREE;
  if (!THREE) {
    showFatalError('Three.js non chargé (window.THREE indisponible)');
    return;
  }
  log('Three.js r' + THREE.REVISION);

  /* --------------------------------- Éléments DOM -------------------------------- */
  const canvasEl = document.getElementById('musee');
  const wrapEl = document.getElementById('musee-wrap');
  const loadingEl = document.getElementById('musee-loading');
  const panelEl = document.getElementById('musee-panel');
  const panelTitle = document.getElementById('musee-panel-title');
  const panelDesc = document.getElementById('musee-panel-desc');
  const panelThumb = document.getElementById('musee-panel-thumb');
  const panelLink = document.getElementById('musee-panel-link');
  const btnWalk = document.getElementById('btn-musee-walk');
  const btnExit = document.getElementById('btn-musee-exit');
  const btnFull = document.getElementById('btn-musee-fullscreen');
  const counterEl = document.getElementById('musee-counter');
  const bodyEl = document.body;

  if (!canvasEl) {
    err('Canvas #musee introuvable dans le DOM');
    return;
  }

  const API_URL = canvasEl.dataset.api || `/api/artistes/0/musee`;
  const ARTIST_ID = parseInt(canvasEl.dataset.artistId || '0', 10);
  const LANG = document.documentElement.lang || 'fr';
  log('API :', API_URL, '| artiste :', ARTIST_ID, '| langue :', LANG);

  /* --------------------------------- Configuration ------------------------------ */
  const CFG = {
    roomHalf: 10,        // demi-largeur de la salle
    wallTh: 0.15,        // épaisseur des murs
    wallH: 4.2,
    moveSpeed: 0.05,
    rotateSpeed: 0.0018,
    camHeight: 1.65,
    camDist: 4.5,
    camPitchMin: -0.55,
    camPitchMax: 1.05,
    avatarRadius: 0.45,
    wallMargin: 0.75,
    maxWorks: 32,
  };

  /* --------------------------------- État --------------------------------------- */
  let scene, camera, renderer, avatar;
  let avatarBody, avatarHead;
  let yaw = 0, pitch = 0;
  let isWalking = true;
  let pointerLocked = false;
  let pointerActive = false;   // un doigt est posé (mobile)
  let touchAnchor = { x: 0, y: 0 };
  let touchYaw = 0, touchPitch = 0;
  let lastTime = 0;
  let animId = null;

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const panels = [];           // { mesh, workId, title, desc, url, cover }
  const keys = {};
  let textureTotal = 0;
  let textureDone = 0;

  /* --------------------------------- Utilitaires -------------------------------- */
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function id() { return 'musee-' + Math.random().toString(36).slice(2, 9); }

  function t(key, def) {
    // Très petit dictionnaire inline pour l'UI du musée (évite une dépendance i18n JS)
    const d = {
      fr: {
        'musee.walk': 'Marcher',
        'musee.stop': 'Arrêt',
        'musee.exit': 'Quitter le musée',
        'musee.fullscreen': 'Plein écran',
        'musee.loading': 'Chargement du musée…',
        'musee.noWork': 'Aucune œuvre exposée',
        'musee.noWorkDesc': "Cet artiste n'a pas encore publié d'œuvre.",
        'musee.viewWork': 'Voir l\'œuvre',
        'musee.close': 'Fermer',
        'musee.controls': 'ZQSD · souris pour regarder · clic pour verrouiller',
      },
      mg: {
        'musee.walk': 'Mila hiala',
        'musee.stop': 'Ampitahoria',
        'musee.exit': 'Mivanty ao an-trano',
        'musee.fullscreen': 'Tokony hafa',
        'musee.loading': 'Mangataka ny trano…',
        'musee.noWork': 'Tsy misy na inona na inona',
        'musee.noWorkDesc': "Tsy nandinika na inona na inona ny artisty iray.",
        'musee.viewWork': "Mampiasa ny zavakanto",
        'musee.close': 'Mivoaka',
        'musee.controls': 'ZQSD · tafakareo dia manoratana · vakiasa dia mihiraka',
      },
    };
    return (d[LANG] && d[LANG][key]) || def || key;
  }

  /* --------------------------------- Écran d'erreur propre ---------------------- */
  function showFatalError(msg) {
    if (loadingEl) {
      loadingEl.innerHTML = `
        <div class="flex flex-col items-center gap-3 p-6 text-center">
          <div class="w-16 h-16 rounded-full bg-terracotta/10 flex items-center justify-center">
            <svg class="w-8 h-8 text-terracotta" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M12 9v2m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/><path d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z"/></svg>
          </div>
          <p class="text-sm font-medium text-ink">${escapeHtml(msg)}</p>
          <p class="text-xs text-ink-soft/60">Vérifiez que WebGL est activé dans votre navigateur.</p>
        </div>
      `;
    }
  }

  function escapeHtml(s) {
    return String(s || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  /* --------------------------------- Construction de la scène ------------------- */
  async function init() {
    if (loadingEl) loadingEl.style.display = 'flex';
    try {
      const res = await fetch(API_URL, { headers: { Accept: 'application/json' }, credentials: 'same-origin' });
      if (!res.ok) throw new Error('réponse API ' + res.status);
      const json = await res.json();
      let works = (json.works || []).slice(0, CFG.maxWorks);
      log('Œuvres reçues :', works.length);
      if (counterEl) counterEl.textContent = works.length;
      buildScene(works);
    } catch (e) {
      err('Erreur init :', e);
      if (loadingEl) loadingEl.innerHTML = `<p class="text-sm text-ink-soft">${t('musee.noWork')}</p>`;
      buildScene([]);
    }
  }

  function buildScene(works) {
    // Nettoyage éventuel d'une scène précédente
    if (scene) {
      cancelAnimationFrame(animId);
      while (scene.children.length) scene.remove(scene.children[0]);
    }

    scene = new THREE.Scene();
    scene.background = new THREE.Color('#F2E9DA'); // papier Art'reo
    scene.fog = new THREE.Fog('#E7DAC4', 2, 45);

    camera = new THREE.PerspectiveCamera(60, canvasEl.clientWidth / canvasEl.clientHeight || 1, 0.1, 100);

    // Lumière douce
    const ambient = new THREE.AmbientLight(0xffffff, 0.6);
    scene.add(ambient);
    const sun = new THREE.DirectionalLight(0xffffff, 0.8);
    sun.position.set(6, 10, 5);
    sun.castShadow = true;
    scene.add(sun);
    const fill = new THREE.DirectionalLight(0xffe8d6, 0.4);
    fill.position.set(-6, 4, -5);
    scene.add(fill);

    // Sol ocre
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(CFG.roomHalf * 2, CFG.roomHalf * 2),
      new THREE.MeshStandardMaterial({ color: '#CF9236', roughness: 0.9 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    // Plafond
    const ceil = floor.clone();
    ceil.position.y = CFG.wallH;
    ceil.rotation.x = Math.PI / 2;
    ceil.material = new THREE.MeshStandardMaterial({ color: '#FBF6EC', roughness: 0.7 });
    scene.add(ceil);

    // Murs
    const wallMat = new THREE.MeshStandardMaterial({ color: '#D8C9B2', roughness: 0.85 });
    const wallDefs = [
      { x: 0, z: -CFG.roomHalf, rotY: 0 },
      { x: 0, z: CFG.roomHalf, rotY: Math.PI },
      { x: -CFG.roomHalf, z: 0, rotY: Math.PI / 2 },
      { x: CFG.roomHalf, z: 0, rotY: -Math.PI / 2 },
    ];

    const texLoader = new THREE.TextureLoader();
    textureTotal = 0;
    textureDone = 0;
    let wi = 0;

    wallDefs.forEach((wd) => {
      const wall = new THREE.Mesh(
        new THREE.PlaneGeometry(CFG.roomHalf * 2, CFG.wallH),
        wallMat
      );
      wall.position.set(wd.x, CFG.wallH / 2, wd.z);
      wall.rotation.y = wd.rotY;
      wall.receiveShadow = true;
      scene.add(wall);

      const slots = 4;
      const slotW = (CFG.roomHalf * 2) / slots;
      const isSide = wd.x !== 0;

      for (let s = 0; s < slots; s++) {
        const work = works[wi];
        if (!work) break;
        wi++;

        const panel = new THREE.Mesh(
          new THREE.BoxGeometry(2.2, 1.6, 0.1),
          new THREE.MeshStandardMaterial({ color: '#FBF6EC', roughness: 0.4 })
        );

        const localX = -CFG.roomHalf + s * slotW + slotW / 2;

        if (isSide) {
          panel.position.set(
            wd.x + (wd.x > 0 ? CFG.wallTh / 2 : -CFG.wallTh / 2),
            CFG.wallH / 2 - 0.8,
            localX
          );
        } else {
          panel.position.set(
            localX,
            CFG.wallH / 2 - 0.8,
            wd.z + (wd.z > 0 ? CFG.wallTh / 2 : -CFG.wallTh / 2)
          );
        }
        panel.rotation.y = wd.rotY;
        panel.receiveShadow = true;
        panel.castShadow = true;

        // Texture de couverture
        if (work.cover) {
          textureTotal++;
          texLoader.load(
            work.cover,
            (tex) => {
              tex.colorSpace = THREE.SRGBColorSpace;
              panel.material.map = tex;
              panel.material.needsUpdate = true;
              textureDone++;
              updateLoading();
            },
            (xhr) => {
              if (xhr.lengthComputable) {
                // progression silencieuse
              }
            },
            () => {
              textureDone++;
              updateLoading();
            }
          );
        }

        panel.userData = {
          id: work.id,
          title: work.title || t('musee.noWork'),
          desc: work.description || work.description_mg || '',
          url: work.slug ? `/oeuvres/${work.slug}` : `/oeuvres/${work.id}`,
          cover: work.cover || '',
        };

        scene.add(panel);
        panels.push(panel);
      }
    });

    // Tableau témoin si vide
    if (works.length === 0) {
      const dummy = new THREE.Mesh(
        new THREE.BoxGeometry(2, 1.5, 0.1),
        new THREE.MeshStandardMaterial({ color: '#A94227' })
      );
      dummy.position.set(0, CFG.wallH / 2 - 0.75, -CFG.roomHalf + 0.1);
      dummy.userData = {
        id: 0,
        title: t('musee.noWork'),
        desc: t('musee.noWorkDesc'),
        url: '#',
        cover: '',
      };
      scene.add(dummy);
      panels.push(dummy);
    }

    /* --------------------------------- Avatar ----------------------------------- */
    const avatarGroup = new THREE.Group();
    avatarGroup.name = 'avatar';

    avatarBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.5, 1.2, 0.5),
      new THREE.MeshStandardMaterial({ color: '#A94227', roughness: 0.7 })
    );
    avatarBody.position.y = 0.6;
    avatarBody.castShadow = true;
    avatarGroup.add(avatarBody);

    avatarHead = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 16, 16),
      new THREE.MeshStandardMaterial({ color: '#F2E9DA', roughness: 0.6 })
    );
    avatarHead.position.y = 1.35;
    avatarHead.castShadow = true;
    avatarGroup.add(avatarHead);

    scene.add(avatarGroup);
    avatar = avatarGroup;
    avatar.position.set(0, 0.6, CFG.roomHalf - 2);

    /* --------------------------------- Caméra ----------------------------------- */
    updateCamera();

    /* --------------------------------- Rendu ------------------------------------ */
    renderer = new THREE.WebGLRenderer({ canvas: canvasEl, antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(canvasEl.clientWidth, canvasEl.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    log('Renderer créé');

    /* --------------------------------- Événements ------------------------------- */
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('click', onClick);
    window.addEventListener('resize', onResize);
    window.addEventListener('keydown', onEscKey);

    // Tactile (mobile)
    canvasEl.addEventListener('touchstart', onTouchStart, { passive: false });
    canvasEl.addEventListener('touchmove', onTouchMove, { passive: false });
    canvasEl.addEventListener('touchend', onTouchEnd);
    canvasEl.addEventListener('touchcancel', onTouchEnd);

    btnExit?.addEventListener('click', onExitClick);
    btnWalk?.addEventListener('click', onWalkClick);
    btnFull?.addEventListener('click', onFullscreenClick);
    panelLink?.addEventListener('click', () => closePanel());

    document.getElementById('musee-panel-close')?.addEventListener('click', closePanel);
    document.getElementById('musee-panel-back')?.addEventListener('click', closePanel);

    if (loadingEl) loadingEl.style.display = 'none';
    if (works.length === 0 && !loadingEl.innerHTML.includes('Aucune')) {
      // nothing
    }
    lastTime = performance.now();
    animate();
  }

  function updateLoading() {
    if (!loadingEl) return;
    if (textureTotal === 0) { loadingEl.style.display = 'none'; return; }
    const pct = Math.round((textureDone / textureTotal) * 100);
    if (textureDone >= textureTotal) {
      loadingEl.style.display = 'none';
      return;
    }
    loadingEl.innerHTML = `
      <div class="w-16 h-16 border-4 border-terracotta border-t-transparent rounded-full animate-spin mx-auto"></div>
      <p class="mt-3 text-sm text-ink-soft">${t('musee.loading')} <span class="font-mono text-terracotta">${pct}%</span></p>
    `;
  }

  /* --------------------------------- Caméra ------------------------------------- */
  function updateCamera() {
    if (!avatar || !camera) return;
    const cx = Math.sin(yaw) * CFG.camDist;
    const cz = Math.cos(yaw) * CFG.camDist;
    camera.position.set(
      avatar.position.x + cx,
      avatar.position.y + CFG.camHeight + Math.sin(pitch) * 1.2,
      avatar.position.z + cz
    );
    camera.lookAt(
      avatar.position.x,
      avatar.position.y + 1.0 + Math.sin(pitch) * 0.6,
      avatar.position.z
    );
    // inclinaison légère de la caméra selon le pitch
    camera.rotation.z = -pitch * 0.3;
  }

  /* --------------------------------- Déplacements ------------------------------- */
  function clampAvatar() {
    if (!avatar) return;
    const limit = CFG.roomHalf - CFG.wallMargin - CFG.avatarRadius;
    avatar.position.x = clamp(avatar.position.x, -limit, limit);
    avatar.position.z = clamp(avatar.position.z, -limit, limit);
  }

  function moveAvatar(dt) {
    if (!avatar || !isWalking) return;
    const dir = new THREE.Vector3();
    camera.getWorldDirection(dir);
    dir.y = 0;
    dir.normalize();
    const up = new THREE.Vector3(0, 1, 0);
    const right = new THREE.Vector3().crossVectors(up, dir).normalize();

    const move = new THREE.Vector3();
    if (keys['KeyZ'] || keys['ArrowUp']) move.add(dir);
    if (keys['KeyS'] || keys['ArrowDown']) move.sub(dir);
    if (keys['KeyD'] || keys['ArrowRight']) move.add(right);
    if (keys['KeyA'] || keys['ArrowLeft']) move.sub(right);
    // tactile mobile
    if (touchYaw) {
      // forward/back from vertical touch
      move.add(dir.multiplyScalar(touchYaw * 0.8));
      move.add(right.multiplyScalar(touchPitch * 0.8));
    }

    if (move.length() > 0) {
      move.normalize().multiplyScalar(CFG.moveSpeed * (dt / 16));
      avatar.position.add(move);
      clampAvatar();
      updateCamera();
    }
  }

  /* --------------------------------- Interaction -------------------------------- */
  function openPanel(mesh) {
    const d = mesh.userData;
    if (!d) return;
    panelTitle.textContent = d.title || t('musee.noWork');
    panelDesc.textContent = d.desc || t('musee.noWorkDesc');
    if (panelThumb) {
      panelThumb.src = d.cover || '';
      panelThumb.style.display = d.cover ? 'block' : 'none';
    }
    panelLink.href = d.url || '#';
    panelLink.style.display = d.url && d.url !== '#' ? 'inline-flex' : 'none';
    panelEl.classList.remove('hidden');
    panelEl.setAttribute('aria-hidden', 'false');
    if (btnWalk) btnWalk.style.display = 'none';
    // verrouiller la souris pour éviter les clics intempestifs
    pointerLocked = false;
    document.exitPointerLock?.();
  }

  function closePanel() {
    panelEl.classList.add('hidden');
    panelEl.setAttribute('aria-hidden', 'true');
    if (btnWalk) btnWalk.style.display = 'inline-flex';
  }

  function onClick(e) {
    if (!camera || panelEl && !panelEl.classList.contains('hidden')) return;
    if (pointerLocked && !document.pointerLockElement) return;
    pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
    pointer.y = -(e.clientY / window.innerHeight) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(panels.filter(p => p.parent));
    if (hits.length > 0) {
      openPanel(hits[0].object);
    } else if (!pointerLocked) {
      // clic vide : verrouiller le pointeur pour regarder librement
      requestPointerLock();
    }
  }

  function requestPointerLock() {
    if (!canvasEl.requestPointerLock) return;
    canvasEl.requestPointerLock();
  }

  function onPointerLockChange() {
    pointerLocked = !!document.pointerLockElement;
    canvasEl.classList.toggle('pointer-locked', pointerLocked);
    if (!pointerLocked && panelEl && !panelEl.classList.contains('hidden')) closePanel();
  }

  document.addEventListener('pointerlockchange', onPointerLockChange);
  document.addEventListener('pointerlockerror', () => {
    pointerLocked = false;
    canvasEl.classList.remove('pointer-locked');
  });

  function onMouseDown(e) {
    if (e.button !== 0) return;
    if (!pointerLocked) requestPointerLock();
  }

  function onMouseMove(e) {
    if (!avatar || !camera) return;
    if (pointerLocked) {
      yaw -= e.movementX * CFG.rotateSpeed;
      pitch -= e.movementY * CFG.rotateSpeed;
      pitch = clamp(pitch, CFG.camPitchMin, CFG.camPitchMax);
      updateCamera();
    }
  }

  function onEscKey(e) {
    if (e.key === 'Escape') {
      closePanel();
      if (document.pointerLockElement) document.exitPointerLock();
    }
  }

  function onKeyDown(e) { keys[e.code] = true; }
  function onKeyUp(e) { keys[e.code] = false; }

  /* --------------------------------- Tactile mobile ----------------------------- */
  function onTouchStart(e) {
    if (e.touches.length !== 1) return;
    pointerActive = true;
    const t = e.touches[0];
    touchAnchor.x = t.clientX;
    touchAnchor.y = t.clientY;
    touchYaw = 0;
    touchPitch = 0;
  }

  function onTouchMove(e) {
    if (!pointerActive || e.touches.length !== 1) return;
    e.preventDefault();
    const t = e.touches[0];
    const dx = t.clientX - touchAnchor.x;
    const dy = t.clientY - touchAnchor.y;
    touchYaw = dy / 400;      // vertical = avancer/reculer
    touchPitch = dx / 400;    // horizontal = strafe
    // rotation de la vue par glissement horizontal quand on touche la moitié droite
    if (t.clientX > window.innerWidth / 2) {
      yaw -= dx * 0.002;
      pitch -= dy * 0.0015;
      pitch = clamp(pitch, CFG.camPitchMin, CFG.camPitchMax);
      updateCamera();
    }
  }

  function onTouchEnd() { pointerActive = false; touchYaw = 0; touchPitch = 0; }

  /* --------------------------------- Boutons UI --------------------------------- */
  function onWalkClick() {
    isWalking = !isWalking;
    const label = btnWalk?.querySelector('span');
    if (label) label.textContent = isWalking ? t('musee.walk') : t('musee.stop');
    btnWalk?.classList.toggle('bg-terracotta', !isWalking);
    btnWalk?.classList.toggle('text-white', !isWalking);
  }

  function onExitClick() {
    cleanup();
    window.location.href = `/artistes/${ARTIST_ID}`;
  }

  function onFullscreenClick() {
    const el = wrapEl || canvasEl;
    if (!document.fullscreenElement) {
      el.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.();
    }
  }
  document.addEventListener('fullscreenchange', () => {
    canvasEl.classList.toggle('fullscreen', !!document.fullscreenElement);
  });

  /* --------------------------------- Resize ------------------------------------- */
  function onResize() {
    if (!camera || !renderer) return;
    camera.aspect = canvasEl.clientWidth / canvasEl.clientHeight || 1;
    camera.updateProjectionMatrix();
    renderer.setSize(canvasEl.clientWidth, canvasEl.clientHeight);
  }

  /* --------------------------------- Boucle d'animation ------------------------- */
  function animate(now) {
    animId = requestAnimationFrame(animate);
    if (!scene || !camera || !renderer || !avatar) return;
    const dt = now - lastTime;
    lastTime = now;
    moveAvatar(dt);
    updateCamera();
    renderer.render(scene, camera);
  }

  /* --------------------------------- Nettoyage ---------------------------------- */
  function cleanup() {
    cancelAnimationFrame(animId);
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('mousedown', onMouseDown);
    window.removeEventListener('mousemove', onMouseMove);
    window.removeEventListener('click', onClick);
    window.removeEventListener('resize', onResize);
    window.removeEventListener('keydown', onEscKey);
    document.removeEventListener('pointerlockchange', onPointerLockChange);
    document.removeEventListener('pointerlockerror', onPointerLockChange);
    canvasEl.removeEventListener('touchstart', onTouchStart);
    canvasEl.removeEventListener('touchmove', onTouchMove);
    canvasEl.removeEventListener('touchend', onTouchEnd);
    canvasEl.removeEventListener('touchcancel', onTouchEnd);
    btnExit?.removeEventListener('click', onExitClick);
    btnWalk?.removeEventListener('click', onWalkClick);
    btnFull?.removeEventListener('click', onFullscreenClick);
    if (renderer) {
      renderer.dispose?.();
      renderer = null;
    }
    scene = null; camera = null; avatar = null;
    panels.length = 0;
  }

  /* --------------------------------- Lancement ---------------------------------- */
  function start() {
    init();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})();
