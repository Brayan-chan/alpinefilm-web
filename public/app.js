import { request, mediaUrl, session, setSession, restoreSession } from './api.js';
import { createPlayer } from './player.js';

const byId = id => document.getElementById(id);
const catalog = byId('catalog'), detail = byId('detail'), login = byId('login');
const grid = byId('grid'), status = byId('status'), search = byId('search');
let revision = 0, page = 0, pages = {}, saved = false, query = '', stopVideo;
const covers = new Set();

function fetchCover(image, done) {
  return request(image.dataset.path, { raw: true }).then(r => r.blob()).then(blob => {
    if (!image.isConnected || !blob.type.startsWith('image/')) return;
    const url = URL.createObjectURL(blob);
    covers.add(url);
    image.src = url;
    done?.(url);
  }).catch(() => { });
}
const observer = new IntersectionObserver(entries => {
  for (const entry of entries) {
    if (!entry.isIntersecting) continue;
    observer.unobserve(entry.target);
    void fetchCover(entry.target);
  }
}, { rootMargin: '250px' });

function message(text = '') {
  status.textContent = text;
  status.hidden = !text;
}
function node(tag, text, parent) {
  const element = document.createElement(tag);
  if (text) element.textContent = text;
  parent?.append(element);
  return element;
}
function button(text, parent, handler) {
  const element = node('button', text, parent);
  element.type = 'button';
  element.onclick = async () => {
    element.disabled = true;
    message();
    try { await handler(); } catch (error) { message(error.message); }
    finally { element.disabled = false; }
  };
  return element;
}
function leaveDetail() {
  const pending = stopVideo?.();
  stopVideo = undefined;
  detail.replaceChildren();
  detail.hidden = true;
  return pending;
}
function clearGrid() {
  observer.disconnect();
  grid.replaceChildren();
  for (const url of covers) URL.revokeObjectURL(url);
  covers.clear();
}
function card(item, kind) {
  const tile = button('', grid, () => openTitle(item, kind));
  tile.className = 'card';
  const thumb = node('div', null, tile);
  thumb.className = 'thumb';
  const image = node('img', null, thumb);
  image.className = 'cover';
  image.alt = '';
  if (item.posterUrl?.startsWith('/api/v1/')) {
    image.dataset.path = item.posterUrl.slice('/api/v1'.length);
    observer.observe(image);
  } else thumb.classList.add('no-poster');
  node('span', kind === 'series' ? 'Serie' : 'Película', thumb).className = 'badge';
  node('span', null, thumb).className = 'play-mark';
  const label = node('div', null, tile);
  label.className = 'label';
  node('strong', item.title, label);
  node('small', [kind === 'series' ? 'Serie' : 'Película', item.year].filter(Boolean).join(' · '), label);
}
async function load(reset = true) {
  const version = ++revision;
  await leaveDetail();
  if (version !== revision) return;
  catalog.hidden = false;
  search.hidden = saved;
  byId('heading').textContent = saved ? 'Mi lista' : 'Biblioteca';
  byId('library').setAttribute('aria-current', saved ? 'false' : 'page');
  byId('favorites').setAttribute('aria-current', saved ? 'page' : 'false');
  const more = byId('more');
  more.hidden = true;
  if (reset) {
    page = 0;
    pages = {};
    clearGrid();
  }
  const next = page + 1;
  message('Cargando catálogo…');
  try {
    const results = await Promise.all(['movies', 'series'].map(async kind => {
      if (pages[kind] != null && next > pages[kind]) return [kind, [], pages[kind]];
      if (saved) {
        const items = await request(kind === 'movies' ? '/me/favorites' : '/me/series-favorites');
        return [kind, items, 1];
      }
      const result = await request(`/${kind}?search=${encodeURIComponent(query)}&page=${next}`);
      return [kind, result.data, result.meta.totalPages];
    }));
    if (version !== revision) return;
    for (const [kind, items, total] of results) {
      pages[kind] = total;
      items.filter(item => item.status === 'published').forEach(item => card(item, kind));
    }
    page = next;
    more.hidden = saved || !Object.values(pages).some(total => total > page);
    message(grid.children.length ? '' : 'No hay títulos disponibles.');
  } catch (error) {
    if (version === revision) message(error.message);
  }
}
function resumeAt(progress, duration = progress?.durationSeconds) {
  const position = progress?.positionSeconds;
  if (progress?.completed || !Number.isFinite(position) || !Number.isFinite(duration)) return 0;
  return position > 0 && position < duration - Math.min(30, duration * 0.02) ? position : 0;
}
function playbackTime(seconds) {
  const whole = Math.floor(seconds);
  const minutes = Math.floor(whole / 60);
  return `${minutes}:${String(whole % 60).padStart(2, '0')}`;
}
async function openTitle(item, kind) {
  const version = ++revision;
  await leaveDetail();
  if (version !== revision) return;
  catalog.hidden = true;
  detail.hidden = false;
  window.scrollTo({ top: 0 });
  button('Volver', detail, () => load()).className = 'back';

  const hero = node('section', null, detail);
  hero.className = 'hero';
  const poster = node('div', null, hero);
  poster.className = 'hero-poster thumb';
  const image = node('img', null, poster);
  image.className = 'cover';
  image.alt = `Póster de ${item.title}`;
  if (item.posterUrl?.startsWith('/api/v1/')) {
    image.dataset.path = item.posterUrl.slice('/api/v1'.length);
    void fetchCover(image, url => hero.style.setProperty('--poster', `url("${url}")`));
  } else poster.classList.add('no-poster');

  const info = node('div', null, hero);
  info.className = 'hero-info';
  const meta = node('div', null, info);
  meta.className = 'meta';
  for (const text of [kind === 'series' ? 'Serie' : 'Película', item.year].filter(Boolean)) node('span', String(text), meta);
  node('h1', item.title, info);
  node('p', item.description, info);
  const actions = node('div', null, info);
  actions.className = 'actions';

  const player = node('div', null, detail);
  player.className = 'player-slot';
  const list = node('div', null, detail);
  const id = encodeURIComponent(item.id);
  const favorites = await request(kind === 'movies' ? '/me/favorites' : '/me/series-favorites');
  if (version !== revision) return;
  let favorite = favorites.some(entry => entry.id === item.id);
  const favoriteText = () => favorite ? 'Quitar de Mi lista' : 'Guardar en Mi lista';
  const toggle = button(favoriteText(), actions, async () => {
    await request(`/${kind}/${id}/favorite`, { method: favorite ? 'DELETE' : 'POST' });
    favorite = !favorite;
    toggle.textContent = favoriteText();
  });
  if (kind === 'movies') {
    const history = await request('/me/progress');
    if (version !== revision) return;
    const progress = history.find(entry => entry.movieId === item.id);
    const position = resumeAt(progress);
    const playButton = button(position ? `Continuar en ${playbackTime(position)}` : 'Reproducir', actions, async () => {
      const latest = await request('/me/progress');
      if (version === revision) await play(player, 'movies', item,
        latest.find(entry => entry.movieId === item.id), undefined, false, version);
    });
    playButton.className = 'primary';
    actions.prepend(playButton);
    return;
  }
  const [seasons, episodes] = await Promise.all([request(`/series/${id}/seasons`), request(`/series/${id}/watch`)]);
  if (version !== revision) return;
  let currentId;
  const select = node('select', null, actions);
  select.setAttribute('aria-label', 'Temporada');
  for (const season of seasons.filter(s => s.status === 'published')) {
    const option = node('option', season.title || `Temporada ${season.number}`, select);
    option.value = season.id;
  }
  const start = async episode => {
    if (version !== revision) return;
    currentId = episode.id;
    select.value = episode.seasonId;
    renderEpisodes();
    await play(player, 'episodes', episode, await request(`/episodes/${encodeURIComponent(episode.id)}/progress`), async () => {
      const next = episodes[episodes.indexOf(episode) + 1];
      if (next) await start(next);
    }, episodes.indexOf(episode) < episodes.length - 1, version);
  };
  function renderEpisodes() {
    list.replaceChildren();
    list.className = 'episodes';
    for (const episode of episodes.filter(entry => entry.seasonId === select.value)) {
      const position = resumeAt(episode);
      const row = button('', list, () => start(episode));
      row.className = 'episode' + (episode.id === currentId ? ' current' : '') + (episode.completed ? ' done' : '');
      node('span', String(episode.number), row).className = 'num';
      node('span', episode.title, row);
      node('span', episode.completed ? 'Visto' : position ? `En ${playbackTime(position)}` : '', row).className = 'state';
    }
    if (!list.children.length) node('p', 'No hay capítulos publicados en esta temporada.', list);
  }
  const last = episodes.filter(episode => episode.watchedAt)
    .sort((a, b) => b.watchedAt.localeCompare(a.watchedAt))[0];
  if (last) {
    const position = resumeAt(last);
    const next = episodes[episodes.indexOf(last) + 1];
    if (position || ((last.completed || last.positionSeconds > 0) && next)) {
      const target = position ? last : next;
      select.value = target.seasonId;
      const resume = button(
        `Continuar · T${target.seasonNumber} E${target.number}${position ? ` · ${playbackTime(position)}` : ''}`,
        actions, () => start(target),
      );
      resume.className = 'primary';
      actions.prepend(resume);
    }
  }
  select.onchange = renderEpisodes;
  renderEpisodes();
}

