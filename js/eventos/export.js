// js/eventos/export.js
// Janela "📢 Mensagem Agenda": WhatsApp, Códigos Fotografia e PDF A4, 100% client-side.
import { mostrarToast, abrirModal, renderizarChips, toggleChips } from '../core/ui.js';
import { state, obterListaEscaloesUnica, formatarDataLocal } from './state.js';
import { gerarCodigoFotografia } from './modals.js';

const DIAS = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];
const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const SEPARADOR_WA = '-----------------------------';

const $ = (id) => document.getElementById(id);

// ================= UTILITÁRIOS =================
function parseData(str) { return new Date(`${str}T00:00:00`); }
function pad(n) { return String(n).padStart(2, '0'); }
function fmtDDMM(d) { return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`; }
function fmtDDMMYYYY(d) { return `${fmtDDMM(d)}/${d.getFullYear()}`; }

function diaLongo(str) {
  const d = parseData(str);
  return `${DIAS[d.getDay()]}, ${d.getDate()} de ${MESES[d.getMonth()]}`;
}

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function unicos(lista) {
  const vistos = new Set();
  return lista.filter(v => {
    if (!v) return false;
    const k = String(v).toLowerCase();
    if (vistos.has(k)) return false;
    vistos.add(k);
    return true;
  });
}

function removerEmojis(txt) {
  return String(txt || '').replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, '').replace(/\s+/g, ' ').trim();
}

function nomeFicheiroPdf(titulo) {
  const base = removerEmojis(titulo)
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .trim()
    .replace(/\s+/g, '_');
  return `${base || 'AGENDA'}.pdf`;
}

function proximoFimDeSemana() {
  const hoje = new Date();
  hoje.setHours(0, 0, 0, 0);
  const dia = hoje.getDay();
  const sab = new Date(hoje);
  if (dia === 0) sab.setDate(hoje.getDate() - 1);
  else if (dia !== 6) sab.setDate(hoje.getDate() + (6 - dia));
  const dom = new Date(sab);
  dom.setDate(sab.getDate() + 1);
  return { sab, dom };
}

// ================= CHIPS (renderizarChips / toggleChips do ui.js) =================
function valoresSelecionados(boxId) {
  return Array.from($(boxId).querySelectorAll('input:checked')).map(c => c.value);
}

// ================= FILTRO DE EVENTOS (em memória) =================
const ehJogo = (ev) => ev.source === 'DESPORTO' && !!ev.visitado && !!ev.visitante;
const temPSAAC = (s) => String(s || '').toLowerCase().includes('psaac');

function obterEventosParaExportar() {
  const ini = $('expDataInicio').value;
  const fim = $('expDataFim').value;
  const escSel = valoresSelecionados('expEscaloesBox').map(s => s.toLowerCase());
  const tipSel = valoresSelecionados('expTiposBox').map(s => s.toLowerCase());
  const mando = $('expMando').value;

  return state.allEvents
    .filter(ev => {
      if (!ev.data) return false;
      if (ini && ev.data < ini) return false;
      if (fim && ev.data > fim) return false;
      if (!escSel.includes((ev.escalao || '').toLowerCase())) return false;
      if (!tipSel.includes((ev.tipo || '').toLowerCase())) return false;
      if (mando === 'PSAAC_CASA') return ehJogo(ev) && temPSAAC(ev.visitado);
      if (mando === 'PSAAC_FORA') return ehJogo(ev) && temPSAAC(ev.visitante);
      return true;
    })
    .sort((a, b) => `${a.data} ${a.horaInicio || ''}`.localeCompare(`${b.data} ${b.horaInicio || ''}`));
}

function confronto(ev) {
  if (ehJogo(ev)) return `${ev.visitado} vs ${ev.visitante}`;
  return ev.observacao || ev.tipo || '';
}

function agruparPorDia(eventos) {
  const mapa = new Map();
  eventos.forEach(ev => {
    if (!mapa.has(ev.data)) mapa.set(ev.data, []);
    mapa.get(ev.data).push(ev);
  });
  return mapa;
}

// ================= FORMATO WHATSAPP =================
function cabecalhoWhatsApp(ev) {
  if (ev.source === 'DESPORTO' && ev.competicao) return `${ev.escalao} | ${ev.competicao}`;
  return ev.escalao || ev.tipo || '';
}

function gerarWhatsApp(titulo, eventos) {
  const blocos = [];
  agruparPorDia(eventos).forEach((evs, data) => {
    const linhas = [`\n_*📅 ${diaLongo(data)}*_\n`];
    evs.forEach((ev, i) => {
      if (i > 0) linhas.push('');
      linhas.push(`*${cabecalhoWhatsApp(ev)}*`);
      const texto = confronto(ev);
      if (texto) linhas.push(`> ${texto}`);
      if (ev.horaInicio) linhas.push(`> ⏰ ${ev.horaInicio}`);
      if (ev.local) linhas.push(`> 📍 ${ev.local}`);
    });
    blocos.push(linhas.join('\n'));
  });
  return `*${titulo.trim()}*\n${blocos.join(`\n\n${SEPARADOR_WA}\n`)}`;
}

// ================= FORMATO CÓDIGOS DE FOTOGRAFIA (APENAS PENDENTES COM FOTÓGRAFO) =================
function gerarMensagemFotografia(titulo, eventos) {
  const comFotoPendente = eventos.filter(ev =>
    ev.source === 'DESPORTO' &&
    typeof ev.fotografo === 'string' &&
    ev.fotografo.trim().length > 0 &&
    !ev.pagamentoFotografo
  );

  if (comFotoPendente.length === 0) return '';

  const linhas = [`*📸 ${removerEmojis(titulo).toUpperCase() || 'CÓDIGOS DE FOTOGRAFIA'}*`, ''];
  comFotoPendente.forEach(ev => {
    const codigo = ev.codigoFotografia || gerarCodigoFotografia(ev);
    linhas.push(`• \`${codigo}\``);
  });
  return linhas.join('\n');
}

