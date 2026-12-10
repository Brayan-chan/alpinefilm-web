const ICONS = {
  play: '<path d="M8 5v14l11-7z"/>',
  pause: '<path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/>',
  back10: '<path d="M12 5V1L7 6l5 5V7a6 6 0 1 1-6 6H4a8 8 0 1 0 8-8z"/><text x="12" y="16.2" font-size="7" font-weight="700" text-anchor="middle" fill="currentColor">10</text>',
  fwd10: '<path d="M12 5V1l5 5-5 5V7a6 6 0 1 0 6 6h2a8 8 0 1 1-8-8z"/><text x="12" y="16.2" font-size="7" font-weight="700" text-anchor="middle" fill="currentColor">10</text>',
  volHigh: '<path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3A4.5 4.5 0 0 0 14 7.97v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z"/>',
  volLow: '<path d="M18.5 12A4.5 4.5 0 0 0 16 7.97v8.05c1.48-.73 2.5-2.25 2.5-4.02zM5 9v6h4l5 5V4L9 9H5z"/>',
  volMute: '<path d="M16.5 12A4.5 4.5 0 0 0 14 7.97v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51A8.8 8.8 0 0 0 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06a8.99 8.99 0 0 0 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z"/>',
  next: '<path d="M6 18l8.5-6L6 6v12zM16 6v12h2V6h-2z"/>',
  fsEnter: '<path d="M7 14H5v5h5v-2H7v-3zm-2-4h2V7h3V5H5v5zm12 7h-3v2h5v-5h-2v3zM14 5v2h3v3h2V5h-5z"/>',
  fsExit: '<path d="M5 16h3v3h2v-5H5v2zm3-8H5v2h5V5H8v3zm6 11h2v-3h3v-2h-5v5zm2-11V5h-2v5h5V8h-3z"/>',
  speed: '<path d="M20.38 8.57l-1.23 1.85a8 8 0 0 1-.22 7.58H5.07A8 8 0 0 1 15.58 6.85l1.85-1.23A10 10 0 0 0 3.35 19a2 2 0 0 0 1.72 1h13.85a2 2 0 0 0 1.74-1 10 10 0 0 0-.27-10.44zM10.59 15.41a2 2 0 0 0 2.83 0l5.66-8.49-8.49 5.66a2 2 0 0 0 0 2.83z"/>',
};
const icon = name => `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="currentColor">${ICONS[name]}</svg>`;

function el(tag, className, parent, html) {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (html) e.innerHTML = html;
  parent?.append(e);
  return e;
}
function iconButton(label, name, parent, className = 'pbtn') {
  const b = el('button', className, parent, icon(name));
  b.type = 'button';
  b.setAttribute('aria-label', label);
  b.title = label;
  return b;
}
const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

export function formatTime(s) {
  if (!Number.isFinite(s) || s < 0) s = 0;
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = Math.floor(s % 60);
  const mm = h ? String(m).padStart(2, '0') : m;
  return `${h ? h + ':' : ''}${mm}:${String(sec).padStart(2, '0')}`;
}

