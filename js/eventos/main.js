// js/eventos/main.js
// Arranque e orquestração do módulo Eventos: guarda de sessão, carregamento de dados,
// listas dos formulários, filtros do topo e Smart Polling.
import { setupFotografiaListeners } from './fotografia.js';
import { apiRequest } from '../core/api.js';
import { requireAuth, getStoredUser, logout } from '../core/auth.js';
import {
  mostrarToast,
  fecharModal,
  setupGlobalDropdownClose,
  toggleDropdown,
  renderizarChips,
  toggleChips
} from '../core/ui.js';
import { state, obterListaEscaloesUnica } from './state.js';
import { inicializarCalendario, aplicarFiltrosCalendario } from './calendar.js';
import {
  setupModalsListeners,
  abrirModalNovoEvento,
  abrirModalEditarEvento,
  atualizarPrevisaoRec
} from './modals.js';
import { setupExportListeners } from './export.js';

const POLL_INTERVAL_MS = 60000;

let ultimaAssinatura = '';
let aCarregar = false;
let pollingTimer = null;

const $ = (id) => document.getElementById(id);

// ================= LISTAS DOS FORMULÁRIOS =================
function preencherSelect(id, valores) {
  const sel = $(id);
  if (!sel) return;
  const atual = sel.value;
  sel.innerHTML = '';
  valores.forEach(v => {
    const opt = document.createElement('option');
    opt.value = v;
    opt.textContent = v;
    sel.appendChild(opt);
  });
  if (atual && valores.includes(atual)) sel.value = atual;
}

function preencherDatalist(id, valores) {
  const dl = $(id);
  if (!dl) return;
  dl.innerHTML = '';
  valores.forEach(v => {
    const opt = document.createElement('option');
    opt.value = v;
    dl.appendChild(opt);
  });
}

function construirChipsRecorrencia() {
  const box = $('recEscaloesChips');
  if (!box) return;
  const marcados = new Set(Array.from(box.querySelectorAll('input:checked')).map(c => c.value));
  renderizarChips('recEscaloesChips', state.dbLists['Escalões'] || [], false, atualizarPrevisaoRec);
  box.querySelectorAll('input').forEach(cb => {
    if (marcados.has(cb.value)) {
      cb.checked = true;
      cb.parentElement.classList.add('active');
    }
  });
}

function popularListas() {
  const L = state.dbLists;
  preencherSelect('evTipo', L['Tipo de Evento'] || []);
  preencherSelect('evEstado', L['Estado de Evento'] || []);
  preencherSelect('evPoliciamento', L['Pedido Policiamento'] || []);
  preencherSelect('evNotificado', L['Notificado'] || []);

  preencherDatalist('dlEscaloes', obterListaEscaloesUnica());
  preencherDatalist('dlLocais', L['Local'] || []);
  preencherDatalist('dlCompeticoes', L['Competição'] || []);
  preencherDatalist('dlEmailPedido', L['Email Pedido'] || []);
  preencherDatalist('dlEmailConfirmacao', L['Email Confirmação'] || []);

  const chaveFoto = Object.keys(L).find(k =>
    k.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').startsWith('fotograf')
  );
  preencherDatalist('dlFotografos', chaveFoto ? L[chaveFoto] : []);

  construirChipsRecorrencia();
}

// ================= FILTROS DO TOPO (MULTI-DROPDOWNS) =================
function atualizarLabelFiltro(labelId, selecionados, textoTodos) {
  const el = $(labelId);
  if (!el) return;
  if (selecionados.length === 0) el.textContent = textoTodos;
  else if (selecionados.length === 1) el.textContent = selecionados[0];
  else el.textContent = `${selecionados.length} selecionados`;
}

function construirMenuFiltro({ menuId, labelId, valores, chaveEstado, textoTodos }) {
  const menu = $(menuId);
  if (!menu) return;

  state[chaveEstado] = state[chaveEstado].filter(v => valores.includes(v));
  menu.innerHTML = '';

  valores.forEach(v => {
    const label = document.createElement('label');
    label.className = 'multi-option';
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.value = v;
    cb.checked = state[chaveEstado].includes(v);
    const span = document.createElement('span');
    span.textContent = v;
    label.append(cb, span);

    cb.addEventListener('change', () => {
      state[chaveEstado] = Array.from(menu.querySelectorAll('input:checked')).map(c => c.value);
      atualizarLabelFiltro(labelId, state[chaveEstado], textoTodos);
      aplicarFiltrosCalendario();
    });
    menu.appendChild(label);
  });

  atualizarLabelFiltro(labelId, state[chaveEstado], textoTodos);
}

