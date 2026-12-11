import { MODULES_REGISTRY, APP_CONFIG } from '../core/config.js';
import { getToken, setToken, getStoredUser, setStoredUser, logout } from '../core/auth.js';
import { apiRequest } from '../core/api.js';

function onGoogleCredential(response) {
  if (!response || !response.credential) return;
  setToken(response.credential);
  validarEIniciarHub({ silencioso: false });
}

// Mantém compatibilidade caso algo invoque globalmente
window.handleCredentialResponse = onGoogleCredential;

let gsiInitialized = false;

function inicializarGsi() {
  if (!window.google?.accounts?.id) return false;

  if (!gsiInitialized) {
    gsiInitialized = true;
    window.google.accounts.id.initialize({
      client_id: APP_CONFIG.CLIENT_ID,
      callback: onGoogleCredential
    });
  }

  const btnContainer = document.querySelector('.g_id_signin');
  if (btnContainer && btnContainer.childElementCount === 0) {
    window.google.accounts.id.renderButton(btnContainer, {
      type: 'standard',
      shape: 'rectangular',
      theme: 'outline',
      text: 'signin_with',
      size: 'large',
      logo_alignment: 'left'
    });
  }

  return true;
}

window.addEventListener('DOMContentLoaded', () => {
  document.getElementById('btnHubLogout')?.addEventListener('click', () => logout(false));

  if (!inicializarGsi()) {
    const timer = setInterval(() => {
      if (inicializarGsi()) clearInterval(timer);
    }, 100);
    setTimeout(() => clearInterval(timer), 8000);
  }

  const token = getToken();
  if (token) {
    const cached = getStoredUser();
    if (cached && typeof cached.email === 'string' && cached.email) {
      mostrarHub(cached);
      validarEIniciarHub({ silencioso: true });
    } else {
      validarEIniciarHub({ silencioso: false });
    }
  }
});

function mostrarHub(profile) {
  document.getElementById('hubUserEmail').textContent = profile.email;
  document.getElementById('hubWelcomeTitle').textContent = `Olá, ${profile.nome}`;
  document.getElementById('loginScreen').classList.add('hidden');
  document.getElementById('hubScreen').classList.remove('hidden');
  renderizarModulos(profile);
}

async function validarEIniciarHub({ silencioso = false } = {}) {
  const errBox = document.getElementById('loginError');
  errBox.classList.add('hidden');

  try {
    const data = await apiRequest({ modulo: 'CORE', action: 'getUserProfile' });

    if (data.status !== 'success') {
      sessionStorage.clear();
      document.getElementById('hubScreen').classList.add('hidden');
      document.getElementById('loginScreen').classList.remove('hidden');
      errBox.textContent = data.message || 'Utilizador não autorizado.';
      errBox.classList.remove('hidden');
      return;
    }

    const u = typeof data.user === 'object' && data.user !== null ? data.user : {};
    const email = u.email || (typeof data.user === 'string' ? data.user : '');
    const nome = u.nome || data.nome || email.split('@')[0];
    const role = u.role || data.role || 'EDITOR';
    const modulos = u.perms?.modulos || data.modulos || ['*'];

    const profile = {
      email,
      nome,
      role,
      modulos,
      perms: u.perms || null
    };
    setStoredUser(profile);
    mostrarHub(profile);
  } catch (err) {
    if (!silencioso) {
      errBox.textContent = 'Erro de ligação ao servidor: ' + err.message;
      errBox.classList.remove('hidden');
    }
  }
}

function renderizarModulos(profile) {
  const grid = document.getElementById('modulesGrid');
  grid.innerHTML = '';

  const allowed = (profile.modulos || ['*']).map(m => m.toLowerCase());

  MODULES_REGISTRY.forEach(mod => {
    const hasAccess = allowed.includes('*') || allowed.includes(mod.id.toLowerCase());
    if (!hasAccess) return;

    const isAtivo = mod.status === 'ATIVO';
    const card = document.createElement(isAtivo ? 'a' : 'div');
    card.className = `module-card ${isAtivo ? 'active-module' : 'coming-soon'}`;
    if (isAtivo) card.href = mod.url;

    card.innerHTML = `
      <div>
        <div class="module-card-top">
          <div class="module-icon">${mod.icon}</div>
          <span class="module-status-badge ${isAtivo ? 'badge-ready' : 'badge-soon'}">
            ${isAtivo ? 'Disponível' : 'Em Breve'}
          </span>
        </div>
        <h3 style="margin-top:14px;">${mod.title}</h3>
        <p>${mod.description}</p>
      </div>
      <div class="module-card-footer">
        <span>${isAtivo ? 'Abrir ferramenta' : 'Previsto nas próximas fases'}</span>
        <span>${isAtivo ? '→' : '🔒'}</span>
      </div>
    `;

    grid.appendChild(card);
  });
}
