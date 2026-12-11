/**
 * js/atletas/main.js
 * Orquestração da Working View de Gestão de Membros (Atletas, Equipa Técnica e PCS).
 */

import { requireAuth, getStoredUser, logout } from '../core/auth.js';
import { apiRequest } from '../core/api.js';
import { mostrarToast, abrirModal, fecharModal } from '../core/ui.js';
import { lerFicheiroComoBase64, abrirPreviewDrive } from '../core/attachments.js';

const $ = (id) => document.getElementById(id);

const state = {
  membros: [],
  listas: {},
  clausulas: [],
  pagamentos: [],
  membroAtual: null
};

window.addEventListener('DOMContentLoaded', async () => {
  if (!requireAuth()) return;
  const user = getStoredUser();
  if (user?.email) $('userEmailPill').textContent = user.email;

  $('btnLogoutMembros')?.addEventListener('click', () => logout(true));
  $('btnSyncMembros')?.addEventListener('click', carregarDados);
  $('btnNovoMembro')?.addEventListener('click', () => abrirFichaMembro(null));

  $('filtroPesquisaMembro')?.addEventListener('input', renderizarTabela);
  $('filtroCategoriaMembro')?.addEventListener('change', renderizarTabela);
  $('filtroEscalaoMembro')?.addEventListener('change', renderizarTabela);

  $('btnFecharModalMembro')?.addEventListener('click', fecharFichaMembro);
  $('btnCancelarMembro')?.addEventListener('click', fecharFichaMembro);
  $('btnGuardarMembro')?.addEventListener('click', guardarFichaAtual);

  $('modalMembro')?.addEventListener('click', (e) => {
    if (e.target === $('modalMembro')) fecharFichaMembro();
  });

  $('btnAddPapelAtleta')?.addEventListener('click', () => adicionarPapel('ATLETA'));
  $('btnAddPapelTreinador')?.addEventListener('click', () => adicionarPapel('TREINADOR'));
  $('btnAddPapelPcs')?.addEventListener('click', () => adicionarPapel('PCS'));

  $('inpFotoCartao')?.addEventListener('change', handleUploadFotoCartao);
  $('btnUploadDocumentos')?.addEventListener('click', handleUploadDocumentos);
  $('btnRegistarPagamento')?.addEventListener('click', handleRegistarPagamento);

  $('pagClausula')?.addEventListener('change', (e) => {
    const cl = state.clausulas.find(c => c.nome === e.target.value);
    if (cl) $('pagValor').value = cl.valorPadrao;
  });

  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach(p => p.classList.add('hidden'));
      btn.classList.add('active');
      $(btn.dataset.tab)?.classList.remove('hidden');
    });
  });

  await carregarDados();
});

async function carregarDados() {
  try {
    const resp = await apiRequest({ modulo: 'ATLETAS', action: 'getMembrosData' });
    if (resp.status !== 'success') {
      mostrarToast(resp.message || 'Erro ao carregar membros.');
      return;
    }
    state.membros = resp.membros || [];
    state.listas = resp.listas || {};
    state.clausulas = resp.clausulas || [];
    state.pagamentos = resp.pagamentos || [];

    preencherSelectsGlobais();
    atualizarKpis();
    renderizarTabela();
  } catch (err) {
    mostrarToast('Erro de rede: ' + err.message);
  }
}

function preencherSelect(el, valores, incluirVazio = true) {
  if (!el) return;
  const opts = (valores || []).map(v => `<option value="${v}">${v}</option>`).join('');
  el.innerHTML = (incluirVazio ? '<option value="">-- Selecionar --</option>' : '') + opts;
}