function construirFiltros() {
  construirMenuFiltro({
    menuId: 'menuFiltroEscaloes',
    labelId: 'lblFiltroEscaloes',
    valores: obterListaEscaloesUnica(),
    chaveEstado: 'selectedEscaloes',
    textoTodos: 'Todos os Escalões'
  });
  construirMenuFiltro({
    menuId: 'menuFiltroTipos',
    labelId: 'lblFiltroTipos',
    valores: state.dbLists['Tipo de Evento'] || [],
    chaveEstado: 'selectedTipos',
    textoTodos: 'Todos os Tipos'
  });
}

function setupDropdowns() {
  setupGlobalDropdownClose();
  document.querySelectorAll('.multi-btn').forEach(btn => {
    btn.addEventListener('click', () => toggleDropdown(btn.dataset.dd));
  });
}

// ================= CARREGAMENTO DE DADOS =================
function gerarAssinatura(resp) {
  const eventos = (resp.events || []).map(e => `${e.id}|${e.ultimaModificacao || ''}`).join(';');
  return `${eventos}#${JSON.stringify(resp.dbLists || {})}#${JSON.stringify(resp.colorRules || {})}`;
}

async function carregarDados({ silencioso = false } = {}) {
  if (aCarregar) return false;
  aCarregar = true;
  try {
    let resp;
    try {
      resp = await apiRequest({ modulo: 'EVENTOS', action: 'getData' });
    } catch (err) {
      console.error(err);
      if (!silencioso) mostrarToast('Erro de ligação ao servidor: ' + err.message);
      return false;
    }
    if (resp.status !== 'success') {
      if (!silencioso) mostrarToast('Erro ao carregar dados: ' + (resp.message || 'desconhecido'));
      return false;
    }

    const assinatura = gerarAssinatura(resp);
    if (silencioso && assinatura === ultimaAssinatura) return true;
    ultimaAssinatura = assinatura;

    state.allEvents = resp.events || [];
    state.dbLists = resp.dbLists || {};
    state.colorRules = {
      escaloes: resp.colorRules?.escaloes || {},
      tipos: resp.colorRules?.tipos || {}
    };

    popularListas();
    construirFiltros();
    if (state.calendar) aplicarFiltrosCalendario();
    if (silencioso) mostrarToast('Agenda sincronizada.');
    return true;
  } finally {
    aCarregar = false;
  }
}

// ================= SMART POLLING =================
function iniciarSmartPolling() {
  const tentar = async () => {
    if (document.visibilityState !== 'visible' || state.isModalOpen) return;
    await carregarDados({ silencioso: true });
  };
  clearInterval(pollingTimer);
  pollingTimer = setInterval(tentar, POLL_INTERVAL_MS);
  document.addEventListener('visibilitychange', tentar);
}

// ================= ARRANQUE =================
function setupListenersGerais() {
  $('btnNovoEvento')?.addEventListener('click', () => abrirModalNovoEvento());

  $('btnSyncDados')?.addEventListener('click', async () => {
    const btn = $('btnSyncDados');
    btn.disabled = true;
    const ok = await carregarDados();
    btn.disabled = false;
    if (ok) mostrarToast('Dados sincronizados com o Google Sheets.');
  });

  $('btnLogout')?.addEventListener('click', () => logout(true));

  document.querySelectorAll('[data-close-modal]').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.closeModal;
      fecharModal(id);
      if (id === 'modalEvento' || id === 'modalDefinicoes') state.isModalOpen = false;
    });
  });

  $('btnRecChipsTodos')?.addEventListener('click', () => toggleChips('recEscaloesChips', true, atualizarPrevisaoRec));
  $('btnRecChipsLimpar')?.addEventListener('click', () => toggleChips('recEscaloesChips', false, atualizarPrevisaoRec));
}

async function init() {
  if (!requireAuth()) return;

  const user = getStoredUser();
  const userEl = $('userEmailDisplay');
  if (userEl) userEl.textContent = user?.email || user?.user?.email || '';

  setupDropdowns();
  setupListenersGerais();
  setupModalsListeners({ onFullReload: () => carregarDados() });
  setupExportListeners();
  setupFotografiaListeners();

  await carregarDados();

  inicializarCalendario({
    onSelectSlot: (data, hIni, hFim) => abrirModalNovoEvento(data, hIni, hFim),
    onClickEvent: (ev) => abrirModalEditarEvento(ev),
    onConflictReload: () => carregarDados()
  });

  iniciarSmartPolling();
}

init();