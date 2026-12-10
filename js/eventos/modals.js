import { apiRequest } from '../core/api.js';
import { mostrarToast, abrirModal, fecharModal } from '../core/ui.js';
import { state, obterListaEscaloesUnica, obterEstiloTag, formatarDataLocal } from './state.js';
import { aplicarFiltrosCalendario } from './calendar.js';

export function setupModalsListeners({ onFullReload }) {
  // Tabs de origem (Treinos e Jogos | Direção | Outros Assuntos)
  document.querySelectorAll('.source-tab').forEach(btn => {
    btn.addEventListener('click', () => mudarDestinoEvento(btn.dataset.src));
  });

  // Paleta de cores individual
  document.querySelectorAll('#evColorPalette .color-swatch').forEach(btn => {
    btn.addEventListener('click', () => selecionarCor(btn));
  });

  // Atualização em tempo real do código de fotografia
  ['evData', 'evEscalao', 'evVisitado', 'evVisitante', 'evFotografo'].forEach(id => {
    document.getElementById(id)?.addEventListener('input', atualizarCodigoFotografiaPreview);
    document.getElementById(id)?.addEventListener('change', atualizarCodigoFotografiaPreview);
  });

  document.getElementById('btnCopiarCodigoFoto')?.addEventListener('click', () => {
    const val = document.getElementById('evCodigoFotografia')?.value.trim();
    if (!val) {
      mostrarToast('Preenche o fotógrafo e os dados do jogo primeiro.');
      return;
    }
    navigator.clipboard.writeText(val).then(() => {
      mostrarToast('Código copiado: ' + val);
    });
  });

  // Recorrência
  document.getElementById('evData')?.addEventListener('change', atualizarPrevisaoRec);
  document.getElementById('chkRepetirEvento')?.addEventListener('change', togglePainelRecorrencia);
  document.getElementById('recDataFim')?.addEventListener('change', atualizarPrevisaoRec);
  document.getElementById('recModoEscaloes')?.addEventListener('change', atualizarPrevisaoRec);

  document.querySelectorAll('.dia-pill').forEach(btn => {
    btn.addEventListener('click', () => {
      btn.classList.toggle('active');
      atualizarPrevisaoRec();
    });
  });

  // Histórico contextual de logs
  document.getElementById('btnVerHistoricoEvento')?.addEventListener('click', carregarHistoricoEvento);

  // Apagar evento
  document.getElementById('btnApagarEvento')?.addEventListener('click', confirmarApagarEvento);

  // Submissão do formulário de evento
  document.getElementById('formEvento')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    await submeterFormularioEvento(onFullReload);
  });

  // Definições de cores
  document.getElementById('btnAbrirDefinicoes')?.addEventListener('click', abrirModalDefinicoes);
  document.getElementById('btnReporCores')?.addEventListener('click', reporCoresPadrao);
  document.getElementById('btnGuardarCores')?.addEventListener('click', guardarDefinicoesCores);
}