// ================= FORMATO PDF A4 (ESTILO CLÁSSICO COM LOGO.PNG) =================
function agruparSemanas(eventos) {
  const semanas = new Map();
  eventos.forEach(ev => {
    const d = parseData(ev.data);
    const seg = new Date(d);
    seg.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    const chave = formatarDataLocal(seg);
    if (!semanas.has(chave)) semanas.set(chave, { seg, dias: new Map() });
    const s = semanas.get(chave);
    if (!s.dias.has(ev.data)) s.dias.set(ev.data, []);
    s.dias.get(ev.data).push(ev);
  });
  return Array.from(semanas.values());
}

function montarHtmlPdf({ titulo, eventos, inicio, fim, mandoTxt }) {
  const tituloVisivel = removerEmojis(titulo) || 'AGENDA';
  const periodo = (inicio && fim)
    ? `${fmtDDMMYYYY(parseData(inicio))} a ${fmtDDMMYYYY(parseData(fim))}`
    : `${fmtDDMMYYYY(parseData(eventos[0].data))} a ${fmtDDMMYYYY(parseData(eventos[eventos.length - 1].data))}`;
  const emissao = fmtDDMMYYYY(new Date());

  const th = 'background:#374151;color:#ffffff;padding:6px 8px;border:1px solid #374151;font-size:9px;text-align:left;text-transform:uppercase;letter-spacing:0.3px;';
  const td = 'padding:6px 8px;font-size:10px;border:1px solid #cbd5e1;vertical-align:top;';

  const semanasHtml = agruparSemanas(eventos).map((sem, idx) => {
    const fimSem = new Date(sem.seg);
    fimSem.setDate(sem.seg.getDate() + 6);

    const banner = `
      <div style="background:#111827;color:#ffffff;font-weight:700;font-size:11px;padding:6px 11px;margin:14px 0 8px;border-radius:4px;letter-spacing:0.3px;">
        🗓️ SEMANA ${idx + 1} (${fmtDDMM(sem.seg)} A ${fmtDDMM(fimSem)})
      </div>`;

    const diasHtml = Array.from(sem.dias.entries()).map(([data, evs]) => {
      const linhas = evs.map((ev, rIdx) => {
        const comp = ev.source === 'DESPORTO' ? (ev.competicao || ev.tipo || '') : (ev.tipo || '');
        const rowBg = rIdx % 2 === 1 ? '#f8fafc' : '#ffffff';

        return `
          <tr style="page-break-inside:avoid;background:${rowBg};">
            <td style="${td}white-space:nowrap;font-weight:700;color:#0f172a;">${esc(ev.horaInicio || '- - -')}</td>
            <td style="${td}font-weight:700;color:#0f172a;">${esc(ev.escalao || '')}</td>
            <td style="${td}color:#1e293b;">${esc(comp)}${ev.jornada ? `<div style="color:#475569;font-size:9px;margin-top:1px;">${esc(ev.jornada)} Jornada</div>` : ''}</td>
            <td style="${td}font-weight:600;color:#0f172a;">${esc(confronto(ev))}</td>
            <td style="${td}color:#1e293b;">${esc(ev.local || '-')}</td>
          </tr>`;
      }).join('');

      return `
        <div style="page-break-inside:avoid;margin-top:10px;">
          <div style="padding:3px 2px 5px 2px;border-bottom:1.5px solid #1e293b;font-weight:700;font-size:11.5px;color:#0f172a;margin-bottom:5px;">
            📅 ${esc(diaLongo(data).replace(' de ', ' De '))}
          </div>
          <table style="width:100%;border-collapse:collapse;table-layout:fixed;">
            <colgroup>
              <col style="width:10%">
              <col style="width:15%">
              <col style="width:24%">
              <col style="width:28%">
              <col style="width:23%">
            </colgroup>
            <thead>
              <tr>
                <th style="${th}">Hora</th>
                <th style="${th}">Escalão</th>
                <th style="${th}">Competição / Tipo</th>
                <th style="${th}">Confronto / Obs.</th>
                <th style="${th}">Local</th>
              </tr>
            </thead>
            <tbody>${linhas}</tbody>
          </table>
        </div>`;
    }).join('');

    return banner + diasHtml;
  }).join('');

  return `
    <div style="font-family:Inter,Arial,sans-serif;color:#0f172a;background:#ffffff;width:100%;box-sizing:border-box;">
      <div style="display:flex;align-items:flex-end;justify-content:space-between;border-bottom:2.5px solid #0f172a;padding-bottom:9px;gap:12px;">
        <div style="display:flex;align-items:center;gap:11px;min-width:0;">
          <img src="logo.png" alt="PSAAC" style="height:44px;width:44px;object-fit:contain;flex-shrink:0;" onerror="this.style.display='none'">
          <div>
            <div style="font-size:18px;font-weight:800;color:#0f172a;line-height:1.15;letter-spacing:0.2px;">${esc(tituloVisivel.toUpperCase())}</div>
            <div style="font-size:10px;font-weight:600;color:#1e293b;margin-top:3px;">PSAAC • Póvoa Santo Adrião Atlético Clube | ${esc(mandoTxt)}</div>
          </div>
        </div>
        <div style="text-align:right;font-size:9.5px;color:#0f172a;line-height:1.45;white-space:nowrap;flex-shrink:0;">
          <div><strong>Período:</strong> ${esc(periodo)}</div>
          <div><strong>Emitido em:</strong> ${emissao}</div>
        </div>
      </div>
      ${semanasHtml}
    </div>`;
}

