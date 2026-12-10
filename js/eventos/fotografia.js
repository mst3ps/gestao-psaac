import { apiRequest } from '../core/api.js';
import { mostrarToast, abrirModal } from '../core/ui.js';
import { state, formatarDataLocal } from './state.js';
import { gerarCodigoFotografia } from './modals.js';

const $ = (id) => document.getElementById(id);

function temFotografoAtribuido(ev) {
  return ev.source === 'DESPORTO' && typeof ev.fotografo === 'string' && ev.fotografo.trim().length > 0;
}

export function setupFotografiaListeners() {
  $('btnGestaoFotografia')?.addEventListener('click', abrirModalFotografia);
  $('fotoDataInicio')?.addEventListener('change', renderizarListaPendentes);
  $('fotoDataFim')?.addEventListener('change', renderizarListaPendentes);
  $('fotoFiltroPessoa')?.addEventListener('change', renderizarListaPendentes);

  $('chkFotoSelecionarTodos')?.addEventListener('change', (e) => {
    const checked = e.target.checked;
    document.querySelectorAll('#listaJogosFotografia .chk-foto-item').forEach(cb => {
      cb.checked = checked;
    });
  });

  $('btnCopiarCodigosFotoLote')?.addEventListener('click', copiarCodigosSelecionados);
  $('btnRegularizarFotoLote')?.addEventListener('click', regularizarPagamentosEmSerie);
}

function abrirModalFotografia() {
  state.isModalOpen = true;

  const hoje = new Date();
  const primeiroDiaMes = new Date(hoje.getFullYear(), hoje.getMonth(), 1);
  const ultimoDiaMes = new Date(hoje.getFullYear(), hoje.getMonth() + 1, 0);

  $('fotoDataInicio').value = formatarDataLocal(primeiroDiaMes);
  $('fotoDataFim').value = formatarDataLocal(ultimoDiaMes);

  const selFoto = $('fotoFiltroPessoa');
  const fotografosUnicos = Array.from(new Set(
    state.allEvents
      .filter(ev => temFotografoAtribuido(ev) && !ev.pagamentoFotografo)
      .map(ev => ev.fotografo.trim())
  )).sort();

  selFoto.innerHTML = '<option value="TODOS">Todos os Fotógrafos</option>' +
    fotografosUnicos.map(f => `<option value="${f}">${f}</option>`).join('');

  $('chkFotoSelecionarTodos').checked = true;
  renderizarListaPendentes();
  abrirModal('modalFotografia');
}

function obterJogosPendentesFiltrados() {
  const ini = $('fotoDataInicio').value;
  const fim = $('fotoDataFim').value;
  const pessoa = $('fotoFiltroPessoa').value;

  return state.allEvents
    .filter(ev => {
      if (!temFotografoAtribuido(ev)) return false;
      if (ev.pagamentoFotografo) return false;
      if (ini && ev.data < ini) return false;
      if (fim && ev.data > fim) return false;
      if (pessoa !== 'TODOS' && ev.fotografo.trim().toLowerCase() !== pessoa.toLowerCase()) return false;
      return true;
    })
    .sort((a, b) => (a.data + (a.horaInicio || '')).localeCompare(b.data + (b.horaInicio || '')));
}