// ================= CÓDIGO DE FOTOGRAFIA =================
export function obterSiglaEscalao(escalao) {
  const norm = String(escalao || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  if (!norm) return 'GERAL';
  if (norm.includes('senior')) return 'SEN';
  if (norm.includes('junior') || norm.includes('sub19') || norm.includes('sub-19') || norm === 's19') return 'S19';
  if (norm.includes('juveni') || norm.includes('sub17') || norm.includes('sub-17') || norm === 's17') return 'S17';
  if (norm.includes('iniciado') || norm.includes('sub15') || norm.includes('sub-15') || norm === 's15') return 'S15';
  if (norm.includes('infanti') || norm.includes('sub13') || norm.includes('sub-13') || norm === 's13') return 'S13';
  if (norm.includes('benjamin') || norm.includes('sub11') || norm.includes('sub-11') || norm === 's11') return 'S11';
  if (norm.includes('traquina') || norm.includes('sub9') || norm.includes('sub-9') || norm === 's9') return 'S9';
  if (norm.includes('petiz') || norm.includes('sub7') || norm.includes('sub-7') || norm === 's7') return 'S7';

  return String(escalao).trim().toUpperCase();
}

export function gerarCodigoFotografia({ data, escalao, visitado, visitante, fotografo }) {
  const fotoRaw = String(fotografo || '').trim();
  if (!fotoRaw) return '';

  const handle = fotoRaw.startsWith('@') ? fotoRaw : `@${fotoRaw}`;
  const dataFmt = data ? data.replace(/-/g, '.') : 'AAAA.MM.DD';
  const sigla = obterSiglaEscalao(escalao);
  const vis = String(visitado || 'PSAAC').trim().toUpperCase();
  const adv = String(visitante || 'ADVERSARIO').trim().toUpperCase();

  return `[${dataFmt}-${sigla}] ${vis} x ${adv} (${handle})`;
}

function atualizarCodigoFotografiaPreview() {
  const inpCodigo = document.getElementById('evCodigoFotografia');
  if (!inpCodigo) return;

  const codigo = gerarCodigoFotografia({
    data: document.getElementById('evData')?.value,
    escalao: document.getElementById('evEscalao')?.value,
    visitado: document.getElementById('evVisitado')?.value,
    visitante: document.getElementById('evVisitante')?.value,
    fotografo: document.getElementById('evFotografo')?.value
  });

  inpCodigo.value = codigo;
}

// ================= DESTINO E PALETA =================
export function mudarDestinoEvento(source) {
  document.getElementById('evSource').value = source;
  document.querySelectorAll('.source-tab').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.src === source);
  });

  const isDesporto = source === 'DESPORTO';
  document.querySelectorAll('.field-desporto').forEach(el => el.classList.toggle('hidden', !isDesporto));
  document.getElementById('secDesporto').classList.toggle('hidden', !isDesporto);

  const escInput = document.getElementById('evEscalao');
  if (source === 'DIRECAO') {
    escInput.value = 'Direção';
    escInput.readOnly = true;
  } else if (source === 'OUTROS') {
    escInput.value = 'Outros Assuntos';
    escInput.readOnly = true;
  } else {
    if (escInput.value === 'Direção' || escInput.value === 'Outros Assuntos') escInput.value = '';
    escInput.readOnly = false;
  }

  atualizarPrevisaoRec();
  atualizarCodigoFotografiaPreview();
}

function selecionarCor(btnEl) {
  document.querySelectorAll('#evColorPalette .color-swatch').forEach(b => b.classList.remove('active'));
  btnEl.classList.add('active');
  document.getElementById('evCor').value = btnEl.dataset.color || '';
}

function aplicarCorNaPaleta(colorVal) {
  document.getElementById('evCor').value = colorVal || '';
  const swatches = document.querySelectorAll('#evColorPalette .color-swatch');
  let matched = false;
  swatches.forEach(b => {
    if ((b.dataset.color || '') === (colorVal || '')) {
      b.classList.add('active');
      matched = true;
    } else {
      b.classList.remove('active');
    }
  });
  if (!matched && swatches[0]) swatches[0].classList.add('active');
}

// ================= ABRIR MODAIS (NOVO / EDITAR) =================
export function abrirModalNovoEvento(data = '', horaInicio = '19:00', horaFim = '20:30') {
  state.isModalOpen = true;
  document.getElementById('modalEventoTitulo').textContent = '+ Novo Evento';
  document.getElementById('formEvento').reset();
  document.getElementById('evId').value = '';
  document.getElementById('evExpectedLastMod').value = '';
  document.getElementById('sourceSelectorBox').classList.remove('hidden');
  mudarDestinoEvento('DESPORTO');

  const hojeStr = data || formatarDataLocal(new Date());
  document.getElementById('evData').value = hojeStr;
  document.getElementById('evHoraInicio').value = horaInicio;
  document.getElementById('evHoraFim').value = horaFim;
  document.getElementById('evVisitado').value = 'PSAAC';
  document.getElementById('evPoliciamento').value = 'NA';
  document.getElementById('evEstado').value = 'Planeado';
  document.getElementById('evNotificado').value = 'NA';
  if (document.getElementById('evFotografo')) document.getElementById('evFotografo').value = '';
  if (document.getElementById('evCodigoFotografia')) document.getElementById('evCodigoFotografia').value = '';
  if (document.getElementById('chkPagamentoFotografo')) document.getElementById('chkPagamentoFotografo').checked = false;
  aplicarCorNaPaleta('');

  document.getElementById('boxRecorrenciaIntegrada').classList.remove('hidden');
  document.getElementById('chkRepetirEvento').checked = false;
  document.getElementById('painelRecorrencia').classList.add('hidden');
  const daqui4Sem = new Date(hojeStr + 'T00:00:00');
  daqui4Sem.setDate(daqui4Sem.getDate() + 28);
  document.getElementById('recDataFim').value = formatarDataLocal(daqui4Sem);

  document.getElementById('evMetaInfo').textContent = '';
  document.getElementById('btnVerHistoricoEvento').classList.add('hidden');
  document.getElementById('evAuditBox').classList.add('hidden');
  document.getElementById('btnApagarEvento').classList.add('hidden');
  abrirModal('modalEvento');
}

