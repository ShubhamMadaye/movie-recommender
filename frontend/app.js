/* ──────────────────────────────────────────────
   CineAI - Frontend Logic
   Communicates with Flask API at localhost:5000
────────────────────────────────────────────── */

const API_BASE = 'http://localhost:5000/api';
let allTitles = [];   // For autocomplete
let debounceTimer;

// ──────────────────────────────────────────────
// INIT
// ──────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', async () => {
  await loadAllTitles();
  await loadPopularMovies();
  setupSearch();
});

// ──────────────────────────────────────────────
// LOAD ALL TITLES (for autocomplete)
// ──────────────────────────────────────────────
async function loadAllTitles() {
  try {
    const res = await fetch(`${API_BASE}/movies`);
    const data = await res.json();
    if (data.success) {
      allTitles = data.titles;
      document.getElementById('stat-movies').textContent = allTitles.length;
    }
  } catch (e) {
    console.warn('Could not load titles (is Flask running?):', e.message);
  }
}

// ──────────────────────────────────────────────
// LOAD POPULAR MOVIES
// ──────────────────────────────────────────────
async function loadPopularMovies() {
  const spinner = document.getElementById('popular-spinner');
  const grid = document.getElementById('popular-grid');

  try {
    const res = await fetch(`${API_BASE}/popular?n=18`);
    const data = await res.json();

    spinner.style.display = 'none';

    if (data.success && data.results.length > 0) {
      renderMovieCards(data.results, 'popular-grid', false);
    } else {
      grid.innerHTML = errorState('No movies found', 'Make sure the Flask backend is running on port 5000.');
    }
  } catch (e) {
    spinner.style.display = 'none';
    grid.innerHTML = errorState(
      '⚠️ Backend not connected',
      'Start the Flask server: <code>python app.py</code> inside the <b>backend</b> folder.'
    );
  }
}

// ──────────────────────────────────────────────
// SEARCH SETUP
// ──────────────────────────────────────────────
function setupSearch() {
  const input = document.getElementById('search-input');
  const list = document.getElementById('autocomplete-list');

  // Enter key
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') handleSearch();
    if (e.key === 'Escape') hideAutocomplete();
  });

  // Debounced autocomplete
  input.addEventListener('input', () => {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      const q = input.value.trim();
      if (q.length >= 2) {
        showAutocomplete(q);
      } else {
        hideAutocomplete();
      }
    }, 180);
  });

  // Click outside = close
  document.addEventListener('click', (e) => {
    if (!e.target.closest('#search-container')) hideAutocomplete();
  });
}

function showAutocomplete(query) {
  const list = document.getElementById('autocomplete-list');
  const ql = query.toLowerCase();
  const matches = allTitles
    .filter(t => t.toLowerCase().includes(ql))
    .slice(0, 6);

  if (!matches.length) { hideAutocomplete(); return; }

  list.innerHTML = matches.map(title => `
    <li onclick="selectMovie('${title.replace(/'/g, "\\'")}')">
      <span class="autocomplete-poster">🎬</span>
      ${highlightMatch(title, query)}
    </li>
  `).join('');

  list.classList.add('visible');
}

function highlightMatch(title, query) {
  const idx = title.toLowerCase().indexOf(query.toLowerCase());
  if (idx < 0) return title;
  return (
    title.substring(0, idx) +
    `<strong style="color:#a78bfa">${title.substring(idx, idx + query.length)}</strong>` +
    title.substring(idx + query.length)
  );
}

function hideAutocomplete() {
  document.getElementById('autocomplete-list').classList.remove('visible');
}

function selectMovie(title) {
  document.getElementById('search-input').value = title;
  hideAutocomplete();
  getRecommendations(title);
}

// ──────────────────────────────────────────────
// SEARCH HANDLER
// ──────────────────────────────────────────────
async function handleSearch() {
  const query = document.getElementById('search-input').value.trim();
  if (!query) return;
  hideAutocomplete();

  // First try to get recommendations directly (exact match)
  await getRecommendations(query);
}

