import { apiBase } from './config.js';

export let session;
let refreshing;
const storageKey = `alpinefilm:refresh:${apiBase}`;

function storedToken() {
  try { return localStorage.getItem(storageKey); }
  catch { return null; }
}

export function setSession(value) {
  session = value;
  try {
    if (value) localStorage.setItem(storageKey, value.refreshToken);
    else localStorage.removeItem(storageKey);
  } catch { /* Playback can still work for the current visit. */ }
}

export function restoreSession(fallback) {
  if (!refreshing) {
    const current = session;
    const stored = storedToken();
    const refresh = async () => {
      if (session !== current) return session;
      const token = storedToken() ?? (stored ? null : fallback);
      if (!token) return;
      try {
        const next = await request('/auth/refresh', {
          method: 'POST', body: { refreshToken: token }, retry: false,
        });
        if (session === current && (!stored || storedToken() === token)) setSession(next);
        return session;
      } catch (error) {
        if (error.status === 401 && session === current && (!stored || storedToken() === token)) setSession(undefined);
        throw error;
      }
    };
    refreshing = (navigator.locks
      ? navigator.locks.request(storageKey, refresh)
      : refresh()).finally(() => { refreshing = undefined; });
  }
  return refreshing;
}

export function mediaUrl(path) {
  const url = new URL(path, apiBase);
  if (url.origin !== new URL(apiBase).origin || !url.pathname.startsWith('/api/v1/')) {
    throw new Error('La API devolvió una ruta de contenido inválida.');
  }
  return url.href;
}

export async function request(path, { method = 'GET', body, raw = false, retry = true, keepalive = false } = {}) {
  const credentials = session;
  let response;
  try {
    response = await fetch(mediaUrl('/api/v1' + path), {
      method, keepalive, redirect: 'error', signal: AbortSignal.timeout(20000),
      headers: {
        ...(credentials ? { Authorization: 'Bearer ' + credentials.accessToken } : {}),
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error('No se pudo llegar a Alpine. Comprueba Tailscale, HTTPS y el permiso de red del navegador.');
  }
  if (response.status === 401 && credentials && retry) {
    if (session === credentials) await restoreSession(credentials.refreshToken);
    if (!session) throw new Error('Vuelve a iniciar sesión.');
    return request(path, { method, body, raw, keepalive, retry: false });
  }
  if (!response.ok) {
    const payload = await response.json().catch(() => null);
    const error = new Error(payload?.error?.message ?? `Error HTTP ${response.status}`);
    error.status = response.status;
    throw error;
  }
  if (raw) return response;
  if (response.status === 204) return;
  const payload = await response.json();
  return payload.meta ? payload : payload.data;
}