export function abrirModalEditarEvento(ev) {
  state.isModalOpen = true;
  document.getElementById('modalEventoTitulo').textContent = '✏️ Editar Evento';
  document.getElementById('formEvento').reset();
  document.getElementById('evId').value = ev.id || '';
  document.getElementById('evExpectedLastMod').value = ev.ultimaModificacao || '';
  document.getElementById('sourceSelectorBox').classList.add('hidden');
  document.getElementById('boxRecorrenciaIntegrada').classList.add('hidden');

  const src = ev.source || 'DESPORTO';
  mudarDestinoEvento(src);

  document.getElementById('evTipo').value = ev.tipo || '';
  document.getElementById('evEscalao').value = ev.escalao || '';
  document.getElementById('evData').value = ev.data || '';
  document.getElementById('evHoraInicio').value = ev.horaInicio || '';
  document.getElementById('evHoraFim').value = ev.horaFim || '';
  document.getElementById('evLocal').value = ev.local || '';
  document.getElementById('evObservacao').value = ev.observacao || '';
  aplicarCorNaPaleta(ev.cor || '');

  if (src === 'DESPORTO') {
    document.getElementById('evEstado').value = ev.estado || 'Planeado';
    document.getElementById('evCompeticao').value = ev.competicao || '';
    document.getElementById('evJornada').value = ev.jornada || '';
    document.getElementById('evCodigoJogo').value = ev.codigoJogo || '';
    document.getElementById('evVisitado').value = ev.visitado || '';
    document.getElementById('evVisitante').value = ev.visitante || '';
    document.getElementById('evPoliciamento').value = ev.policiamento || 'NA';
    document.getElementById('evNotificado').value = ev.notificado || 'NA';
    document.getElementById('evEmailPedido').value = ev.emailPedido || '';
    document.getElementById('evEmailConfirmacao').value = ev.emailConfirmacao || '';

    if (document.getElementById('evFotografo')) {
      document.getElementById('evFotografo').value = ev.fotografo || '';
    }
    if (document.getElementById('chkPagamentoFotografo')) {
      document.getElementById('chkPagamentoFotografo').checked = Boolean(ev.pagamentoFotografo);
    }
    atualizarCodigoFotografiaPreview();
    if (ev.codigoFotografia && !document.getElementById('evCodigoFotografia').value) {
      document.getElementById('evCodigoFotografia').value = ev.codigoFotografia;
    }
  }

  document.getElementById('evMetaInfo').textContent = ev.ultimaModificacao ? `Última modificação: ${ev.ultimaModificacao}` : '';
  document.getElementById('btnVerHistoricoEvento').classList.remove('hidden');
  document.getElementById('evAuditBox').classList.add('hidden');
  document.getElementById('evAuditBox').innerHTML = '';
  document.getElementById('btnApagarEvento').classList.remove('hidden');
  abrirModal('modalEvento');
}

// ================= RECORRÊNCIA =================
function togglePainelRecorrencia() {
  const checked = document.getElementById('chkRepetirEvento').checked;
  document.getElementById('painelRecorrencia').classList.toggle('hidden', !checked);
  if (checked) {
    const escAtual = document.getElementById('evEscalao').value.trim();
    if (escAtual) {
      document.querySelectorAll('#recEscaloesChips input').forEach(cb => {
        if (cb.value.toLowerCase() === escAtual.toLowerCase()) {
          cb.checked = true;
          cb.parentElement.classList.add('active');
        }
      });
    }
    atualizarPrevisaoRec();
  }
}