// ──────────────────────────────────────────────
// GET RECOMMENDATIONS
// ──────────────────────────────────────────────
async function getRecommendations(movieTitle) {
  const section = document.getElementById('recommendations');
  const grid = document.getElementById('recommendations-grid');
  const nameEl = document.getElementById('rec-movie-name');

  // Show section, scroll to it
  section.style.display = 'block';
  nameEl.textContent = movieTitle;
  grid.innerHTML = `<div style="grid-column:1/-1" class="spinner-wrapper">
    <div class="spinner"></div><p>Finding similar movies...</p>
  </div>`;
  section.scrollIntoView({ behavior: 'smooth', block: 'start' });

  try {
    const res = await fetch(`${API_BASE}/recommend?movie=${encodeURIComponent(movieTitle)}&n=8`);
    const data = await res.json();

    if (data.success && data.results.length > 0) {
      renderMovieCards(data.results, 'recommendations-grid', true);
    } else {
      grid.innerHTML = errorState('Movie not found', `We couldn't find "${movieTitle}" in our database. Try searching from the list.`);
    }
  } catch (e) {
    grid.innerHTML = errorState('API Error', 'Make sure Flask backend is running on port 5000.');
  }
}

// ──────────────────────────────────────────────
// RENDER MOVIE CARDS
// ──────────────────────────────────────────────
function renderMovieCards(movies, containerId, showSimilarity) {
  const grid = document.getElementById(containerId);

  grid.innerHTML = movies.map((movie, i) => `
    <div
      class="movie-card"
      style="animation-delay: ${i * 0.05}s"
      onclick="openModal(${JSON.stringify(JSON.stringify(movie)).slice(1,-1)})"
      id="card-${containerId}-${i}"
    >
      <div class="card-poster">
        <span>${movie.poster || '🎬'}</span>
        <div class="card-rating">⭐ ${movie.rating?.toFixed(1)}</div>
        ${showSimilarity && movie.similarity_score
          ? `<div class="card-similarity">${Math.round(movie.similarity_score * 100)}% match</div>`
          : ''}
      </div>
      <div class="card-body">
        <div class="card-title">${escHtml(movie.title)}</div>
        <div class="card-genres">${escHtml(movie.genres?.split(' ').join(' · '))}</div>
        <div class="card-year">${movie.year || ''}</div>
      </div>
    </div>
  `).join('');

  // Reassign onclick with proper data (avoid issues with JSON escaping in template literals)
  movies.forEach((movie, i) => {
    const card = document.getElementById(`card-${containerId}-${i}`);
    if (card) card.onclick = () => openModal(movie);
  });
}

// ──────────────────────────────────────────────
// MODAL
// ──────────────────────────────────────────────
function openModal(movie) {
  const overlay = document.getElementById('modal-overlay');
  const genres = (movie.genres || '').split(' ');

  document.getElementById('modal-poster').textContent = movie.poster || '🎬';
  document.getElementById('modal-title').textContent = movie.title;
  document.getElementById('modal-overview').textContent = movie.overview || 'No overview available.';

  document.getElementById('modal-meta').innerHTML = `
    <span class="meta-year">${movie.year}</span>
    <span class="meta-rating">⭐ ${movie.rating?.toFixed(1)}</span>
    ${genres.slice(0,3).map(g => `<span class="meta-genre">${g}</span>`).join('')}
  `;

  const tags = [
    ...(movie.director ? [`🎬 ${movie.director}`] : []),
    ...(movie.cast ? movie.cast.split(' ').filter((_, i) => i < 6 && i % 2 === 0)
        .map(name => `⭐ ${name}`) : []),
  ];

  document.getElementById('modal-tags').innerHTML =
    tags.map(t => `<span class="modal-tag">${escHtml(t)}</span>`).join('');

  document.getElementById('modal-recommend-btn').onclick = () => {
    closeModal();
    document.getElementById('search-input').value = movie.title;
    getRecommendations(movie.title);
  };

  overlay.classList.add('open');
  document.body.style.overflow = 'hidden';
}

function closeModal() {
  document.getElementById('modal-overlay').classList.remove('open');
  document.body.style.overflow = '';
}

// Close modal on Escape key
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeModal();
});

// ──────────────────────────────────────────────
// HELPERS
// ──────────────────────────────────────────────
function escHtml(str) {
  if (!str) return '';
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function errorState(title, message) {
  return `
    <div style="grid-column:1/-1" class="error-state">
      <div class="error-icon">⚠️</div>
      <h3>${title}</h3>
      <p>${message}</p>
    </div>`;
}
