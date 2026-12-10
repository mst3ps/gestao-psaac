import { APP_CONFIG } from './config.js';
import { getToken, logout } from './auth.js';

export async function apiRequest(payload) {
  const token = getToken();
  const body = { ...payload, token };

  const res = await fetch(APP_CONFIG.API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(body)
  });

  const data = await res.json();

  // Se o token expirou ou o utilizador deixou de estar autorizado
  if (data.status === 'unauthorized') {
    logout(true);
    throw new Error(data.message || 'Sessão expirada.');
  }

  return data;
}