let playbackRequest = 0;
async function play(container, kind, item, progress, next, hasNext, version = revision) {
  if (version !== revision) return;
  const ticket = ++playbackRequest;
  const path = `/${kind}/${encodeURIComponent(item.id)}`;
  const source = await request(path + '/playback-token', { method: 'POST' });
  if (version !== revision || ticket !== playbackRequest) return;
  stopVideo?.();
  container.replaceChildren();

  const ui = createPlayer(container, {
    title: item.title,
    subtitle: kind === 'episodes' ? `T${item.seasonNumber} · E${item.number}` : '',
    onNext: hasNext ? () => next().catch(error => message(error.message)) : null,
  });
  const video = ui.video;

  let lastSaved = 0, ready = false, started = false;
  const viewer = session?.user.id;
  let writes = Promise.resolve();
  const save = () => {
    if (!ready || !started || session?.user.id !== viewer || !Number.isFinite(video.duration) || video.duration <= 0) return;
    const body = { positionSeconds: video.currentTime, durationSeconds: video.duration, completed: video.ended };
    writes = writes.then(() => {
      if (session?.user.id === viewer) return request(path + '/progress', { method: 'PUT', body, keepalive: true });
    }).catch(() => { });
  };
  video.onloadedmetadata = () => {
    const position = resumeAt(progress, video.duration);
    if (position) video.currentTime = position;
    ready = true;
  };
  video.onplaying = () => { started = true; };
  window.addEventListener('pagehide', save);
  video.ontimeupdate = () => {
    if (Date.now() - lastSaved < 15000) return;
    lastSaved = Date.now();
    save();
  };
  video.onpause = save;
  video.onended = save;
  video.onerror = () => message('No se pudo reproducir. Comprueba la conexión o vuelve a abrir el título. El navegador también puede rechazar el códec del archivo.');
  video.src = mediaUrl(source.streamUrl);

  stopVideo = () => {
    window.removeEventListener('pagehide', save);
    save();
    ready = false;
    ui.destroy();
    video.pause();
    video.removeAttribute('src');
    video.load();
    return writes;
  };
  container.scrollIntoView({ block: 'nearest' });
  void video.play().catch(() => { });
}

