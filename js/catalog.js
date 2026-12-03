import { CONFIG } from './config.js';

const API_BASE = 'https://api.themoviedb.org/3';
const IMAGE_BASE = 'https://image.tmdb.org/t/p';
const WATCHLIST_KEY = 'zynema-watchlist';

const categories = {
  movies: {
    title: 'Movies',
    description: 'Big-screen stories, picked for your next movie night.',
    request: () => fetchTitles('/trending/movie/week')
  },
  tv: {
    title: 'TV Shows',
    description: 'Find your next series to settle into.',
    request: () => fetchTitles('/trending/tv/week')
  },
  anime: {
    title: 'Anime',
    description: 'Discover animated worlds and unforgettable characters.',
    request: () => fetchTitles('/discover/tv', {
      with_genres: '16',
      with_original_language: 'ja',
      sort_by: 'popularity.desc'
    })
  },
  browse: {
    title: 'Browse',
    description: 'A little inspiration from movies, TV, and anime.',
    request: loadBrowseTitles
  },
  watchlist: {
    title: 'Your Watchlist',
    description: 'The stories you saved for later, on this device.',
    request: loadWatchlist
  }
};

async function fetchTitles(path, params = {}) {
  const query = new URLSearchParams({ api_key: CONFIG.TMDB_API_KEY, ...params });
  const response = await fetch(`${API_BASE}${path}?${query}`);
  if (!response.ok) throw new Error(`Catalog request failed (${response.status})`);
  const data = await response.json();
  if (!Array.isArray(data.results)) throw new Error('Catalog returned an invalid title list');
  return data.results;
}

async function loadBrowseTitles() {
  const results = await Promise.all([
    fetchTitles('/trending/movie/week'),
    fetchTitles('/trending/tv/week'),
    fetchTitles('/discover/tv', {
      with_genres: '16',
      with_original_language: 'ja',
      sort_by: 'popularity.desc'
    })
  ]);
  return results.flatMap((titles, index) => {
    const type = ['movie', 'tv', 'tv'][index];
    return titles.map(title => ({ ...title, media_type: type }));
  }).sort((a, b) => (b.popularity || 0) - (a.popularity || 0));
}

function readWatchlist() {
  const value = localStorage.getItem(WATCHLIST_KEY);
  if (!value) return [];
  const titles = JSON.parse(value);
  if (!Array.isArray(titles)) throw new Error('Saved watchlist data is invalid');
  return titles.filter(title =>
    title && Number.isFinite(title.id) && ['movie', 'tv'].includes(title.media_type)
  );
}

async function loadWatchlist() {
  return readWatchlist();
}

function titleName(title) {
  return title.title || title.name || 'Untitled';
}

function titleYear(title) {
  const date = title.release_date || title.first_air_date || '';
  return date ? date.slice(0, 4) : 'Year unavailable';
}

function saveTitle(title) {
  const current = readWatchlist();
  const exists = current.some(item => item.id === title.id && item.media_type === title.media_type);
  const next = exists
    ? current.filter(item => item.id !== title.id || item.media_type !== title.media_type)
    : [...current, title];
  localStorage.setItem(WATCHLIST_KEY, JSON.stringify(next));
  return !exists;
}

function showStatus(grid, message, isError = false) {
  const status = document.createElement('p');
  status.className = 'catalog-status';
  status.textContent = message;
  if (isError) status.setAttribute('role', 'alert');
  grid.replaceChildren(status);
}

function makeCard(title, onWatchlistChange) {
  const type = title.media_type || (title.title ? 'movie' : 'tv');
  const card = document.createElement('article');
  card.className = 'catalog-card';

  const details = document.createElement('button');
  details.className = 'catalog-card-details';
  details.type = 'button';
  details.setAttribute('aria-label', `View details for ${titleName(title)}`);

  const poster = document.createElement('div');
  poster.className = 'catalog-card-poster';
  if (title.poster_path) {
    const image = document.createElement('img');
    image.src = `${IMAGE_BASE}/w500${title.poster_path}`;
    image.alt = `${titleName(title)} poster`;
    image.loading = 'lazy';
    poster.append(image);
  } else {
    poster.classList.add('catalog-card-poster-empty');
  }

  if (Number.isFinite(title.vote_average) && title.vote_average > 0) {
    const rating = document.createElement('span');
    rating.className = 'title-card-rating';
    rating.textContent = `★ ${title.vote_average.toFixed(1)}`;
    poster.append(rating);
  }

  const name = document.createElement('h3');
  name.textContent = titleName(title);
  const metadata = document.createElement('p');
  metadata.textContent = `${titleYear(title)} · ${type === 'movie' ? 'Movie' : 'Series'}`;
  details.append(poster, name, metadata);
  details.addEventListener('click', () => openTitleDetails(title));

  const save = document.createElement('button');
  save.className = 'watchlist-toggle';
  save.type = 'button';
  let saved = false;
  try {
    saved = readWatchlist().some(item => item.id === title.id && item.media_type === type);
  } catch {
    save.disabled = true;
    save.textContent = 'Storage unavailable';
    save.setAttribute('aria-label', 'Watchlist unavailable. Check browser storage settings.');
  }
  if (!save.disabled) {
    save.textContent = saved ? '✓ Saved' : '+ Watchlist';
    save.setAttribute('aria-pressed', String(saved));
  }
  save.addEventListener('click', () => {
    try {
      const isSaved = saveTitle({ ...title, media_type: type });
      save.textContent = isSaved ? '✓ Saved' : '+ Watchlist';
      save.setAttribute('aria-pressed', String(isSaved));
      onWatchlistChange();
    } catch {
      save.textContent = 'Could not save';
      save.setAttribute('aria-label', 'Could not save to watchlist. Check browser storage settings.');
    }
  });

  card.append(details, save);
  return card;
}

