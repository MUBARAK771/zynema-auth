import { CONFIG } from './config.js';

export function toast(msg, type = 'info') {
  let box = document.getElementById('toasts');
  if (!box) { box = document.createElement('div'); box.id = 'toasts'; box.setAttribute('aria-live', 'polite'); document.body.append(box); }
  const t = document.createElement('div'); t.className = `toast ${type}`; t.textContent = msg; box.append(t);
  setTimeout(() => t.remove(), 5000);
}
export function setLoading(btn, on, label) {
  btn.dataset.label ??= btn.textContent; btn.disabled = on;
  btn.innerHTML = on ? '<span class="spin"></span>' + (label || 'Please wait') : btn.dataset.label;
}
export function fieldError(input, msg) {
  const el = document.getElementById(input.id + '-err'); if (!el) return;
  el.textContent = msg || ''; input.setAttribute('aria-invalid', msg ? 'true' : 'false');
}
export function wireEyeToggles() {
  document.querySelectorAll('[data-eye]').forEach(b => b.addEventListener('click', () => {
    const i = document.getElementById(b.dataset.eye); const show = i.type === 'password';
    i.type = show ? 'text' : 'password'; b.setAttribute('aria-label', show ? 'Hide password' : 'Show password'); b.textContent = show ? 'Hide' : 'Show';
  }));
}
export function wireAppLinks() { document.querySelectorAll('[data-app-path]').forEach(a => a.href = CONFIG.APP_URL + a.dataset.appPath); }
export function wireNav() {
  const b = document.getElementById('menu-btn'), n = document.getElementById('nav');
  if (!b || !n) return;
  const setOpen = open => {
    n.classList.toggle('open', open);
    b.setAttribute('aria-expanded', String(open));
    b.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
    b.textContent = open ? 'Close' : 'Menu';
  };
  b.addEventListener('click', () => setOpen(b.getAttribute('aria-expanded') !== 'true'));
  n.addEventListener('click', e => { if (e.target.closest('a')) setOpen(false); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') setOpen(false); });
  document.addEventListener('click', e => {
    if (!n.contains(e.target) && !b.contains(e.target)) setOpen(false);
  });
  window.addEventListener('resize', () => { if (window.innerWidth > 860) setOpen(false); });
}
export async function loadMovieArtwork() {
  if (!CONFIG.TMDB_API_KEY) return;
  try {
    const r = await fetch(`https://api.themoviedb.org/3/trending/movie/week?api_key=${CONFIG.TMDB_API_KEY}`);
    if (!r.ok) return;
    const { results } = await r.json();
    if (!Array.isArray(results)) return;
    document.querySelectorAll('.poster').forEach((el, i) => {
      const m = results[i]; if (!m?.poster_path) return;
      el.style.backgroundImage = `url(https://image.tmdb.org/t/p/w500${m.poster_path})`; el.setAttribute('aria-label', m.title);
    });
    const backdrops = results
      .filter((movie) => typeof movie?.backdrop_path === 'string')
      .map((movie) => `url("https://image.tmdb.org/t/p/w1280${movie.backdrop_path}")`);
    const hero = document.querySelector('.hero');
    if (hero && backdrops.length) {
      let index = 0;
      hero.style.setProperty('--hero-art', backdrops[index]);
      if (backdrops.length > 1 && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        window.setInterval(() => {
          hero.classList.add('is-changing');
          window.setTimeout(() => {
            index = (index + 1) % backdrops.length;
            hero.style.setProperty('--hero-art', backdrops[index]);
            window.requestAnimationFrame(() => hero.classList.remove('is-changing'));
          }, 500);
        }, 7000);
      }
    }
    const authArt = document.querySelector('.art');
    const auth = authArt?.closest('.auth');
    if (auth && backdrops.length) {
      auth.style.setProperty('--auth-art', backdrops[0]);
      auth.classList.add('has-artwork');
    }
  } catch { /* gradient fallback stays */ }
}

const TMDB_IMAGE_BASE = 'https://image.tmdb.org/t/p';

async function fetchTitles(path, params = {}) {
  const query = new URLSearchParams({ api_key: CONFIG.TMDB_API_KEY, ...params });
  const response = await fetch(`https://api.themoviedb.org/3/${path}?${query}`);
  if (!response.ok) throw new Error(`TMDB request failed (${response.status})`);
  const data = await response.json();
  if (!Array.isArray(data.results)) throw new Error('TMDB returned an invalid title list');
  return data.results;
}

function showCatalogError(id) {
  const rail = document.getElementById(id);
  if (!rail) return;
  rail.replaceChildren();
  const message = document.createElement('p');
  message.className = 'catalog-status';
  message.textContent = 'Titles could not be loaded right now. Please try again later.';
  rail.append(message);
}

function renderTitleRail(id, titles, kind) {
  const rail = document.getElementById(id);
  if (!rail) return;
  const availableTitles = titles.filter(title => title.poster_path);
  if (!availableTitles.length) {
    showCatalogError(id);
    return;
  }

  const cards = availableTitles.slice(0, 18).map(title => {
    const name = title.title || title.name || 'Untitled';
    const date = title.release_date || title.first_air_date || '';
    const year = date ? date.slice(0, 4) : kind;
    const card = document.createElement('article');
    card.className = 'title-card';

    const poster = document.createElement('div');
    poster.className = 'title-card-poster';
    const image = document.createElement('img');
    image.src = `${TMDB_IMAGE_BASE}/w500${title.poster_path}`;
    image.alt = `${name} poster`;
    image.loading = 'lazy';
    poster.append(image);

    if (Number.isFinite(title.vote_average) && title.vote_average > 0) {
      const rating = document.createElement('span');
      rating.className = 'title-card-rating';
      rating.textContent = `★ ${title.vote_average.toFixed(1)}`;
      poster.append(rating);
    }

    const heading = document.createElement('h3');
    heading.textContent = name;
    const detail = document.createElement('p');
    detail.textContent = year;
    card.append(poster, heading, detail);
    return card;
  });

  rail.replaceChildren(...cards);
}

function setFeaturedTitle(title, index) {
  const hero = document.querySelector('.hero');
  const heading = document.getElementById('featured-title');
  const description = document.getElementById('featured-description');
  const metadata = document.getElementById('featured-meta');
  const picks = document.getElementById('featured-picks');
  if (!hero || !heading || !description || !metadata || !picks) return;

  const name = title.title || title.name || 'Featured title';
  const date = title.release_date || title.first_air_date || '';
  const year = date ? date.slice(0, 4) : '';
  const rating = Number.isFinite(title.vote_average) && title.vote_average > 0
    ? `★ ${title.vote_average.toFixed(1)}`
    : '';
  const type = title.title ? 'Movie' : 'Series';
  heading.textContent = name;
  description.textContent = title.overview || 'Discover this title and more with Zythea.';
  metadata.replaceChildren();
  [type, year, rating].filter(Boolean).forEach(value => {
    const item = document.createElement('span');
    item.textContent = value;
    metadata.append(item);
  });

  if (title.backdrop_path) {
    hero.style.setProperty(
      '--hero-art',
      `url("${TMDB_IMAGE_BASE}/w1280${title.backdrop_path}")`
    );
  }
  [...picks.children].forEach((button, buttonIndex) => {
    button.setAttribute('aria-pressed', String(buttonIndex === index));
  });
}

function renderFeaturedPicks(titles) {
  const picks = document.getElementById('featured-picks');
  if (!picks) return;
  const featured = titles.filter(title => title.backdrop_path).slice(0, 5);
  const buttons = featured.map((title, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'featured-pick';
    button.setAttribute('aria-label', `Show featured title: ${title.title || title.name || 'title'}`);
    button.setAttribute('aria-pressed', 'false');
    button.addEventListener('click', () => setFeaturedTitle(title, index));
    return button;
  });
  picks.replaceChildren(...buttons);
  if (!featured.length) return;
  setFeaturedTitle(featured[0], 0);
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || featured.length < 2) return;
  let index = 0;
  window.setInterval(() => {
    index = (index + 1) % featured.length;
    setFeaturedTitle(featured[index], index);
  }, 6 * 60 * 1000);
}

export async function loadHomeCatalog() {
  if (!CONFIG.TMDB_API_KEY) {
    ['trending-movies-rail', 'trending-shows-rail', 'nollywood-rail', 'upcoming-rail'].forEach(showCatalogError);
    return;
  }

  const requests = await Promise.allSettled([
    fetchTitles('trending/movie/week'),
    fetchTitles('trending/tv/week'),
    fetchTitles('discover/movie', {
      with_origin_country: 'NG',
      sort_by: 'popularity.desc'
    }),
    fetchTitles('movie/upcoming'),
    fetchTitles('movie/now_playing')
  ]);
  const rails = [
    ['trending-movies-rail', requests[0], 'Movie'],
    ['trending-shows-rail', requests[1], 'Series'],
    ['nollywood-rail', requests[2], 'Nigerian film'],
    ['upcoming-rail', requests[3], 'Coming soon']
  ];

  rails.forEach(([id, request, kind]) => {
    if (request.status === 'fulfilled') renderTitleRail(id, request.value, kind);
    else showCatalogError(id);
  });

  if (requests[0].status === 'fulfilled') {
    const nowPlaying = requests[4];
    const latestMovies = nowPlaying.status === 'fulfilled'
      ? nowPlaying.value.filter(title => title.backdrop_path)
      : [];
    renderFeaturedPicks(latestMovies.length ? latestMovies : requests[0].value);
  }
}