function preencherSelectsGlobais() {
  const escaloes = state.listas['Escalões'] || [];
  const filtroEsc = $('filtroEscalaoMembro');
  const atual = filtroEsc.value;
  filtroEsc.innerHTML = '<option value="TODOS">Todos os Escalões</option>' +
    escaloes.map(e => `<option value="${e}">${e}</option>`).join('');
  if (atual) filtroEsc.value = atual;

  preencherSelect($('mTipoDocId'), state.listas['Tipo de Doc Id Atleta']);
  preencherSelect($('mTipoSandes'), state.listas['Tipo de Sandes']);
  ['c1Parentesco', 'c2Parentesco', 'c3Parentesco'].forEach(id => {
    preencherSelect($(id), state.listas['Parentesco Primeiro Contacto']);
  });

  const selPag = $('pagClausula');
  selPag.innerHTML = state.clausulas.map(c =>
    `<option value="${c.nome}">${c.nome} (${Number(c.valorPadrao).toFixed(2)} €)</option>`
  ).join('') + '<option value="Outro">Outro (Valor manual)</option>';
  if (state.clausulas[0]) $('pagValor').value = state.clausulas[0].valorPadrao;
}

function atualizarKpis() {
  $('kpiTotalPessoas').textContent = state.membros.length;
  let atl = 0, trn = 0, pcs = 0;
  state.membros.forEach(m => {
    m.papeis.forEach(p => {
      if (p.categoria === 'ATLETA') atl++;
      else if (p.categoria === 'TREINADOR') trn++;
      else if (p.categoria === 'PCS') pcs++;
    });
  });
  $('kpiTotalAtletas').textContent = atl;
  $('kpiTotalTreinadores').textContent = trn;
  $('kpiTotalPcs').textContent = pcs;
  $('kpiTotalPreAprovados').textContent = state.pagamentos.filter(p => p.estado === 'Pré-Aprovado').length;
}

function contarCamposEmFalta(m) {
  let falta = 0;
  if (!m.dataNascimento) falta++;
  if (!m.numeroCC) falta++;
  if (!m.telemovel && !m.contactos?.c1?.telemovel) falta++;
  if (!m.fotoId) falta++;
  return falta;
}