login.onsubmit = async event => {
  event.preventDefault();
  const submit = login.querySelector('button');
  submit.disabled = true;
  message('Conectando con Alpine…');
  try {
    setSession(await request('/auth/login', {
      method: 'POST', body: {
        username: byId('username').value, password: byId('password').value,
      }
    }));
    login.reset();
    login.hidden = true;
    byId('nav').hidden = false;
    await load();
  } catch (error) { message(error.message); }
  finally { submit.disabled = false; }
};
search.onsubmit = event => {
  event.preventDefault();
  query = String(new FormData(search).get('query')).trim();
  void load();
};
byId('library').onclick = () => { saved = false; void load(); };
byId('favorites').onclick = () => { saved = true; void load(); };
byId('more').onclick = () => void load(false);
byId('logout').onclick = async () => {
  revision++;
  await leaveDetail();
  const refreshToken = session?.refreshToken;
  const revoke = request('/auth/logout', { method: 'POST', body: { refreshToken }, retry: false });
  setSession(undefined);
  clearGrid();
  catalog.hidden = true;
  byId('nav').hidden = true;
  login.hidden = false;
  search.reset();
  query = '';
  saved = false;
  message();
  await revoke.catch(() => { });
};

async function initializeSession() {
  const url = new URL(location.href);
  if (url.searchParams.has('username') || url.searchParams.has('password')) {
    url.searchParams.delete('username');
    url.searchParams.delete('password');
    history.replaceState(history.state, '', url);
  }
  try {
    if (await restoreSession()) {
      byId('nav').hidden = false;
      await load();
    }
  } catch (error) {
    if (error.status !== 401) message(error.message);
  } finally {
    login.hidden = !!session;
  }
}

void initializeSession();