function openTitleDetails(title) {
  const dialog = document.getElementById('title-dialog');
  const content = document.getElementById('dialog-content');
  if (!dialog || !content) return;
  const type = title.media_type || (title.title ? 'movie' : 'tv');
  const heading = document.createElement('h2');
  heading.id = 'dialog-title';
  heading.textContent = titleName(title);
  const metadata = document.createElement('p');
  metadata.className = 'dialog-meta';
  metadata.textContent = `${type === 'movie' ? 'Movie' : 'Series'} · ${titleYear(title)}${
    title.vote_average ? ` · ★ ${title.vote_average.toFixed(1)}` : ''
  }`;
  const overview = document.createElement('p');
  overview.className = 'dialog-overview';
  overview.textContent = title.overview || 'No description is available for this title yet.';
  content.replaceChildren(heading, metadata, overview);
  dialog.showModal();
}

async function searchTitles(category, query) {
  if (category === 'watchlist') {
    return readWatchlist().filter(title =>
      titleName(title).toLocaleLowerCase().includes(query.toLocaleLowerCase())
    );
  }
  const searchPath = category === 'movies'
    ? '/search/movie'
    : category === 'tv' || category === 'anime'
      ? '/search/tv'
      : '/search/multi';
  let titles = await fetchTitles(searchPath, { query });
  if (category === 'anime') {
    titles = titles.filter(title =>
      title.original_language === 'ja' && title.genre_ids?.includes(16)
    );
  }
  return titles.filter(title => title.media_type !== 'person').map(title => ({
    ...title,
    media_type: title.media_type || (searchPath === '/search/movie' ? 'movie' : 'tv')
  }));
}

export async function loadCatalogPage() {
  const params = new URLSearchParams(window.location.search);
  const category = categories[params.get('category')] ? params.get('category') : 'browse';
  const selected = categories[category];
  const titleElement = document.getElementById('catalog-title');
  const description = document.getElementById('catalog-description');
  const resultsTitle = document.getElementById('results-title');
  const resultsKicker = document.getElementById('results-kicker');
  const count = document.getElementById('results-count');
  const grid = document.getElementById('catalog-grid');
  const searchForm = document.getElementById('catalog-search');
  const searchInput = document.getElementById('catalog-query');
  if (!grid || !titleElement || !description || !resultsTitle || !resultsKicker || !searchForm || !searchInput) return;

  document.title = `${selected.title} | Zynema`;
  titleElement.textContent = selected.title;
  description.textContent = selected.description;
  resultsTitle.textContent = category === 'watchlist' ? 'Saved for later' : 'Popular this week';
  resultsKicker.textContent = category === 'watchlist' ? 'Saved on this device' : 'Selected for you';
  document.querySelectorAll(`[data-category="${category}"]`).forEach(link => {
    link.setAttribute('aria-current', 'page');
  });
  document.getElementById('yr').textContent = String(new Date().getFullYear());

  const updateGrid = async (request, emptyMessage) => {
    showStatus(grid, 'Loading titles…');
    if (count) count.textContent = '';
    try {
      const titles = await request();
      if (!titles.length) {
        showStatus(grid, emptyMessage);
        return;
      }
      const refreshWatchlist = () => {
        if (category === 'watchlist') updateGrid(selected.request, 'Your watchlist is empty. Save titles while browsing.');
        else if (count) count.textContent = `${titles.length} titles`;
      };
      grid.replaceChildren(...titles.map(title => makeCard(title, refreshWatchlist)));
      if (count) count.textContent = `${titles.length} titles`;
      const heroTitle = titles.find(item => item.backdrop_path);
      if (heroTitle?.backdrop_path) {
        document.querySelector('.catalog-hero').style.setProperty(
          '--catalog-art',
          `url("${IMAGE_BASE}/w1280${heroTitle.backdrop_path}")`
        );
      }
    } catch {
      showStatus(
        grid,
        category === 'watchlist'
          ? 'Your watchlist could not be read. Check your browser storage settings.'
          : 'Titles could not be loaded right now. Please try again later.',
        true
      );
    }
  };

  searchForm.addEventListener('submit', event => {
    event.preventDefault();
    const query = searchInput.value.trim();
    resultsTitle.textContent = query ? `Results for “${query}”` : 'Popular this week';
    if (query) updateGrid(() => searchTitles(category, query), 'No titles matched that search.');
    else updateGrid(selected.request, 'No titles are available right now.');
  });

  if (category !== 'watchlist' && !CONFIG.TMDB_API_KEY) {
    showStatus(grid, 'Catalog search is not configured right now.', true);
    return;
  }
  await updateGrid(selected.request, category === 'watchlist'
    ? 'Your watchlist is empty. Save titles while browsing.'
    : 'No titles are available right now.');
}