export function atualizarPrevisaoRec() {
  if (!document.getElementById('chkRepetirEvento')?.checked) return;

  const iniStr = document.getElementById('evData').value;
  const fimStr = document.getElementById('recDataFim').value;
  const dias = Array.from(document.querySelectorAll('.dia-pill.active')).map(b => Number(b.dataset.dia));
  const box = document.getElementById('recResumo');

  if (!iniStr || !fimStr || dias.length === 0) {
    box.textContent = 'Defina a data de fim e os dias da semana.';
    return;
  }

  let cur = new Date(iniStr + 'T00:00:00');
  const end = new Date(fimStr + 'T00:00:00');
  let countDias = 0;
  while (cur <= end) {
    if (dias.includes(cur.getDay())) countDias++;
    cur.setDate(cur.getDate() + 1);
  }

  const isDesporto = document.getElementById('evSource').value === 'DESPORTO';
  const escaloes = Array.from(document.querySelectorAll('#recEscaloesChips input:checked')).map(c => c.value);
  const separado = document.getElementById('recModoEscaloes').value === 'separados';

  const total = (isDesporto && separado && escaloes.length > 0) ? countDias * escaloes.length : countDias;
  box.textContent = `Serão criados ${total} registos na folha correspondente.`;
}

// ================= SUBMISSÃO & BLOQUEIO OTIMISTA =================
async function submeterFormularioEvento(onFullReload, forceOverwrite = false) {
  const btn = document.getElementById('btnGuardarEvento');
  btn.disabled = true;
  btn.textContent = 'A guardar...';

  const src = document.getElementById('evSource').value;
  const evObj = {
    id: document.getElementById('evId').value,
    source: src,
    tipo: document.getElementById('evTipo').value,
    escalao: document.getElementById('evEscalao').value,
    data: document.getElementById('evData').value,
    horaInicio: document.getElementById('evHoraInicio').value,
    horaFim: document.getElementById('evHoraFim').value,
    local: document.getElementById('evLocal').value,
    cor: document.getElementById('evCor').value,
    observacao: document.getElementById('evObservacao').value
  };

  if (src === 'DESPORTO') {
    evObj.estado = document.getElementById('evEstado').value;
    evObj.competicao = document.getElementById('evCompeticao').value;
    evObj.jornada = document.getElementById('evJornada').value;
    evObj.codigoJogo = document.getElementById('evCodigoJogo').value;
    evObj.visitado = document.getElementById('evVisitado').value;
    evObj.visitante = document.getElementById('evVisitante').value;
    evObj.policiamento = document.getElementById('evPoliciamento').value;
    evObj.notificado = document.getElementById('evNotificado').value;
    evObj.emailPedido = document.getElementById('evEmailPedido').value;
    evObj.emailConfirmacao = document.getElementById('evEmailConfirmacao').value;

    const fotoRaw = (document.getElementById('evFotografo')?.value || '').trim();
    evObj.fotografo = fotoRaw ? (fotoRaw.startsWith('@') ? fotoRaw : `@${fotoRaw}`) : '';
    evObj.codigoFotografia = evObj.fotografo ? gerarCodigoFotografia(evObj) : '';
    evObj.pagamentoFotografo = Boolean(document.getElementById('chkPagamentoFotografo')?.checked);
  }

  const isRecorrente = !evObj.id && document.getElementById('chkRepetirEvento').checked;

  if (isRecorrente) {
    const recurrence = {
      dataFim: document.getElementById('recDataFim').value,
      diasSemana: Array.from(document.querySelectorAll('.dia-pill.active')).map(b => b.dataset.dia),
      escaloes: Array.from(document.querySelectorAll('#recEscaloesChips input:checked')).map(c => c.value),
      modoSeparado: document.getElementById('recModoEscaloes').value === 'separados'
    };
    const resp = await apiRequest({ modulo: 'EVENTOS', action: 'saveRecurringBatch', event: evObj, recurrence });
    btn.disabled = false;
    btn.textContent = 'Guardar Evento';

    if (resp.status === 'success') {
      state.isModalOpen = false;
      fecharModal('modalEvento');
      mostrarToast(`${resp.result.total} eventos criados! A atualizar...`);
      await onFullReload();
    } else {
      alert(resp.result?.mensagem || resp.message);
    }
    return;
  }

  const expectedLastMod = forceOverwrite ? '' : document.getElementById('evExpectedLastMod').value;
  const resp = await apiRequest({
    modulo: 'EVENTOS',
    action: 'saveEvent',
    event: evObj,
    expectedLastMod
  });

  btn.disabled = false;
  btn.textContent = 'Guardar Evento';

  if (resp.status === 'success') {
    const idx = state.allEvents.findIndex(item => item.id === resp.event.id);
    if (idx !== -1) state.allEvents[idx] = resp.event;
    else state.allEvents.push(resp.event);

    // Atualiza datalist local de fotógrafos caso tenha sido adicionado um novo
    if (resp.event.fotografo) {
      const chaveFoto = Object.keys(state.dbLists).find(k =>
        k.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').startsWith('fotograf')
      ) || 'Fotógrafo';
      const listaFotos = state.dbLists[chaveFoto] || [];
      if (!listaFotos.some(f => f.toLowerCase() === resp.event.fotografo.toLowerCase())) {
        listaFotos.push(resp.event.fotografo);
        state.dbLists[chaveFoto] = listaFotos;
        const dlFoto = document.getElementById('dlFotografos');
        if (dlFoto) dlFoto.innerHTML = listaFotos.map(f => `<option value="${f}">`).join('');
      }
    }

    aplicarFiltrosCalendario();
    state.isModalOpen = false;
    fecharModal('modalEvento');
    mostrarToast(resp.preAprovadoCriado
      ? 'Evento guardado e pagamento pré-aprovado registado!'
      : 'Evento guardado com sucesso!');
  } else if (resp.status === 'conflict') {
    const forcar = confirm(
      `⚠️ CONFLITO DE EDIÇÃO DETETADO!\n\n${resp.message}\n\n` +
      `• Clica em [OK] para FORÇAR a gravação com os teus dados atuais.\n` +
      `• Clica em [Cancelar] para descartar as tuas alterações e carregar a versão mais recente.`
    );
    if (forcar) {
      await submeterFormularioEvento(onFullReload, true);
    } else {
      state.isModalOpen = false;
      fecharModal('modalEvento');
      await onFullReload();
    }
  } else {
    alert('Erro ao guardar: ' + resp.message);
  }
}