function aguardarImagens(container) {
  const imgs = Array.from(container.querySelectorAll('img'));
  return Promise.all(imgs.map(img => (img.complete
    ? Promise.resolve()
    : new Promise(res => {
        img.onload = res;
        img.onerror = res;
        setTimeout(res, 3000);
      }))));
}

async function gerarPDF({ titulo, eventos, inicio, fim, mandoTxt }) {
  if (!window.html2pdf) throw new Error('A biblioteca html2pdf.js não foi carregada.');

  const overlay = document.createElement('div');
  overlay.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,0.65);z-index:99999;display:flex;align-items:flex-start;justify-content:center;overflow:auto;padding:24px;';

  const wrap = document.createElement('div');
  wrap.style.cssText = 'width:718px;background:#fff;padding:16px;box-shadow:0 10px 30px rgba(0,0,0,0.3);';
  wrap.innerHTML = montarHtmlPdf({ titulo, eventos, inicio, fim, mandoTxt });

  overlay.appendChild(wrap);
  document.body.appendChild(overlay);

  const nome = nomeFicheiroPdf(titulo);
  try {
    await aguardarImagens(wrap);
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));

    await window.html2pdf().set({
      margin: [10, 10, 10, 10],
      filename: nome,
      image: { type: 'jpeg', quality: 0.98 },
      html2canvas: { scale: 2, scrollX: 0, scrollY: 0 },
      jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
      pagebreak: { mode: ['css', 'legacy'] }
    }).from(wrap).save();
  } finally {
    overlay.remove();
  }
  return nome;
}

