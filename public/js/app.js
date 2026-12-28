'use strict';

/**
 * Art'reo — comportements de la galerie.
 * Aucun script inline : tout passe par ce fichier (CSP strict).
 */

(() => {
  const body = document.body;
  const labels = body.dataset;
  const csrf = document.querySelector('meta[name="csrf-token"]')?.content || '';
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ------------------------------- Toasts ---------------------------------- */

  const toastEl = $('[data-toast]');
  let toastTimer = null;

  const toast = (text, type = 'ok') => {
    if (!toastEl || !text) return;
    toastEl.classList.toggle('toast--error', type === 'error');
    const slot = toastEl.querySelector('span');
    if (slot) slot.textContent = text;
    toastEl.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('is-visible'), 3600);
  };

  if (toastEl && toastEl.querySelector('span')?.textContent.trim()) {
    requestAnimationFrame(() => toastEl.classList.add('is-visible'));
    toastTimer = setTimeout(() => toastEl.classList.remove('is-visible'), 4200);
  }

  /* ---------------------------- Barre supérieure --------------------------- */

  const topbar = $('[data-topbar]');
  if (topbar) {
    const syncTopbar = () => topbar.classList.toggle('is-stuck', window.scrollY > 8);
    syncTopbar();
    window.addEventListener('scroll', syncTopbar, { passive: true });
  }

  /* ------------------------------- Révélations ----------------------------- */

  const revealables = $$('.reveal, .reveal-img');
  if (revealables.length) {
    if (reduceMotion || !('IntersectionObserver' in window)) {
      revealables.forEach((el) => el.classList.add('is-in'));
    } else {
      const observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            entry.target.classList.add('is-in');
            observer.unobserve(entry.target);
          });
        },
        { rootMargin: '0px 0px -8% 0px', threshold: 0.08 },
      );
      revealables.forEach((el) => observer.observe(el));
    }
  }

  /* -------------------------------- Favoris -------------------------------- */

  const setFavState = (button, favorited) => {
    button.classList.toggle('is-on', favorited);
    button.setAttribute('aria-pressed', String(favorited));
    button.setAttribute('aria-label', favorited ? labels.favOn : labels.favOff);
    const text = $('[data-fav-label]');
    if (text) text.textContent = favorited ? labels.favOn : labels.favOff;
  };

  $$('[data-fav]').forEach((button) => {
    button.addEventListener('click', async () => {
      if (button.dataset.busy === '1') return;
      button.dataset.busy = '1';
      button.classList.add('is-pending');

      try {
        const response = await fetch(`/api/favoris/${encodeURIComponent(button.dataset.fav)}`, {
          method: 'POST',
          credentials: 'same-origin',
          headers: { Accept: 'application/json', 'X-CSRF-Token': csrf },
        });

        if (response.status === 401) {
          window.location.href = `/connexion?next=${encodeURIComponent(location.pathname + location.search)}`;
          return;
        }

        const payload = await response.json();
        if (!response.ok || !payload.ok) throw new Error('favorite_failed');
        setFavState(button, payload.favorited);
      } catch {
        toast(labels.actionError, 'error');
      } finally {
        button.classList.remove('is-pending');
        delete button.dataset.busy;
      }
    });
  });

  /* ------------------------------ Galerie œuvre ---------------------------- */

  const mainImage = $('[data-main-image]');
  if (mainImage) {
    const thumbs = $$('[data-thumb]');
    thumbs.forEach((thumb) => {
      thumb.addEventListener('click', () => {
        mainImage.classList.remove('is-in');
        mainImage.src = thumb.dataset.thumb;
        mainImage.classList.add('is-in');
        thumbs.forEach((other) => other.setAttribute('aria-pressed', String(other === thumb)));
      });
    });
  }

  /* -------------------------------- Partage -------------------------------- */

  const copyText = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      const area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      let ok = false;
      try {
        ok = document.execCommand('copy');
      } catch {
        ok = false;
      }
      area.remove();
      return ok;
    }
  };

  $$('[data-share]').forEach((button) => {
    button.addEventListener('click', async () => {
      const url = button.dataset.url || location.href;
      const title = button.dataset.title || document.title;
      const label = $('[data-share-label]', button);

      if (navigator.share) {
        try {
          await navigator.share({ title, url });
          return;
        } catch (error) {
          if (error && error.name === 'AbortError') return;
        }
      }

      const copied = await copyText(url);
      if (!copied) return;
      if (label) {
        const original = label.textContent;
        label.textContent = labels.copied;
        setTimeout(() => {
          label.textContent = original;
        }, 2400);
      }
      toast(labels.copied);
    });
  });

  /* -------------------------------- Recherche ------------------------------ */

  const sheet = $('[data-sheet="search"]');
  const searchInput = $('[data-search-input]');
  const searchResults = $('[data-search-results]');
  const searchForm = $('[data-search-form]');
  let searchTimer = null;
  let searchController = null;
  let searchOpener = null;

  const openSearch = (opener) => {
    if (!sheet) return;
    searchOpener = opener || document.activeElement;
    sheet.dataset.open = 'true';
    body.style.overflow = 'hidden';
    setTimeout(() => searchInput?.focus(), 120);
  };

  const closeSearch = () => {
    if (!sheet) return;
    sheet.dataset.open = 'false';
    body.style.overflow = '';
    if (searchOpener instanceof HTMLElement) searchOpener.focus();
  };

  $$('[data-open-search]').forEach((trigger) => {
    trigger.addEventListener('click', (event) => {
      event.preventDefault();
      openSearch(trigger);
    });
  });

  $$('[data-close-sheet]').forEach((trigger) => trigger.addEventListener('click', closeSearch));

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && sheet?.dataset.open === 'true') closeSearch();
  });

  const formatPrice = (value) => {
    if (value === null || value === undefined || value === '') return '';
    return `${new Intl.NumberFormat('fr-FR').format(Number(value)).replace(/\u202f|\u00a0/g, ' ')} Ar`;
  };

  const resultRow = ({ href, image, title, subtitle, meta }) => {
    const link = document.createElement('a');
    link.className = 'list-row';
    link.href = href;

    const img = document.createElement('img');
    img.className = 'avatar';
    img.src = image;
    img.alt = '';
    img.width = 40;
    img.height = 40;
    img.loading = 'lazy';

    const text = document.createElement('span');
    text.className = 'min-w-0 flex-1';
    const strong = document.createElement('span');
    strong.className = 'block truncate text-sm font-semibold';
    strong.textContent = title;
    const small = document.createElement('span');
    small.className = 'block truncate text-xs text-ink-soft';
    small.textContent = subtitle || '';
    text.append(strong, small);

    link.append(img, text);

    if (meta) {
      const price = document.createElement('span');
      price.className = 'num text-xs text-ink-soft';
      price.textContent = meta;
      link.append(price);
    }

    return link;
  };

  const renderSearch = (payload) => {
    if (!searchResults) return;
    searchResults.textContent = '';

    const works = payload.works || [];
    const artists = payload.artists || [];

    if (!works.length && !artists.length) {
      const empty = document.createElement('p');
      empty.className = 'mt-6 text-sm text-ink-soft';
      empty.textContent = labels.noResults;
      searchResults.append(empty);
      return;
    }

    if (works.length) {
      const group = document.createElement('section');
      group.className = 'mt-5';
      const heading = document.createElement('p');
      heading.className = 'eyebrow mb-1';
      heading.textContent = labels.worksLabel;
      const list = document.createElement('div');
      works.forEach((work) => {
        list.append(
          resultRow({
            href: work.url,
            image: work.cover || `/avatar/${work.id}`,
            title: work.title,
            subtitle: work.artist,
            meta: formatPrice(work.price),
          }),
        );
      });
      group.append(heading, list);
      searchResults.append(group);
    }

    if (artists.length) {
      const group = document.createElement('section');
      group.className = 'mt-5';
      const heading = document.createElement('p');
      heading.className = 'eyebrow mb-1';
      heading.textContent = labels.artistsLabel;
      const list = document.createElement('div');
      artists.forEach((artist) => {
        list.append(
          resultRow({
            href: artist.url,
            image: artist.avatar || `/avatar/${artist.id}`,
            title: artist.name,
            subtitle: artist.city || '',
          }),
        );
      });
      group.append(heading, list);
      searchResults.append(group);
    }
  };

  const runSearch = async (term) => {
    if (!searchResults) return;
    searchController?.abort();
    searchController = new AbortController();

    try {
      const response = await fetch(`/api/recherche?q=${encodeURIComponent(term)}`, {
        signal: searchController.signal,
        headers: { Accept: 'application/json' },
      });
      if (!response.ok) return;
      renderSearch(await response.json());
    } catch (error) {
      if (error && error.name !== 'AbortError') searchResults.textContent = '';
    }
  };

  searchInput?.addEventListener('input', () => {
    clearTimeout(searchTimer);
    const term = searchInput.value.trim();
    if (term.length < 2) {
      if (searchResults) searchResults.textContent = '';
      return;
    }
    searchTimer = setTimeout(() => runSearch(term), 260);
  });

  searchForm?.addEventListener('submit', () => {
    clearTimeout(searchTimer);
  });

  /* ------------------------------ Installation ----------------------------- */

  const DISMISS_KEY = 'artreo.install.dismissed';
  let deferredPrompt = null;
  let dismissed = false;

  try {
    dismissed = localStorage.getItem(DISMISS_KEY) === '1';
  } catch {
    dismissed = false;
  }

  // Forcer l'affichage du banner pour les tests via ?install=1 ou ?show-install=1
  const forceInstall = /[?&](install|show-install)(=1|&|$)/.test(location.search);
  if (forceInstall) {
    dismissed = false;
    try { localStorage.removeItem(DISMISS_KEY); } catch {}
    console.log('[install] affichage forcé via URL');
  }

  console.log('[install] script chargé, dismissed=', dismissed);

  const getInstallBanner = () => document.querySelector('[data-install-banner]');

  const showInstallBanner = () => {
    const banner = getInstallBanner();
    if (!banner) { console.log('[install] banner introuvable'); return; }
    if (dismissed && !forceInstall) { console.log('[install] déjà dismissé'); return; }
    console.log('[install] affichage du banner');
    clearTimeout(hideTimer);
    banner.removeAttribute('hidden');
    banner.classList.remove('is-closed');
    banner.classList.add('is-visible');
  };

  const HIDE_DELAY = 480; // ms, légèrement au-delà de la transition CSS (0.45s)
  let hideTimer = null;

  const hideInstallBanner = () => {
    const banner = getInstallBanner();
    if (!banner) { console.log('[install] banner introuvable pour masquer'); return; }
    console.log('[install] masquage du banner');
    banner.classList.remove('is-visible');
    banner.style.pointerEvents = 'none'; // ne plus bloquer le menu pendant la glissade
    // retirer le banner du flux après l'animation de sortie, pour libérer le menu mobile en bas
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => {
      banner.classList.add('is-closed'); // display: none via CSS, plus fiable que l'attribut hidden
      banner.setAttribute('hidden', '');
      banner.style.pointerEvents = '';
    }, HIDE_DELAY);
    try {
      localStorage.setItem(DISMISS_KEY, '1');
      dismissed = true;
    } catch {
      /* stockage indisponible */
    }
  };

  // Affichage immédiat au chargement si non dismissé (desktop : beforeinstallprompt ne se déclenche pas)
  if (!dismissed || forceInstall) {
    showInstallBanner();
  }

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredPrompt = event;
    // Sur mobile, on garde le banner visible jusqu'à l'action utilisateur
    if (!dismissed) showInstallBanner();
  });

  const promptInstall = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      deferredPrompt = null;
      hideInstallBanner();
      if (choice?.outcome === 'accepted') toast(labels.installed);
      return;
    }

    const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
    toast(isIos ? labels.installIos : labels.installUnavailable);
  };

  // Event delegation : fonctionne même si le banner est recréé (navigation entre pages)
  document.addEventListener('click', (event) => {
    const accept = event.target.closest('[data-install-accept]');
    if (accept) {
      event.preventDefault();
      promptInstall();
      return;
    }

    const dismiss = event.target.closest('[data-install-dismiss]');
    if (dismiss) {
      console.log('[install] clic sur croix de fermeture détecté');
      event.preventDefault();
      hideInstallBanner();
      return;
    }
  });

  window.addEventListener('appinstalled', () => {
    hideInstallBanner();
    toast(labels.installed);
  });

  /* -------------------------------- Hors ligne ----------------------------- */

  const offlineBadge = $('[data-offline-badge]');
  const syncNetwork = () => {
    offlineBadge?.classList.toggle('is-visible', !navigator.onLine);
  };
  window.addEventListener('online', syncNetwork);
  window.addEventListener('offline', syncNetwork);
  syncNetwork();

  $('[data-retry]')?.addEventListener('click', () => window.location.reload());

  /* ---------------------------- Confirmations ------------------------------ */

  $$('form[data-confirm]').forEach((form) => {
    form.addEventListener('submit', (event) => {
      const message = form.dataset.confirm || '';
      if (message && !window.confirm(message)) event.preventDefault();
    });
  });

  /* --------------------------- Filtres automatiques ------------------------ */

  $$('[data-autosubmit]').forEach((field) => {
    field.addEventListener('change', () => {
      const form = field.closest('form');
      if (!form) return;
      if (typeof form.requestSubmit === 'function') form.requestSubmit();
      else form.submit();
    });
  });

  /* ------------------------- Images : redimensionnement -------------------- */

  const MAX_EDGE = 1800;
  const SKIP_BYTES = 900 * 1024;

  const loadBitmap = async (file) => {
    if ('createImageBitmap' in window) {
      try {
        return await createImageBitmap(file);
      } catch {
        return null;
      }
    }
    return null;
  };

  const resizeFile = async (file) => {
    if (!file.type.startsWith('image/') || file.type === 'image/svg+xml') return file;
    if (file.size < SKIP_BYTES) return file;

    const bitmap = await loadBitmap(file);
    if (!bitmap) return file;

    const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
    if (scale >= 1 && file.size < 2.5 * 1024 * 1024) {
      bitmap.close?.();
      return file;
    }

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext('2d');
    if (!context) {
      bitmap.close?.();
      return file;
    }

    context.fillStyle = '#FBF6EC';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close?.();

    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.86));
    if (!blob) return file;

    const name = file.name.replace(/\.[^.]+$/, '') || 'image';
    return new File([blob], `${name}.jpg`, { type: 'image/jpeg', lastModified: Date.now() });
  };

  const renderPreviews = (input, files) => {
    let grid = input.__previewGrid;
    if (!grid) {
      grid = document.createElement('div');
      grid.className = 'preview-grid';
      grid.setAttribute('data-preview', '');
      const host = input.closest('.dropzone') || input.parentElement;
      if (host) host.after(grid);
      input.__previewGrid = grid;
    }

    grid.textContent = '';
    files.slice(0, 8).forEach((file) => {
      const figure = document.createElement('figure');
      const image = document.createElement('img');
      image.alt = '';
      image.loading = 'lazy';
      image.src = URL.createObjectURL(file);
      image.addEventListener('load', () => URL.revokeObjectURL(image.src), { once: true });
      figure.append(image);
      grid.append(figure);
    });
  };

  $$('input[type="file"][data-resize]').forEach((input) => {
    input.addEventListener('change', async () => {
      const files = Array.from(input.files || []);
      if (!files.length) return;

      const resized = [];
      for (const file of files) {
        try {
          resized.push(await resizeFile(file));
        } catch {
          resized.push(file);
        }
      }

      try {
        const transfer = new DataTransfer();
        resized.forEach((file) => transfer.items.add(file));
        input.files = transfer.files;
      } catch {
        /* navigateur sans DataTransfer constructible */
      }

      renderPreviews(input, resized);
    });
  });

  /* ------------------------------- Service worker -------------------------- */

  if ('serviceWorker' in navigator) {
    const secure = location.protocol === 'https:' || ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
    if (secure) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('/sw.js').catch(() => {
          /* mode hors ligne indisponible */
        });
      });
    }
  }
})();
