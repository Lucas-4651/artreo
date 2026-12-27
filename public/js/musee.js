/**
 * Art'reo — Moteur du musée virtuel 3D (Three.js).
 * CSP respecté : Three.js hébergé en local (public/js/vendor/three.min.js).
 */
(() => {
  'use strict';

  /* --------------------------------- Diagnostic --------------------------------- */
  const log = (...args) => console.log('[musee]', ...args);
  const err = (...args) => console.error('[musee]', ...args);

  const THREE = window.THREE;
  if (!THREE) {
    err('Three.js non chargé (window.THREE undefined)');
    const box = document.createElement('div');
    box.style.cssText =
      'position:fixed;inset:0;z-index:9999;background:#A94227;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;font-family:sans-serif;';
    box.innerHTML = '<h2>Erreur : Three.js non chargé</h2><p>Ouvrez la console (F12) pour voir le détail.</p>';
    document.body.appendChild(box);
    return;
  }
  log('Three.js version', THREE.REVISION);

  /* --------------------------------- Éléments DOM -------------------------------- */
  const canvasEl = document.getElementById('musee');
  const loadingEl = document.getElementById('musee-loading');
  const panelEl = document.getElementById('musee-panel');
  const panelTitle = document.getElementById('musee-panel-title');
  const panelDesc = document.getElementById('musee-panel-desc');
  const panelLink = document.getElementById('musee-panel-link');
  const btnWalk = document.getElementById('btn-musee-walk');
  const btnExit = document.getElementById('btn-musee-exit');

  if (!canvasEl) {
    err('Canvas #musee introuvable dans le DOM');
    return;
  }

  const API_URL = canvasEl.dataset.api || `/api/artistes/0/musee`;
  const ARTIST_ID = parseInt(canvasEl.dataset.artistId || '0', 10);
  log('API URL :', API_URL);
  log('Artist ID :', ARTIST_ID);

  /* --------------------------------- État --------------------------------------- */
  let scene, camera, renderer, avatar;
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const panels = []; // meshes tableaux cliquables
  const keys = {};
  let isWalking = true;
  let angle = 0;
  let moveSpeed = 0.07;

  /* --------------------------------- Initialisation ------------------------------ */
  async function init() {
    log('init() démarré');
    try {
      const res = await fetch(API_URL, { headers: { Accept: 'application/json' } });
      log('fetch status :', res.status);
      if (!res.ok) throw new Error('réponse API ' + res.status);
      const json = await res.json();
      const works = json.works || [];
      log('Œuvres reçues :', works.length);
      buildScene(works);
    } catch (e) {
      err('Erreur init :', e);
      if (loadingEl) {
        loadingEl.innerHTML = '<p class="text-sm text-ink-soft">Erreur de chargement du musée.</p>';
      }
      showErrorCube();
    }
  }

  /* --------------------------------- Cube de diagnostic (toujours visible) ------- */
  function showErrorCube() {
    // Même en cas d'erreur, on tente d'afficher quelque chose dans la scène
    if (!scene) {
      scene = new THREE.Scene();
      scene.background = new THREE.Color('#F2E9DA');
      camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 100);
      camera.position.set(0, 1.6, 4);
    }
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const mat = new THREE.MeshStandardMaterial({ color: '#A94227' });
    const cube = new THREE.Mesh(geo, mat);
    scene.add(cube);
    const light = new THREE.DirectionalLight(0xffffff, 1);
    light.position.set(3, 5, 3);
    scene.add(light);
    if (!renderer) {
      renderer = new THREE.WebGLRenderer({ canvas: canvasEl, antialias: true });
      renderer.setSize(window.innerWidth, window.innerHeight);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    }
    function renderErr() {
      requestAnimationFrame(renderErr);
      if (renderer && scene && camera) renderer.render(scene, camera);
    }
    renderErr();
  }

  function buildScene(works) {
    log('buildScene() avec', works.length, 'œuvres');
    scene = new THREE.Scene();
    scene.background = new THREE.Color('#F2E9DA'); // papier Art'reo
    scene.fog = new THREE.Fog('#E7DAC4', 2, 45);

    camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 100);

    // Lumières
    const ambient = new THREE.AmbientLight(0xffffff, 0.5);
    scene.add(ambient);
    const sun = new THREE.DirectionalLight(0xffffff, 0.9);
    sun.position.set(5, 12, 5);
    scene.add(sun);

    // Sol (ocre)
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(22, 22),
      new THREE.MeshStandardMaterial({ color: '#CF9236' })
    );
    floor.rotation.x = -Math.PI / 2;
    scene.add(floor);

    // Plafond
    const ceil = floor.clone();
    ceil.position.y = 5;
    ceil.rotation.x = Math.PI / 2;
    ceil.material = new THREE.MeshStandardMaterial({ color: '#FBF6EC' });
    scene.add(ceil);

    // 4 murs + tableaux
    const wallH = 5;
    const wallTh = 0.15;
    const room = 8;
    const wallMat = new THREE.MeshStandardMaterial({ color: '#D8C9B2' });

    const wallDefs = [
      { x: 0, z: -room, rotY: 0 },
      { x: 0, z: room, rotY: Math.PI },
      { x: -room, z: 0, rotY: Math.PI / 2 },
      { x: room, z: 0, rotY: -Math.PI / 2 },
    ];

    const texLoader = new THREE.TextureLoader();
    let wi = 0;

    wallDefs.forEach((wd) => {
      const wall = new THREE.Mesh(
        new THREE.PlaneGeometry(room * 2, wallH),
        wallMat
      );
      wall.position.set(wd.x, wallH / 2, wd.z);
      wall.rotation.y = wd.rotY;
      scene.add(wall);

      const slots = 4;
      const slotW = (room * 2) / slots;
      const isSide = wd.x !== 0;

      for (let s = 0; s < slots; s++) {
        const work = works[wi];
        if (!work) break;

        const panel = new THREE.Mesh(
          new THREE.BoxGeometry(2.4, 1.8, 0.12),
          new THREE.MeshStandardMaterial({ color: '#FBF6EC' })
        );

        const localX = -room + s * slotW + slotW / 2;

        if (isSide) {
          panel.position.set(
            wd.x + (wd.x > 0 ? wallTh / 2 : -wallTh / 2),
            wallH / 2 - 1,
            localX
          );
        } else {
          panel.position.set(
            localX,
            wallH / 2 - 1,
            wd.z + (wd.z > 0 ? wallTh / 2 : -wallTh / 2)
          );
        }
        panel.rotation.y = wd.rotY;

        // Texture de couverture
        if (work.cover) {
          texLoader.load(
            work.cover,
            (tex) => {
              panel.material.map = tex;
              panel.material.needsUpdate = true;
              log('texture chargée pour œuvre', work.id);
            },
            undefined,
            () => { /* ignore erreur texture */ }
          );
        }

        panel.userData = {
          workId: work.id,
          title: work.title || 'Œuvre',
          desc: work.description || '',
          url: `/oeuvres/${work.slug || work.id}`,
        };

        scene.add(panel);
        panels.push(panel);
        wi++;
      }
    });

    // Tableau témoin rouge si aucune œuvre (pour vérifier le rendu)
    if (works.length === 0) {
      const dummy = new THREE.Mesh(
        new THREE.BoxGeometry(2, 1.5, 0.1),
        new THREE.MeshStandardMaterial({ color: '#A94227' })
      );
      dummy.position.set(0, wallH / 2 - 0.75, -room + wallTh / 2);
      dummy.userData = { title: 'Aucune œuvre publiée', desc: 'Cet artiste n’a pas encore exposé d’œuvre.' };
      scene.add(dummy);
      panels.push(dummy);
      log('Tableau témoin ajouté (aucune œuvre)');
    }

    /* --------------------------------- Avatar ----------------------------------- */
    const avatarGroup = new THREE.Group();

    const body = new THREE.Mesh(
      new THREE.BoxGeometry(0.5, 1.2, 0.5),
      new THREE.MeshStandardMaterial({ color: '#A94227' })
    );
    body.position.y = 0.6;
    avatarGroup.add(body);

    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 16, 16),
      new THREE.MeshStandardMaterial({ color: '#F2E9DA' })
    );
    head.position.y = 1.35;
    avatarGroup.add(head);

    scene.add(avatarGroup);
    avatar = avatarGroup;
    avatar.position.set(0, 0.6, 3);
    log('Avatar ajouté');

    /* --------------------------------- Caméra ----------------------------------- */
    updateCamera();

    /* --------------------------------- Renderer -------------------------------- */
    renderer = new THREE.WebGLRenderer({ canvas: canvasEl, antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    log('Renderer créé, taille :', window.innerWidth, 'x', window.innerHeight);

    /* --------------------------------- Événements ------------------------------- */
    window.addEventListener('keydown', (e) => { keys[e.code] = true; });
    window.addEventListener('keyup', (e) => { keys[e.code] = false; });
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('click', onClick);
    window.addEventListener('resize', onResize);

    btnExit?.addEventListener('click', () => {
      window.location.href = `/artistes/${ARTIST_ID}`;
    });

    btnWalk?.addEventListener('click', () => {
      isWalking = !isWalking;
      const label = btnWalk.querySelector('span');
      if (label) label.textContent = isWalking ? 'Marcher' : 'Arrêt';
    });

    if (loadingEl) loadingEl.style.display = 'none';
    log('Scène construite, lancement du rendu');
    animate();
  }

  /* --------------------------------- Caméra ------------------------------------- */
  function updateCamera() {
    if (!avatar || !camera) return;
    const offsetX = Math.sin(angle) * 4.2;
    const offsetZ = Math.cos(angle) * 4.2;
    camera.position.set(
      avatar.position.x + offsetX,
      avatar.position.y + 1.7,
      avatar.position.z + offsetZ
    );
    camera.lookAt(avatar.position.x, avatar.position.y + 1.0, avatar.position.z);
  }

  /* --------------------------------- Interaction -------------------------------- */
  function onMouseMove(e) {
    if (!avatar || !isWalking) return;
    const moveX = e.movementX || 0;
    angle -= moveX * 0.002;
    updateCamera();
  }

  function onClick(e) {
    if (!camera) return;
    pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
    pointer.y = -(e.clientY / window.innerHeight) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(panels);
    if (hits.length > 0) {
      const d = hits[0].object.userData;
      if (d) {
        panelTitle.textContent = d.title;
        panelDesc.textContent = d.desc;
        panelLink.href = d.url || '#';
        panelEl.classList.remove('hidden');
      }
    }
  }

  document.getElementById('musee-panel-close')?.addEventListener('click', () => {
    panelEl.classList.add('hidden');
  });
  document.getElementById('musee-panel-back')?.addEventListener('click', () => {
    panelEl.classList.add('hidden');
  });

  /* --------------------------------- Resize ------------------------------------- */
  function onResize() {
    if (!camera || !renderer) return;
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  }

  /* --------------------------------- Boucle d’animation ------------------------- */
  function animate() {
    requestAnimationFrame(animate);

    if (!scene || !camera || !renderer || !avatar) return;

    if (isWalking) {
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

      if (move.length() > 0) {
        move.normalize().multiplyScalar(moveSpeed);
        avatar.position.add(move);
        updateCamera();
      }
    }

    renderer.render(scene, camera);
  }

  /* --------------------------------- Lancement ---------------------------------- */
  function start() {
    log('start()');
    renderer = new THREE.WebGLRenderer({ canvas: canvasEl, antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    init();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})();