// ================= ORQUESTRAÇÃO DA JANELA =================
function abrirModalExportar() {
  const { sab, dom } = proximoFimDeSemana();
  $('expDataInicio').value = formatarDataLocal(sab);
  $('expDataFim').value = formatarDataLocal(dom);

  renderizarChips('expEscaloesBox', unicos([...obterListaEscaloesUnica(), ...state.allEvents.map(e => e.escalao)]), true);
  renderizarChips('expTiposBox', unicos([...(state.dbLists['Tipo de Evento'] || []), ...state.allEvents.map(e => e.tipo)]), true);

  $('expResultado').value = '';
  $('btnCopiarExport').classList.add('hidden');
  abrirModal('modalExportar');
}

async function executarExport() {
  const formato = $('expFormato').value;
  const titulo = $('expTitulo').value.trim() || 'AGENDA';
  const eventos = obterEventosParaExportar();
  const resultado = $('expResultado');
  const btnCopiar = $('btnCopiarExport');

  if (eventos.length === 0) {
    resultado.value = '';
    btnCopiar.classList.add('hidden');
    mostrarToast('Não há eventos para os filtros selecionados.');
    return;
  }

  if (formato === 'WHATSAPP') {
    resultado.value = gerarWhatsApp(titulo, eventos);
    btnCopiar.classList.remove('hidden');
    return;
  }

  if (formato === 'FOTOGRAFIA') {
    const msgFoto = gerarMensagemFotografia(titulo, eventos);
    if (!msgFoto) {
      resultado.value = '';
      btnCopiar.classList.add('hidden');
      mostrarToast('Nenhum evento com fotógrafo atribuído e pagamento pendente nesse período.');
      return;
    }
    resultado.value = msgFoto;
    btnCopiar.classList.remove('hidden');
    return;
  }

  const btn = $('btnExecutarExport');
  btn.disabled = true;
  btn.textContent = 'A gerar PDF...';
  btnCopiar.classList.add('hidden');
  try {
    const mandoSel = $('expMando');
    const nome = await gerarPDF({
      titulo,
      eventos,
      inicio: $('expDataInicio').value,
      fim: $('expDataFim').value,
      mandoTxt: mandoSel.options[mandoSel.selectedIndex].textContent
    });
    resultado.value = `PDF "${nome}" gerado com ${eventos.length} evento(s).`;
    mostrarToast('PDF descarregado!');
  } catch (err) {
    console.error(err);
    mostrarToast('Erro ao gerar PDF: ' + err.message);
  } finally {
    btn.disabled = false;
    btn.textContent = '⚡ Gerar Conteúdo';
  }
}

async function copiarTexto() {
  const ta = $('expResultado');
  const texto = ta.value;
  if (!texto) return;
  try {
    await navigator.clipboard.writeText(texto);
  } catch {
    ta.select();
    document.execCommand('copy');
  }
  mostrarToast('Texto copiado para a área de transferência!');
}

export function setupExportListeners() {
  $('btnExportarAgenda')?.addEventListener('click', abrirModalExportar);
  $('btnExecutarExport')?.addEventListener('click', executarExport);
  $('btnCopiarExport')?.addEventListener('click', copiarTexto);

  $('expFormato')?.addEventListener('change', () => {
    $('btnCopiarExport').classList.add('hidden');
    $('expResultado').value = '';
  });

  $('btnExpEscTodos')?.addEventListener('click', () => toggleChips('expEscaloesBox', true));
  $('btnExpEscLimpar')?.addEventListener('click', () => toggleChips('expEscaloesBox', false));
  $('btnExpTiposTodos')?.addEventListener('click', () => toggleChips('expTiposBox', true));
  $('btnExpTiposLimpar')?.addEventListener('click', () => toggleChips('expTiposBox', false));
}