async function confirmarApagarEvento() {
  const id = document.getElementById('evId').value;
  const source = document.getElementById('evSource').value;
  if (!id || !confirm('Tens a certeza que queres apagar este registo do Google Sheets?')) return;

  mostrarToast('A apagar...');
  const resp = await apiRequest({ modulo: 'EVENTOS', action: 'deleteEvent', id, source });
  if (resp.status === 'success') {
    state.allEvents = state.allEvents.filter(item => item.id !== id);
    aplicarFiltrosCalendario();
    state.isModalOpen = false;
    fecharModal('modalEvento');
    mostrarToast('Registo apagado.');
  } else {
    alert('Erro ao apagar: ' + resp.message);
  }
}

// ================= HISTÓRICO CONTEXTUAL DE LOGS =================
async function carregarHistoricoEvento() {
  const id = document.getElementById('evId').value;
  const box = document.getElementById('evAuditBox');
  if (!id) return;

  if (!box.classList.contains('hidden')) {
    box.classList.add('hidden');
    return;
  }

  box.innerHTML = '<em>A carregar histórico de alterações...</em>';
  box.classList.remove('hidden');

  const resp = await apiRequest({ modulo: 'CORE', action: 'getLogs', entityId: id });
  if (resp.status !== 'success' || !resp.logs || resp.logs.length === 0) {
    box.innerHTML = '<em>Sem alterações registadas no histórico para este evento.</em>';
    return;
  }

  box.innerHTML = resp.logs.map(l => `
    <div class="audit-item">
      <strong>${l.timestamp}</strong> — <span>${l.user}</span> (${l.acao})<br>
      <em>${l.campo}:</em> <code>${l.anterior || '—'}</code> &rarr; <code>${l.novo || '—'}</code>
    </div>
  `).join('');
}

