import { request, mediaUrl, session, setSession } from './api.js';

const byId = id => document.getElementById(id);
const catalog = byId('catalog'), detail = byId('detail'), login = byId('login');
const grid = byId('grid'), status = byId('status'), search = byId('search');
let revision = 0, page = 0, pages = {}, saved = false, query = '', stopVideo;
const covers = new Set();
const observer = new IntersectionObserver(entries => {
  for (const entry of entries) {
    if (!entry.isIntersecting) continue;
    const image = entry.target;
    observer.unobserve(image);
    void request(image.dataset.path, { raw: true }).then(r => r.blob()).then(blob => {
      if (!image.isConnected || !blob.type.startsWith('image/')) return;
      const url = URL.createObjectURL(blob);
      covers.add(url);
      image.src = url;
    }).catch(() => { });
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
  const image = node('img', null, tile);
  image.className = 'cover';
  image.alt = '';
  if (item.posterUrl?.startsWith('/api/v1/')) {
    image.dataset.path = item.posterUrl.slice('/api/v1'.length);
    observer.observe(image);
  }
  const label = node('div', null, tile);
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
  button('Volver', detail, () => load());
  node('h1', item.title, detail);
  node('p', item.description, detail);
  const actions = node('div', null, detail);
  actions.className = 'actions';
  const list = node('div', null, detail);
  const player = node('div', null, detail);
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
    button(position ? `Continuar en ${playbackTime(position)}` : 'Reproducir', actions, async () => {
      const latest = await request('/me/progress');
      if (version === revision) await play(player, 'movies', item,
        latest.find(entry => entry.movieId === item.id), undefined, false, version);
    }).className = 'primary';
    return;
  }
  const [seasons, episodes] = await Promise.all([request(`/series/${id}/seasons`), request(`/series/${id}/watch`)]);
  if (version !== revision) return;
  const select = node('select', null, actions);
  select.setAttribute('aria-label', 'Temporada');
  for (const season of seasons.filter(s => s.status === 'published')) {
    const option = node('option', season.title || `Temporada ${season.number}`, select);
    option.value = season.id;
  }
  const start = async episode => {
    if (version !== revision) return;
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
      const marker = episode.completed ? ' · Visto' : position ? ` · ${playbackTime(position)}` : '';
      button(`E${episode.number} · ${episode.title}${marker}`, list, () => start(episode));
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
      button(
        `Continuar · T${target.seasonNumber} E${target.number}${position ? ` · ${playbackTime(position)}` : ''}`,
        actions, () => start(target),
      ).className = 'primary';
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
  const video = node('video', null, container);
  const shell = node('div', null, container);
  shell.className = 'player';
  const video = node('video', null, shell);
  video.controls = false;
  video.playsInline = true;
  const bar = buildControls(shell, video, { next, hasNext });
  video.playsInline = true;
  let lastSaved = 0, ready = false, started = false;
  const viewer = session?.user.id;
  let writes = Promise.resolve();

  function buildControls(shell, video, { next, hasNext }) {
    const bar = node('div', null, shell);
    bar.className = 'controls';

    const mk = (label, text) => {
      const b = node('button', text, bar);
      b.type = 'button';
      b.setAttribute('aria-label', label);
      return b;
    };

    const toggle = mk('Reproducir', '▶');
    const seek = node('input', null, bar);
    Object.assign(seek, { type: 'range', min: 0, max: 1000, value: 0 });
    seek.setAttribute('aria-label', 'Progreso');
    const time = node('span', '0:00', bar);
    const mute = mk('Silenciar', '🔊');
    const vol = node('input', null, bar);
    Object.assign(vol, { type: 'range', min: 0, max: 1, step: 0.05, value: 1 });
    vol.setAttribute('aria-label', 'Volumen');
    const speed = node('select', null, bar);
    [0.75, 1, 1.25, 1.5, 2].forEach(v => {
      const o = node('option', `${v}x`, speed); o.value = v; o.selected = v === 1;
    });
    const fs = mk('Pantalla completa', '⛶');
    if (hasNext) mk('Siguiente capítulo', '⏭').onclick = next;

    const togglePlay = () => video.paused ? video.play() : video.pause();
    toggle.onclick = togglePlay;
    video.onclick = togglePlay;
    video.addEventListener('play', () => toggle.textContent = '⏸');
    video.addEventListener('pause', () => toggle.textContent = '▶');
    video.addEventListener('timeupdate', () => {
      if (!seeking && video.duration) seek.value = (video.currentTime / video.duration) * 1000;
      time.textContent = `${playbackTime(video.currentTime)} / ${playbackTime(video.duration || 0)}`;
    });
    let seeking = false;
    seek.oninput = () => { seeking = true; };
    seek.onchange = () => {
      video.currentTime = (seek.value / 1000) * video.duration;
      seeking = false;
    };
    vol.oninput = () => { video.volume = vol.value; video.muted = false; };
    mute.onclick = () => { video.muted = !video.muted; mute.textContent = video.muted ? '🔇' : '🔊'; };
    speed.onchange = () => { video.playbackRate = Number(speed.value); };
    fs.onclick = () => document.fullscreenElement ? document.exitFullscreen() : shell.requestFullscreen();
    if (!document.fullscreenEnabled) fs.hidden = true;

    // Atajos de teclado
    shell.tabIndex = 0;
    shell.onkeydown = e => {
      if (e.target.matches('input, select')) return;
      const keys = {
        ' ': togglePlay, k: togglePlay,
        ArrowRight: () => video.currentTime += 10,
        ArrowLeft: () => video.currentTime -= 10,
        m: () => mute.click(), f: () => fs.click(),
      };
      if (keys[e.key]) { e.preventDefault(); keys[e.key](); }
    };

    // Ocultar controles tras 3 s sin actividad
    let timer;
    const wake = () => {
      shell.classList.add('active');
      clearTimeout(timer);
      timer = setTimeout(() => !video.paused && shell.classList.remove('active'), 3000);
    };
    shell.onpointermove = wake;
    shell.onpointerdown = wake;
    wake();
    return bar;
  }
  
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
  if (hasNext) button('Siguiente capítulo', container, next);
  stopVideo = () => {
    window.removeEventListener('pagehide', save);
    save();
    ready = false;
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
  const values = new FormData(login), submit = login.querySelector('button');
  submit.disabled = true;
  message('Conectando con Alpine…');
  try {
    setSession(await request('/auth/login', {
      method: 'POST', body: {
        username: values.get('username'), password: values.get('password'),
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