export function createPlayer(container, { title = '', subtitle = '', onNext = null } = {}) {
  const ac = new AbortController();
  const { signal } = ac;

  const shell = el('div', 'player', container);
  shell.tabIndex = 0;
  const video = el('video', null, shell);
  video.controls = false;
  video.playsInline = true;
  video.preload = 'metadata';

  const spinner = el('div', 'spinner', shell);
  const center = iconButton('Reproducir', 'play', shell, 'pbtn center-play');

  const top = el('div', 'ui top', shell);
  const heading = el('div', 'ptitle', top);
  el('strong', null, heading).textContent = title;
  if (subtitle) el('span', null, heading).textContent = subtitle;

  const bottom = el('div', 'ui bottom', shell);
  const row = el('div', 'progress-row', bottom);
  const track = el('div', 'track', row);
  track.setAttribute('role', 'slider');
  track.setAttribute('aria-label', 'Progreso');
  track.setAttribute('aria-valuemin', '0');
  const buf = el('div', 'buf', track);
  const fill = el('div', 'fill', track);
  el('div', 'knob', fill);
  const tip = el('div', 'tip', track);
  const remaining = el('span', 'remaining', row, '0:00');

  const bar = el('div', 'bar', bottom);
  const left = el('div', 'group', bar);
  const mid = el('div', 'group grow', bar);
  const right = el('div', 'group', bar);

  const playBtn = iconButton('Reproducir', 'play', left);
  const back = iconButton('Retroceder 10 segundos', 'back10', left);
  const fwd = iconButton('Adelantar 10 segundos', 'fwd10', left);
  const volWrap = el('div', 'vol', left);
  const muteBtn = iconButton('Silenciar', 'volHigh', volWrap);
  const vol = el('input', 'vol-range', volWrap);
  Object.assign(vol, { type: 'range', min: 0, max: 1, step: 0.05, value: 1 });
  vol.setAttribute('aria-label', 'Volumen');

  el('div', 'bar-title', mid).textContent = [title, subtitle].filter(Boolean).join(' · ');

  if (onNext) iconButton('Siguiente episodio', 'next', right).onclick = () => onNext();
  const speedWrap = el('div', 'menu-wrap', right);
  const speedBtn = iconButton('Velocidad', 'speed', speedWrap);
  const menu = el('div', 'menu', speedWrap);
  menu.hidden = true;
  for (const r of [0.5, 0.75, 1, 1.25, 1.5, 2]) {
    const o = el('button', 'menu-item', menu);
    o.type = 'button';
    o.textContent = r === 1 ? 'Normal' : `${r}x`;
    o.dataset.rate = r;
    o.onclick = () => { video.playbackRate = r; syncMenu(); closeMenu(); };
  }
  const fsBtn = iconButton('Pantalla completa', 'fsEnter', right);

  const togglePlay = () => (video.paused ? video.play().catch(() => {}) : video.pause());
  playBtn.onclick = center.onclick = togglePlay;
  const seekBy = s => { if (video.duration) video.currentTime = clamp(video.currentTime + s, 0, video.duration); };
  back.onclick = () => seekBy(-10);
  fwd.onclick = () => seekBy(10);

  const setIcon = (btn, name, label) => {
    btn.innerHTML = icon(name);
    btn.setAttribute('aria-label', label);
    btn.title = label;
  };
  const syncPlay = () => {
    const paused = video.paused;
    setIcon(playBtn, paused ? 'play' : 'pause', paused ? 'Reproducir' : 'Pausar');
    center.hidden = !paused;
    shell.classList.toggle('paused', paused);
    show();
  };
  video.addEventListener('play', syncPlay, { signal });
  video.addEventListener('pause', syncPlay, { signal });
  video.addEventListener('ended', syncPlay, { signal });

  let scrubbing = false;
  const ratioAt = e => {
    const r = track.getBoundingClientRect();
    return clamp((e.clientX - r.left) / r.width, 0, 1);
  };
  const paint = ratio => {
    fill.style.width = `${ratio * 100}%`;
    remaining.textContent = `-${formatTime((video.duration || 0) * (1 - ratio))}`;
  };
  video.addEventListener('timeupdate', () => {
    if (scrubbing || !video.duration) return;
    paint(video.currentTime / video.duration);
    track.setAttribute('aria-valuenow', Math.floor(video.currentTime));
    track.setAttribute('aria-valuetext', formatTime(video.currentTime));
  }, { signal });
  video.addEventListener('loadedmetadata', () => {
    track.setAttribute('aria-valuemax', Math.floor(video.duration));
  }, { signal });
  video.addEventListener('progress', () => {
    const b = video.buffered;
    if (!video.duration || !b.length) return;
    let end = 0;
    for (let i = 0; i < b.length; i++) {
      if (b.start(i) <= video.currentTime + 0.5) end = Math.max(end, b.end(i));
    }
    buf.style.width = `${(end / video.duration) * 100}%`;
  }, { signal });

  track.addEventListener('pointerdown', e => {
    if (!video.duration) return;
    scrubbing = true;
    track.setPointerCapture(e.pointerId);
    paint(ratioAt(e));
  }, { signal });
  track.addEventListener('pointermove', e => {
    const ratio = ratioAt(e);
    tip.textContent = formatTime(ratio * (video.duration || 0));
    tip.style.left = `${ratio * 100}%`;
    if (scrubbing) paint(ratio);
  }, { signal });
  track.addEventListener('pointerup', e => {
    if (!scrubbing) return;
    scrubbing = false;
    video.currentTime = ratioAt(e) * video.duration;
  }, { signal });
  track.addEventListener('pointercancel', () => { scrubbing = false; }, { signal });

  const syncVol = () => {
    const v = video.muted ? 0 : video.volume;
    vol.value = v;
    vol.style.setProperty('--v', `${v * 100}%`);
    const name = v === 0 ? 'volMute' : v < 0.5 ? 'volLow' : 'volHigh';
    setIcon(muteBtn, name, v === 0 ? 'Activar sonido' : 'Silenciar');
  };
  vol.oninput = () => { video.volume = Number(vol.value); video.muted = video.volume === 0; };
  muteBtn.onclick = () => {
    video.muted = !video.muted;
    if (!video.muted && video.volume === 0) video.volume = 0.5;
  };
  video.addEventListener('volumechange', syncVol, { signal });
  syncVol();

  function syncMenu() {
    for (const item of menu.children) item.classList.toggle('on', Number(item.dataset.rate) === video.playbackRate);
  }
  function closeMenu() {
    menu.hidden = true;
    speedBtn.setAttribute('aria-expanded', 'false');
    show();
  }
  speedBtn.onclick = () => {
    menu.hidden = !menu.hidden;
    speedBtn.setAttribute('aria-expanded', String(!menu.hidden));
    show();
  };
  syncMenu();
  shell.addEventListener('pointerdown', e => {
    if (!menu.hidden && !e.target.closest('.menu-wrap')) closeMenu();
  }, { signal });

  const isFs = () => document.fullscreenElement === shell;
  const toggleFs = () => {
    if (isFs()) return document.exitFullscreen();
    if (shell.requestFullscreen) return shell.requestFullscreen().catch(() => {});
    video.webkitEnterFullscreen?.();
  };
  fsBtn.onclick = toggleFs;
  document.addEventListener('fullscreenchange', () => {
    setIcon(fsBtn, isFs() ? 'fsExit' : 'fsEnter', isFs() ? 'Salir de pantalla completa' : 'Pantalla completa');
    shell.classList.toggle('is-fs', isFs());
  }, { signal });

  let lastType = 'mouse';
  video.addEventListener('pointerdown', e => { lastType = e.pointerType; }, { signal });
  video.addEventListener('click', () => {
    if (lastType === 'touch') {
      if (shell.classList.contains('idle') || video.paused) show();
      else shell.classList.add('idle');
    } else togglePlay();
  }, { signal });
  video.addEventListener('dblclick', () => { if (lastType !== 'touch') toggleFs(); }, { signal });

  video.addEventListener('waiting', () => shell.classList.add('loading'), { signal });
  for (const ev of ['playing', 'canplay', 'pause', 'error']) {
    video.addEventListener(ev, () => shell.classList.remove('loading'), { signal });
  }

  let timer, overUI = false;
  function show() {
    shell.classList.remove('idle');
    clearTimeout(timer);
    if (video.paused || overUI || !menu.hidden || scrubbing) return;
    timer = setTimeout(() => shell.classList.add('idle'), 3000);
  }
  shell.addEventListener('pointermove', e => { if (e.pointerType !== 'touch') show(); }, { signal });
  shell.addEventListener('pointerleave', () => {
    overUI = false;
    if (!video.paused) {
      clearTimeout(timer);
      timer = setTimeout(() => shell.classList.add('idle'), 600);
    }
  }, { signal });
  for (const zone of [top, bottom]) {
    zone.addEventListener('pointerenter', () => { overUI = true; show(); }, { signal });
    zone.addEventListener('pointerleave', () => { overUI = false; show(); }, { signal });
  }

  shell.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target.closest('.menu')) return;
    if (e.target.tagName === 'BUTTON' && (e.key === ' ' || e.key === 'Enter')) return;
    const actions = {
      ' ': togglePlay, k: togglePlay,
      j: () => seekBy(-10), l: () => seekBy(10),
      ArrowLeft: () => seekBy(-5), ArrowRight: () => seekBy(5),
      ArrowUp: () => { video.muted = false; video.volume = clamp(video.volume + 0.05, 0, 1); },
      ArrowDown: () => { video.volume = clamp(video.volume - 0.05, 0, 1); },
      m: () => muteBtn.click(), f: toggleFs,
    };
    const act = actions[e.key];
    if (!act) return;
    e.preventDefault();
    act();
    show();
  }, { signal });

  if ('mediaSession' in navigator) {
    navigator.mediaSession.metadata = new MediaMetadata({ title, artist: subtitle || 'AlpineFilm' });
    navigator.mediaSession.setActionHandler('play', () => video.play());
    navigator.mediaSession.setActionHandler('pause', () => video.pause());
    navigator.mediaSession.setActionHandler('seekbackward', () => seekBy(-10));
    navigator.mediaSession.setActionHandler('seekforward', () => seekBy(10));
    navigator.mediaSession.setActionHandler('nexttrack', onNext ? () => onNext() : null);
  }

  syncPlay();
  shell.focus({ preventScroll: true });

  return {
    video,
    destroy() {
      ac.abort();
      clearTimeout(timer);
      if (isFs()) document.exitFullscreen().catch(() => {});
      if ('mediaSession' in navigator) {
        navigator.mediaSession.metadata = null;
        for (const a of ['play', 'pause', 'seekbackward', 'seekforward', 'nexttrack']) {
          navigator.mediaSession.setActionHandler(a, null);
        }
      }
    },
  };
}