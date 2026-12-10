import { apiRequest } from '../core/api.js';
import { mostrarToast } from '../core/ui.js';
import {
  state,
  obterEstiloTag,
  obterCorCartao,
  calcularCorTextoContraste,
  formatarDataLocal,
  formatarHoraLocal,
  somarUmaHora
} from './state.js';

export function inicializarCalendario({ onSelectSlot, onClickEvent, onConflictReload }) {
  const calendarEl = document.getElementById('calendar');

  state.calendar = new FullCalendar.Calendar(calendarEl, {
    locale: 'pt',
    initialView: 'timeGridWeek',
    headerToolbar: {
      left: 'prev,next today',
      center: 'title',
      right: 'dayGridMonth,timeGridWeek,timeGridDay'
    },
    slotMinTime: '08:00:00',
    slotMaxTime: '24:00:00',
    allDaySlot: false,
    editable: true,
    selectable: true,
    nowIndicator: true,
    height: '100%',
    events: mapearEventosFiltrados(),

    eventContent: (arg) => {
      const ev = arg.event.extendedProps.raw;
      const tagLabel = ev.escalao || ev.tipo;
      const tagStyle = obterEstiloTag(tagLabel);

      let mainTitle = '';
      if (ev.source === 'DESPORTO') {
        mainTitle = (ev.visitado && ev.visitante) ? `${ev.visitado} vs ${ev.visitante}` : (ev.observacao || ev.tipo);
      } else {
        mainTitle = ev.observacao || ev.tipo;
      }

      const container = document.createElement('div');
      container.className = 'fc-custom-card';
      container.innerHTML = `
        <div class="fc-card-top">
          <span class="fc-tag-badge" style="background:${tagStyle.bg}; color:${tagStyle.text};">${tagLabel}</span>
          <span class="fc-card-time">${arg.timeText}</span>
        </div>
        <div class="fc-card-title">${mainTitle}</div>
        ${ev.local ? `<div class="fc-card-loc">📍 ${ev.local}</div>` : ''}
      `;
      return { domNodes: [container] };
    },

    select: (info) => {
      const dataStr = info.startStr.slice(0, 10);
      const hIni = info.startStr.includes('T') ? info.startStr.slice(11, 16) : '19:00';
      const hFim = info.endStr.includes('T') ? info.endStr.slice(11, 16) : '20:30';
      onSelectSlot(dataStr, hIni, hFim);
      state.calendar.unselect();
    },

    eventClick: (info) => {
      onClickEvent(info.event.extendedProps.raw);
    },

    eventDrop: async (info) => {
      await atualizarHorarioViaDrag(info, onConflictReload);
    },

    eventResize: async (info) => {
      await atualizarHorarioViaDrag(info, onConflictReload);
    }
  });

  state.calendar.render();
}

export function mapearEventosFiltrados() {
  return state.allEvents
    .filter(ev => {
      if (!ev.data) return false;

      if (state.selectedEscaloes.length > 0) {
        const escEv = (ev.escalao || '').toLowerCase();
        const matchEsc = state.selectedEscaloes.some(sel => escEv.includes(sel.toLowerCase()));
        if (!matchEsc) return false;
      }

      if (state.selectedTipos.length > 0) {
        const tipoEv = (ev.tipo || '').toLowerCase();
        const matchTipo = state.selectedTipos.some(sel => tipoEv === sel.toLowerCase());
        if (!matchTipo) return false;
      }

      return true;
    })
    .map(ev => {
      const hIni = ev.horaInicio || '09:00';
      const hFim = ev.horaFim || somarUmaHora(hIni);
      const bg = obterCorCartao(ev);

      return {
        id: ev.id,
        title: ev.escalao,
        start: `${ev.data}T${hIni}:00`,
        end: `${ev.data}T${hFim}:00`,
        backgroundColor: bg,
        textColor: calcularCorTextoContraste(bg),
        extendedProps: { raw: ev }
      };
    });
}

export function aplicarFiltrosCalendario() {
  if (!state.calendar) return;
  state.calendar.removeAllEvents();
  state.calendar.addEventSource(mapearEventosFiltrados());
}

async function atualizarHorarioViaDrag(info, onConflictReload) {
  const ev = { ...info.event.extendedProps.raw };
  const start = info.event.start;
  const end = info.event.end || new Date(start.getTime() + 3600000);

  const expectedLastMod = ev.ultimaModificacao || '';
  ev.data = formatarDataLocal(start);
  ev.horaInicio = formatarHoraLocal(start);
  ev.horaFim = formatarHoraLocal(end);

  mostrarToast('A guardar novo horário...');
  const resp = await apiRequest({
    modulo: 'EVENTOS',
    action: 'saveEvent',
    event: ev,
    expectedLastMod
  });

  if (resp.status === 'success') {
    const idx = state.allEvents.findIndex(item => item.id === ev.id);
    if (idx !== -1) state.allEvents[idx] = resp.event;
    info.event.setExtendedProp('raw', resp.event);
    mostrarToast('Horário atualizado no Sheets!');
  } else if (resp.status === 'conflict') {
    info.revert();
    alert(`Conflito de edição: ${resp.message}\nA agenda vai ser sincronizada com a versão mais recente.`);
    if (onConflictReload) await onConflictReload();
  } else {
    info.revert();
    mostrarToast('Erro ao guardar: ' + resp.message);
  }
}