function renderizarTabela() {
  const q = ($('filtroPesquisaMembro').value || '').toLowerCase().trim();
  const cat = $('filtroCategoriaMembro').value;
  const esc = $('filtroEscalaoMembro').value;

  const filtrados = state.membros.filter(m => {
    if (cat !== 'TODOS' && !m.papeis.some(p => p.categoria === cat)) return false;
    if (esc !== 'TODOS' && !m.papeis.some(p => p.escalao === esc)) return false;
    if (q) {
      const hay = `${m.idMembro} ${m.nomeCompleto} ${m.alcunha} ${m.numeroCC} ${m.numeroSocio}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const tbody = $('listaMembrosBody');
  if (filtrados.length === 0) {
    tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;padding:24px;color:var(--text-muted);">Nenhum membro encontrado.</td></tr>';
    return;
  }

  tbody.innerHTML = filtrados.map(m => {
    const iniciais = m.nomeCompleto.split(' ').slice(0, 2).map(s => s[0] || '').join('').toUpperCase();
    const avatarHtml = m.fotoId
      ? `<img src="https://drive.google.com/thumbnail?id=${m.fotoId}&sz=w300" loading="lazy" class="avatar-cell" alt="">`
      : `<div class="avatar-cell">${iniciais}</div>`;

    const badgesPapeis = m.papeis.map(p => {
      const label = p.categoria === 'ATLETA'
        ? `⚽ Atleta${p.escalao ? ` (${p.escalao})` : ''}`
        : (p.categoria === 'TREINADOR'
          ? `📋 ${p.cargo || 'Treinador'}${p.escalao ? ` (${p.escalao})` : ''}`
          : `🛡️ ${p.cargo || 'PCS'}`);
      return `<span class="pill-cat cat-${p.categoria}">${label}</span>`;
    }).join('');

    const faltas = contarCamposEmFalta(m);
    const estadoBadge = faltas > 0
      ? `<span class="badge-warn">⚠️ ${faltas} em falta</span>`
      : `<span class="badge-ok">✅ Completo</span>`;

    const tel = m.telemovel || m.contactos?.c1?.telemovel || '—';

    return `
      <tr data-id="${m.idMembro}">
        <td>${avatarHtml}</td>
        <td><strong>${m.idMembro}</strong></td>
        <td><strong>${m.nomeCompleto}</strong>${m.alcunha ? ` <small style="color:var(--text-muted);">(${m.alcunha})</small>` : ''}</td>
        <td>${badgesPapeis}</td>
        <td>${tel}</td>
        <td>${m.tipoSandes || '—'}</td>
        <td>${m.fotosEstudio ? '📸 Sim' : '—'}</td>
        <td>${estadoBadge}</td>
      </tr>
    `;
  }).join('');

  tbody.querySelectorAll('tr[data-id]').forEach(tr => {
    tr.addEventListener('click', () => {
      const m = state.membros.find(item => item.idMembro === tr.dataset.id);
      if (m) abrirFichaMembro(m);
    });
  });
}

function abrirFichaMembro(membro) {
  state.membroAtual = membro
    ? JSON.parse(JSON.stringify(membro))
    : {
        idMembro: '',
        nomeCompleto: '',
        alcunha: '',
        numeroSocio: '',
        fotoId: '',
        fotosEstudio: false,
        dataNascimento: '',
        telemovel: '',
        email: '',
        morada: '',
        tipoDocId: 'Cartão de Cidadão',
        numeroCC: '',
        numeroUtente: '',
        doencasCronicas: '',
        medicacaoRegular: '',
        alergias: '',
        obsSaude: '',
        tipoSandes: '',
        contactos: { c1: {}, c2: {}, c3: {} },
        papeis: [{ categoria: 'ATLETA', ativo: true, kit: {}, docs: {}, financeiro: {} }]
      };

  const m = state.membroAtual;
  $('modalMembroTitulo').textContent = m.idMembro ? `${m.nomeCompleto} (${m.idMembro})` : 'Novo Membro';
  $('modalMembroSubtitulo').textContent = m.idMembro
    ? `ID Único gerido pelo sistema: ${m.idMembro}`
    : 'O ID único MEM-XXXX será atribuído automaticamente ao guardar';

  atualizarPreviewFoto(m.fotoId);
  $('chkFotosEstudio').checked = Boolean(m.fotosEstudio);
  $('mNomeCompleto').value = m.nomeCompleto || '';
  $('mAlcunha').value = m.alcunha || '';
  $('mDataNascimento').value = m.dataNascimento || '';
  $('mTelemovel').value = m.telemovel || '';
  $('mEmail').value = m.email || '';
  $('mMorada').value = m.morada || '';
  $('mTipoDocId').value = m.tipoDocId || '';
  $('mNumeroCC').value = m.numeroCC || '';
  $('mNumeroUtente').value = m.numeroUtente || '';
  $('mNumeroSocio').value = m.numeroSocio || '';
  $('mTipoSandes').value = m.tipoSandes || '';
  $('mDoencasCronicas').value = m.doencasCronicas || '';
  $('mMedicacaoRegular').value = m.medicacaoRegular || '';
  $('mAlergias').value = m.alergias || '';
  $('mObsSaude').value = m.obsSaude || '';

  ['c1', 'c2', 'c3'].forEach(k => {
    const c = m.contactos?.[k] || {};
    $(`${k}Parentesco`).value = c.parentesco || '';
    $(`${k}Nome`).value = c.nome || '';
    $(`${k}Telemovel`).value = c.telemovel || '';
    $(`${k}Email`).value = c.email || '';
    $(`${k}Morada`).value = c.morada || '';
    $(`${k}Obs`).value = c.obs || '';
  });

  $('pagData').value = new Date().toISOString().slice(0, 10);

  // Ativa sempre a primeira aba ao abrir
  document.querySelectorAll('.tab-btn').forEach((b, i) => b.classList.toggle('active', i === 0));
  document.querySelectorAll('.tab-panel').forEach((p, i) => p.classList.toggle('hidden', i !== 0));

  renderizarPapeisModal();
  renderizarPagamentosMembro();
  if (m.idMembro) carregarAnexosDriveMembro(m.idMembro);
  else $('listaAnexosDrive').textContent = 'Guarda o membro primeiro para anexar documentos.';

  abrirModal('modalMembro');
}

function fecharFichaMembro() {
  fecharModal('modalMembro');
  state.membroAtual = null;
}

function atualizarPreviewFoto(fotoId) {
  const box = $('membroFotoPreview');
  if (fotoId) {
    box.innerHTML = `<img src="https://drive.google.com/thumbnail?id=${fotoId}&sz=w300" style="width:100%;height:100%;object-fit:cover;">`;
  } else {
    box.textContent = '?';
  }
}

function adicionarPapel(categoria) {
  if (!state.membroAtual) return;
  sincronizarPapeisDoDom();
  state.membroAtual.papeis.push({
    categoria,
    ativo: true,
    kit: {},
    docs: {},
    financeiro: {}
  });
  renderizarPapeisModal();
}

function renderizarPapeisModal() {
  const container = $('listaPapeisContainer');
  const escaloes = (state.listas['Escalões'] || []).map(v => `<option value="${v}">${v}</option>`).join('');
  const tiposInsc = (state.listas['Tipo de Inscrição'] || []).map(v => `<option value="${v}">${v}</option>`).join('');
  const posicoes = (state.listas['Posição de Jogo'] || []).map(v => `<option value="${v}">${v}</option>`).join('');
  const kitEstados = (state.listas['Kit Estado'] || ['Por preparar', 'Preparado', 'Entregue']).map(v => `<option value="${v}">${v}</option>`).join('');
  const pastaEstados = (state.listas['Pasta Estado'] || ['Por preparar', 'Preparada', 'Entregue']).map(v => `<option value="${v}">${v}</option>`).join('');
  const cargosTrn = (state.listas['Cargo'] || []).map(v => `<option value="${v}">${v}</option>`).join('');
  const cargosPcs = (state.listas['Cargo PCs'] || []).map(v => `<option value="${v}">${v}</option>`).join('');
  const tamTshirt = (state.listas['Tamanho T-shirt'] || []).map(v => `<option value="${v}">${v}</option>`).join('');
  const tamCalcao = (state.listas['Tamanho Calção'] || []).map(v => `<option value="${v}">${v}</option>`).join('');
  const tamCalcado = (state.listas['Tamanho Calçado'] || []).map(v => `<option value="${v}">${v}</option>`).join('');

  container.innerHTML = state.membroAtual.papeis.map((p, idx) => {
    if (p.categoria === 'ATLETA') {
      return `
        <div class="papel-box" data-idx="${idx}">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
            <strong style="font-size:13.5px;">⚽ Vínculo Atleta #${idx + 1}</strong>
            <button type="button" class="btn-link btn-rem-papel" data-idx="${idx}" style="color:var(--danger);">Remover vínculo</button>
          </div>
          <div class="grid-3">
            <div class="form-group"><label>Escalão</label><select data-f="escalao"><option value="">--</option>${escaloes}</select></div>
            <div class="form-group"><label>Tipo Inscrição</label><select data-f="tipoInscricao"><option value="">--</option>${tiposInsc}</select></div>
            <div class="form-group"><label>Nº Camisola</label><input type="text" data-f="numeroCamisola" value="${p.numeroCamisola || ''}"></div>
            <div class="form-group"><label>Posição</label><select data-f="posicao"><option value="">--</option>${posicoes}</select></div>
            <div class="form-group"><label>Licença AFL</label><input type="text" data-f="licencaAfl" value="${p.docs?.licencaAfl || ''}"></div>
            <div class="form-group"><label>Estado Pasta</label><select data-f="pastaEstado">${pastaEstados}</select></div>
            <div class="form-group"><label>Estado Kit Atleta</label><select data-f="kitEstado">${kitEstados}</select></div>
            <div class="form-group"><label>Tamanho T-shirt</label><select data-f="tshirt"><option value="">--</option>${tamTshirt}</select></div>
            <div class="form-group"><label>Tamanho Calção</label><select data-f="calcao"><option value="">--</option>${tamCalcao}</select></div>
            <div class="form-group"><label>Tamanho Calçado</label><select data-f="calcado"><option value="">--</option>${tamCalcado}</select></div>
          </div>
          <div class="chk-grid">
            <label><input type="checkbox" data-f="ativo" ${p.ativo !== false ? 'checked' : ''}> Ativo</label>
            <label><input type="checkbox" data-f="regulamento" ${p.docs?.regulamento ? 'checked' : ''}> Regulamento</label>
            <label><input type="checkbox" data-f="mod2" ${p.docs?.mod2 ? 'checked' : ''}> Mod. 2</label>
            <label><input type="checkbox" data-f="mod12" ${p.docs?.mod12 ? 'checked' : ''}> Mod. 12</label>
            <label><input type="checkbox" data-f="dpdp" ${p.docs?.dpdp ? 'checked' : ''}> RGPD / DPDP</label>
            <label><input type="checkbox" data-f="fichaAtleta" ${p.docs?.fichaAtleta ? 'checked' : ''}> Ficha Atleta</label>
            <label><input type="checkbox" data-f="exameMedico" ${p.docs?.exameMedico ? 'checked' : ''}> Exame Médico</label>
            <label><input type="checkbox" data-f="inscritoAfl" ${p.docs?.inscritoAfl ? 'checked' : ''}> Inscrito AFL</label>
            <label><input type="checkbox" data-f="kitPago" ${p.financeiro?.kitPago || p.kit?.pago ? 'checked' : ''}> Kit Pago</label>
            <label><input type="checkbox" data-f="exameMedicoPago" ${p.financeiro?.exameMedicoPago ? 'checked' : ''}> Exame Pago</label>
            <label><input type="checkbox" data-f="inscricaoAflPago" ${p.financeiro?.inscricaoAflPago ? 'checked' : ''}> Inscrição AFL Paga</label>
          </div>
        </div>
      `;
    }

    if (p.categoria === 'TREINADOR') {
      return `
        <div class="papel-box" data-idx="${idx}">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
            <strong style="font-size:13.5px;">📋 Vínculo Equipa Técnica #${idx + 1}</strong>
            <button type="button" class="btn-link btn-rem-papel" data-idx="${idx}" style="color:var(--danger);">Remover vínculo</button>
          </div>
          <div class="grid-3">
            <div class="form-group"><label>Escalão</label><select data-f="escalao"><option value="">--</option>${escaloes}</select></div>
            <div class="form-group"><label>Cargo</label><select data-f="cargo"><option value="">--</option>${cargosTrn}</select></div>
            <div class="form-group"><label>Licença AFL</label><input type="text" data-f="licencaAfl" value="${p.docs?.licencaAfl || ''}"></div>
            <div class="form-group"><label>Registo Criminal</label><input type="text" data-f="registoCriminal" value="${p.docs?.registoCriminal || ''}"></div>
            <div class="form-group"><label>Dec. Treinador</label><input type="text" data-f="decTreinador" value="${p.docs?.decTreinador || ''}"></div>
            <div class="form-group"><label>Estado Kit Treinador</label><select data-f="kitEstado">${kitEstados}</select></div>
            <div class="form-group"><label>2x T-shirt</label><select data-f="tshirt2x"><option value="">--</option>${tamTshirt}</select></div>
            <div class="form-group"><label>Casaco</label><select data-f="casaco"><option value="">--</option>${tamTshirt}</select></div>
            <div class="form-group"><label>Calças</label><select data-f="calcas"><option value="">--</option>${tamCalcao}</select></div>
            <div class="form-group"><label>Calção</label><select data-f="calcao"><option value="">--</option>${tamCalcao}</select></div>
            <div class="form-group"><label>Polo</label><select data-f="polo"><option value="">--</option>${tamTshirt}</select></div>
          </div>
          <div class="chk-grid">
            <label><input type="checkbox" data-f="ativo" ${p.ativo !== false ? 'checked' : ''}> Ativo</label>
          </div>
        </div>
      `;
    }

    return `
      <div class="papel-box" data-idx="${idx}">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
          <strong style="font-size:13.5px;">🛡️ Vínculo Operacional / PCS #${idx + 1}</strong>
          <button type="button" class="btn-link btn-rem-papel" data-idx="${idx}" style="color:var(--danger);">Remover vínculo</button>
        </div>
        <div class="grid-2">
          <div class="form-group"><label>Cargo PCS</label><select data-f="cargo"><option value="">--</option>${cargosPcs}</select></div>
          <div class="form-group"><label>Licença AFL</label><input type="text" data-f="licencaAfl" value="${p.docs?.licencaAfl || ''}"></div>
        </div>
        <div class="chk-grid">
          <label><input type="checkbox" data-f="ativo" ${p.ativo !== false ? 'checked' : ''}> Ativo</label>
        </div>
      </div>
    `;
  }).join('');

  state.membroAtual.papeis.forEach((p, idx) => {
    const box = container.querySelector(`.papel-box[data-idx="${idx}"]`);
    if (!box) return;
    const setVal = (f, val) => { const el = box.querySelector(`[data-f="${f}"]`); if (el && val) el.value = val; };
    if (p.categoria === 'ATLETA') {
      setVal('escalao', p.escalao);
      setVal('tipoInscricao', p.tipoInscricao);
      setVal('posicao', p.posicao);
      setVal('pastaEstado', p.docs?.pastaEstado);
      setVal('kitEstado', p.kit?.estado);
      setVal('tshirt', p.kit?.tshirt);
      setVal('calcao', p.kit?.calcao);
      setVal('calcado', p.kit?.calcado);
    } else if (p.categoria === 'TREINADOR') {
      setVal('escalao', p.escalao);
      setVal('cargo', p.cargo);
      setVal('kitEstado', p.kit?.estado);
      setVal('tshirt2x', p.kit?.tshirt2x);
      setVal('casaco', p.kit?.casaco);
      setVal('calcas', p.kit?.calcas);
      setVal('calcao', p.kit?.calcao);
      setVal('polo', p.kit?.polo);
    } else {
      setVal('cargo', p.cargo);
    }
  });

  container.querySelectorAll('.btn-rem-papel').forEach(btn => {
    btn.addEventListener('click', async () => {
      const idx = Number(btn.dataset.idx);
      const papel = state.membroAtual.papeis[idx];
      if (papel.row && state.membroAtual.idMembro) {
        if (!confirm('Remover este papel diretamente da folha?')) return;
        await apiRequest({
          modulo: 'ATLETAS',
          action: 'deletePapelMembro',
          categoria: papel.categoria,
          row: papel.row,
          idMembro: state.membroAtual.idMembro,
          nomeCompleto: state.membroAtual.nomeCompleto
        });
      }
      state.membroAtual.papeis.splice(idx, 1);
      renderizarPapeisModal();
    });
  });
}

function sincronizarPapeisDoDom() {
  const container = $('listaPapeisContainer');
  state.membroAtual.papeis.forEach((p, idx) => {
    const box = container.querySelector(`.papel-box[data-idx="${idx}"]`);
    if (!box) return;
    const val = (f) => box.querySelector(`[data-f="${f}"]`)?.value || '';
    const chk = (f) => Boolean(box.querySelector(`[data-f="${f}"]`)?.checked);

    p.ativo = chk('ativo');
    if (p.categoria === 'ATLETA') {
      p.escalao = val('escalao');
      p.tipoInscricao = val('tipoInscricao');
      p.numeroCamisola = val('numeroCamisola');
      p.posicao = val('posicao');
      p.kit = {
        estado: val('kitEstado'),
        tshirt: val('tshirt'),
        calcao: val('calcao'),
        calcado: val('calcado'),
        pago: chk('kitPago')
      };
      p.docs = {
        ...p.docs,
        pastaEstado: val('pastaEstado'),
        regulamento: chk('regulamento'),
        mod2: chk('mod2'),
        mod12: chk('mod12'),
        dpdp: chk('dpdp'),
        fichaAtleta: chk('fichaAtleta'),
        inscritoAfl: chk('inscritoAfl'),
        licencaAfl: val('licencaAfl'),
        exameMedico: chk('exameMedico')
      };
      p.financeiro = {
        ...p.financeiro,
        exameMedicoPago: chk('exameMedicoPago'),
        inscricaoAflPago: chk('inscricaoAflPago')
      };
    } else if (p.categoria === 'TREINADOR') {
      p.escalao = val('escalao');
      p.cargo = val('cargo');
      p.kit = {
        estado: val('kitEstado'),
        tshirt2x: val('tshirt2x'),
        casaco: val('casaco'),
        calcas: val('calcas'),
        calcao: val('calcao'),
        polo: val('polo')
      };
      p.docs = {
        ...p.docs,
        licencaAfl: val('licencaAfl'),
        registoCriminal: val('registoCriminal'),
        decTreinador: val('decTreinador')
      };
    } else {
      p.cargo = val('cargo');
      p.docs = { ...p.docs, licencaAfl: val('licencaAfl') };
    }
  });
}

async function guardarFichaAtual() {
  const m = state.membroAtual;
  m.nomeCompleto = $('mNomeCompleto').value.trim();
  if (!m.nomeCompleto) {
    mostrarToast('O Nome Completo é obrigatório.');
    return;
  }
  sincronizarPapeisDoDom();
  if (m.papeis.length === 0) {
    mostrarToast('Adiciona pelo menos um papel (Atleta, Treinador ou PCS).');
    return;
  }

  m.alcunha = $('mAlcunha').value.trim();
  m.dataNascimento = $('mDataNascimento').value;
  m.telemovel = $('mTelemovel').value.trim();
  m.email = $('mEmail').value.trim();
  m.morada = $('mMorada').value.trim();
  m.tipoDocId = $('mTipoDocId').value;
  m.numeroCC = $('mNumeroCC').value.trim();
  m.numeroUtente = $('mNumeroUtente').value.trim();
  m.numeroSocio = $('mNumeroSocio').value.trim();
  m.tipoSandes = $('mTipoSandes').value;
  m.fotosEstudio = $('chkFotosEstudio').checked;
  m.doencasCronicas = $('mDoencasCronicas').value.trim();
  m.medicacaoRegular = $('mMedicacaoRegular').value.trim();
  m.alergias = $('mAlergias').value.trim();
  m.obsSaude = $('mObsSaude').value.trim();

  ['c1', 'c2', 'c3'].forEach(k => {
    m.contactos[k] = {
      parentesco: $(`${k}Parentesco`).value,
      nome: $(`${k}Nome`).value.trim(),
      telemovel: $(`${k}Telemovel`).value.trim(),
      email: $(`${k}Email`).value.trim(),
      morada: $(`${k}Morada`).value.trim(),
      obs: $(`${k}Obs`).value.trim()
    };
  });

  const btn = $('btnGuardarMembro');
  btn.disabled = true;
  btn.textContent = 'A guardar...';

  try {
    const resp = await apiRequest({
      modulo: 'ATLETAS',
      action: 'saveMembro',
      membro: m
    });
    if (resp.status === 'success') {
      mostrarToast(`Membro guardado (${resp.idMembro})!`);
      fecharFichaMembro();
      await carregarDados();
    } else {
      alert('Erro ao guardar: ' + resp.message);
    }
  } finally {
    btn.disabled = false;
    btn.textContent = '💾 Guardar Membro';
  }
}

async function handleUploadFotoCartao(e) {
  const file = e.target.files?.[0];
  if (!file || !state.membroAtual) return;
  if (!state.membroAtual.idMembro) {
    mostrarToast('Guarda primeiro a ficha para gerar o ID Membro antes de enviar a foto.');
    return;
  }
  const b64 = await lerFicheiroComoBase64(file);
  const resp = await apiRequest({
    modulo: 'ATLETAS',
    action: 'uploadAnexoMembro',
    idMembro: state.membroAtual.idMembro,
    nomeCompleto: state.membroAtual.nomeCompleto,
    tipoAnexo: 'FOTO_PERFIL',
    ...b64
  });
  if (resp.status === 'success') {
    state.membroAtual.fotoId = resp.anexo.fileId;
    atualizarPreviewFoto(resp.anexo.fileId);
    mostrarToast('Foto de cartão carregada! Clica em Guardar Membro para atualizar a folha.');
  }
}

async function handleUploadDocumentos() {
  const files = Array.from($('inpDocumentosMembro').files || []);
  if (!files.length || !state.membroAtual?.idMembro) {
    mostrarToast('Guarda o membro e seleciona pelo menos um ficheiro.');
    return;
  }
  const btn = $('btnUploadDocumentos');
  btn.disabled = true;
  btn.textContent = 'A enviar...';
  try {
    for (const file of files) {
      const b64 = await lerFicheiroComoBase64(file);
      await apiRequest({
        modulo: 'ATLETAS',
        action: 'uploadAnexoMembro',
        idMembro: state.membroAtual.idMembro,
        nomeCompleto: state.membroAtual.nomeCompleto,
        tipoAnexo: 'DOCUMENTO',
        ...b64
      });
    }
    $('inpDocumentosMembro').value = '';
    mostrarToast(`${files.length} documento(s) enviado(s) para o Google Drive!`);
    await carregarAnexosDriveMembro(state.membroAtual.idMembro);
  } finally {
    btn.disabled = false;
    btn.textContent = '⬆️ Enviar para Pasta do Membro';
  }
}

async function carregarAnexosDriveMembro(idMembro) {
  const box = $('listaAnexosDrive');
  box.textContent = 'A carregar documentos do Drive...';
  const resp = await apiRequest({
    modulo: 'ATLETAS',
    action: 'listarAnexosMembro',
    idMembro
  });
  const anexos = resp.anexos || [];
  if (!anexos.length) {
    box.textContent = 'Nenhum documento na pasta deste membro.';
    return;
  }
  box.innerHTML = anexos.map(a => `
    <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 10px;border:1px solid var(--border);border-radius:6px;margin-bottom:6px;background:var(--surface);">
      <span>📄 ${a.name} <small style="color:var(--text-muted);">(${a.uploadedAt})</small></span>
      <button type="button" class="btn btn-outline btn-prev-drive" data-id="${a.fileId}" data-name="${a.name}">👁️ Pré-visualizar</button>
    </div>
  `).join('');

  box.querySelectorAll('.btn-prev-drive').forEach(btn => {
    btn.addEventListener('click', () => abrirPreviewDrive(btn.dataset.id, btn.dataset.name));
  });
}

function renderizarPagamentosMembro() {
  const m = state.membroAtual;
  const box = $('listaPagamentosMembro');
  if (!m?.idMembro) {
    box.textContent = 'Guarda o membro primeiro para registar pagamentos.';
    return;
  }
  const lista = state.pagamentos.filter(p => p.idMembro === m.idMembro);
  if (!lista.length) {
    box.textContent = 'Sem pagamentos registados para este membro.';
    return;
  }
  box.innerHTML = lista.map(p => `
    <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 10px;border:1px solid var(--border);border-radius:6px;margin-bottom:6px;background:var(--surface);">
      <div>
        <strong>${p.clausula}</strong> — ${Number(p.valor).toFixed(2)} € (${p.meioPagamento})
        <div style="font-size:12px;color:var(--text-muted);">${p.data} • ${p.descricao || 'Sem descrição'} • Recebido por ${p.recebidoPor}</div>
      </div>
      <span class="badge-warn">${p.estado}</span>
    </div>
  `).join('');
}

async function handleRegistarPagamento() {
  const m = state.membroAtual;
  if (!m?.idMembro) {
    mostrarToast('Guarda o membro antes de registar um pagamento.');
    return;
  }
  const papelAtleta = m.papeis.find(p => p.categoria === 'ATLETA');
  const payload = {
    modulo: 'ATLETAS',
    action: 'registarPagamentoMembro',
    idMembro: m.idMembro,
    nomeCompleto: m.nomeCompleto,
    escalao: papelAtleta?.escalao || m.papeis[0]?.escalao || '',
    rowAtleta: papelAtleta?.row || null,
    clausula: $('pagClausula').value,
    valor: Number($('pagValor').value || 0),
    meioPagamento: $('pagMeio').value,
    data: $('pagData').value,
    descricao: $('pagDescricao').value.trim()
  };

  const resp = await apiRequest(payload);
  if (resp.status === 'success') {
    mostrarToast(`Pagamento ${resp.idPagamento} registado em Pré-Aprovação!`);
    $('pagDescricao').value = '';
    await carregarDados();
    renderizarPagamentosMembro();
  } else {
    alert('Erro ao registar pagamento: ' + resp.message);
  }
}
