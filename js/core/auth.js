import { APP_CONFIG } from './config.js';

export function getToken() {
  return sessionStorage.getItem(APP_CONFIG.STORAGE_TOKEN_KEY) || null;
}

export function setToken(token) {
  sessionStorage.setItem(APP_CONFIG.STORAGE_TOKEN_KEY, token);
}

export function getStoredUser() {
  try {
    const raw = sessionStorage.getItem(APP_CONFIG.STORAGE_USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setStoredUser(profile) {
  sessionStorage.setItem(APP_CONFIG.STORAGE_USER_KEY, JSON.stringify(profile));
}

export function logout(redirectToPortal = true) {
  sessionStorage.removeItem(APP_CONFIG.STORAGE_TOKEN_KEY);
  sessionStorage.removeItem(APP_CONFIG.STORAGE_USER_KEY);
  if (redirectToPortal) {
    window.location.href = 'index.html';
  } else {
    window.location.reload();
  }
}

// Guarda de rota para páginas de módulos (ex.: eventos.html)
export function requireAuth() {
  const token = getToken();
  if (!token) {
    window.location.href = 'index.html';
    return null;
  }
  return token;
}