// ================= DEFINIÇÕES DE CORES =================
function abrirModalDefinicoes() {
  state.isModalOpen = true;
  const escaloes = obterListaEscaloesUnica();
  const tipos = state.dbLists['Tipo de Evento'] || [];

  const boxEsc = document.getElementById('listaCoresEscaloes');
  boxEsc.innerHTML = '';
  escaloes.forEach(nome => {
    const corGuardada = state.colorRules.escaloes?.[nome] || '';
    const tagPadrao = obterEstiloTag(nome).bg;
    const row = document.createElement('div');
    row.className = 'color-rule-row';
    row.dataset.nome = nome;
    row.innerHTML = `
      <span>${nome}</span>
      <div class="color-input-wrap">
        <input type="color" class="inp-cor" value="${corGuardada || tagPadrao}" data-active="${corGuardada ? '1' : '0'}">
        <span class="color-status-txt">${corGuardada ? 'Ativa' : 'Auto'}</span>
      </div>
      <button type="button" class="btn-mini btn-limpar-cor">Auto</button>
    `;
    boxEsc.appendChild(row);
  });

  const boxTipos = document.getElementById('listaCoresTipos');
  boxTipos.innerHTML = '';
  tipos.forEach(nome => {
    const corGuardada = state.colorRules.tipos?.[nome] || '';
    const row = document.createElement('div');
    row.className = 'color-rule-row';
    row.dataset.nome = nome;
    row.innerHTML = `
      <span>${nome}</span>
      <div class="color-input-wrap">
        <input type="color" class="inp-cor" value="${corGuardada || '#1a73e8'}" data-active="${corGuardada ? '1' : '0'}">
        <span class="color-status-txt">${corGuardada ? 'Ativa' : 'Auto'}</span>
      </div>
      <button type="button" class="btn-mini btn-limpar-cor">Auto</button>
    `;
    boxTipos.appendChild(row);
  });

  document.querySelectorAll('#modalDefinicoes .inp-cor').forEach(inp => {
    inp.addEventListener('input', () => {
      inp.dataset.active = '1';
      inp.nextElementSibling.textContent = 'Ativa';
    });
  });

  document.querySelectorAll('#modalDefinicoes .btn-limpar-cor').forEach(btn => {
    btn.addEventListener('click', () => {
      const row = btn.closest('.color-rule-row');
      row.querySelectorAll('input[type="color"]').forEach(inp => {
        inp.dataset.active = '0';
        inp.nextElementSibling.textContent = 'Auto';
      });
    });
  });

  abrirModal('modalDefinicoes');
}

function reporCoresPadrao() {
  document.querySelectorAll('#modalDefinicoes .color-rule-row').forEach(row => {
    row.querySelectorAll('input[type="color"]').forEach(inp => {
      inp.dataset.active = '0';
      inp.nextElementSibling.textContent = 'Auto';
    });
  });
}

async function guardarDefinicoesCores() {
  const btn = document.getElementById('btnGuardarCores');
  btn.disabled = true;
  btn.textContent = 'A guardar...';

  const novasRegras = { escaloes: {}, tipos: {} };

  document.querySelectorAll('#listaCoresEscaloes .color-rule-row').forEach(row => {
    const inp = row.querySelector('.inp-cor');
    if (inp.dataset.active === '1') novasRegras.escaloes[row.dataset.nome] = inp.value;
  });

  document.querySelectorAll('#listaCoresTipos .color-rule-row').forEach(row => {
    const inp = row.querySelector('.inp-cor');
    if (inp.dataset.active === '1') novasRegras.tipos[row.dataset.nome] = inp.value;
  });

  const resp = await apiRequest({ modulo: 'EVENTOS', action: 'saveColorRules', rules: novasRegras });
  btn.disabled = false;
  btn.textContent = 'Guardar Predefinições';

  if (resp.status === 'success') {
    state.colorRules = novasRegras;
    aplicarFiltrosCalendario();
    state.isModalOpen = false;
    fecharModal('modalDefinicoes');
    mostrarToast('Predefinições de cores guardadas!');
  } else {
    alert('Erro ao guardar cores: ' + resp.message);
  }
}