function renderizarListaPendentes() {
  const container = $('listaJogosFotografia');
  const jogos = obterJogosPendentesFiltrados();
  $('fotoCountPendentes').textContent = jogos.length;

  if (jogos.length === 0) {
    container.innerHTML = '<div style="text-align:center;padding:24px;color:#64748b;font-size:13px;">🎉 Sem jogos com fotógrafo atribuído pendentes de pagamento neste período!</div>';
    return;
  }

  container.innerHTML = jogos.map(ev => {
    const codigo = ev.codigoFotografia || gerarCodigoFotografia(ev);
    const [ano, mes, dia] = (ev.data || '').split('-');
    const dataPt = dia ? `${dia}/${mes}/${ano}` : ev.data;

    return `
      <div class="foto-pendente-row" style="display:flex;align-items:center;gap:12px;padding:10px 12px;background:#fff;border:1px solid #cbd5e1;border-radius:6px;margin-bottom:8px;cursor:pointer;">
        <input type="checkbox" class="chk-foto-item" value="${ev.id}" data-codigo="${codigo}" checked style="width:16px !important;height:16px !important;min-width:16px;margin:0;flex-shrink:0;cursor:pointer;">
        <div style="flex:1;min-width:0;text-align:left;">
          <div style="font-family:monospace;font-size:12.5px;font-weight:700;color:#0f172a;white-space:normal;word-break:break-word;">${codigo}</div>
          <div style="font-size:12px;color:#475569;margin-top:3px;">
            📅 ${dataPt} ${ev.horaInicio ? `às ${ev.horaInicio}` : ''} &bull; 🏷️ ${ev.escalao} &bull; 📍 ${ev.local || 'Sem local'}
          </div>
        </div>
      </div>
    `;
  }).join('');

  container.querySelectorAll('.foto-pendente-row').forEach(row => {
    row.addEventListener('click', (e) => {
      if (e.target.tagName !== 'INPUT') {
        const cb = row.querySelector('.chk-foto-item');
        cb.checked = !cb.checked;
        cb.dispatchEvent(new Event('change'));
      }
    });
  });

  container.querySelectorAll('.chk-foto-item').forEach(cb => {
    cb.addEventListener('change', () => {
      const todos = container.querySelectorAll('.chk-foto-item');
      const marcados = container.querySelectorAll('.chk-foto-item:checked');
      $('chkFotoSelecionarTodos').checked = (todos.length > 0 && todos.length === marcados.length);
    });
  });
}

function copiarCodigosSelecionados() {
  const marcados = Array.from(document.querySelectorAll('#listaJogosFotografia .chk-foto-item:checked'));
  if (marcados.length === 0) {
    mostrarToast('Seleciona pelo menos um jogo da lista.');
    return;
  }

  const ini = $('fotoDataInicio').value;
  const fim = $('fotoDataFim').value;
  const pessoa = $('fotoFiltroPessoa').value;

  const titulo = pessoa !== 'TODOS'
    ? `*📸 CÓDIGOS DE FOTOGRAFIA — ${pessoa}*`
    : `*📸 CÓDIGOS DE FOTOGRAFIA (${ini} a ${fim})*`;

  const linhas = [titulo, ''];
  marcados.forEach(cb => {
    linhas.push(`• \`${cb.dataset.codigo}\``);
  });

  navigator.clipboard.writeText(linhas.join('\n')).then(() => {
    mostrarToast(`${marcados.length} código(s) copiado(s) para o WhatsApp!`);
  });
}

async function regularizarPagamentosEmSerie() {
  const marcados = Array.from(document.querySelectorAll('#listaJogosFotografia .chk-foto-item:checked'));
  if (marcados.length === 0) {
    mostrarToast('Seleciona pelo menos um jogo para marcar como pago.');
    return;
  }

  if (!confirm(`Confirmas que o pagamento está regularizado para os ${marcados.length} jogo(s) selecionado(s)?\n\nSerão gerados pagamentos pré-aprovados para cada um.`)) {
    return;
  }

  const ids = marcados.map(cb => cb.value);
  const btn = $('btnRegularizarFotoLote');
  btn.disabled = true;
  btn.textContent = 'A processar lote...';

  try {
    const resp = await apiRequest({
      modulo: 'EVENTOS',
      action: 'batchRegularizarFotografia',
      ids: ids
    });

    if (resp.status === 'success') {
      ids.forEach(id => {
        const ev = state.allEvents.find(item => item.id === id);
        if (ev) {
          ev.pagamentoFotografo = true;
          if (!ev.codigoFotografia) ev.codigoFotografia = gerarCodigoFotografia(ev);
        }
      });

      renderizarListaPendentes();
      mostrarToast(`${resp.atualizados} pagamento(s) regularizado(s) e pré-aprovado(s)!`);
    } else {
      alert('Erro ao regularizar pagamentos: ' + resp.message);
    }
  } catch (err) {
    alert('Erro de rede: ' + err.message);
  } finally {
    btn.disabled = false;
    btn.textContent = '✅ Marcar Selecionados como Pagos';
  }
}