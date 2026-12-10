export const state = {
  allEvents: [],
  dbLists: {},
  colorRules: { escaloes: {}, tipos: {} },
  calendar: null,
  selectedEscaloes: [],
  selectedTipos: [],
  isModalOpen: false
};

export const TAG_COLORS = [
  { bg: '#fef08a', text: '#854d0e' },
  { bg: '#bbf7d0', text: '#166534' },
  { bg: '#bfdbfe', text: '#1e40af' },
  { bg: '#fecaca', text: '#991b1b' },
  { bg: '#e9d5ff', text: '#6b21a8' },
  { bg: '#fed7aa', text: '#9a3412' },
  { bg: '#fbcfe8', text: '#9d174d' },
  { bg: '#99f6e4', text: '#115e59' }
];

export function obterListaEscaloesUnica() {
  const base = state.dbLists['Escalões'] || [];
  return Array.from(new Set([...base, 'Direção', 'Outros Assuntos']));
}

export function calcularCorTextoContraste(hex) {
  if (!hex || !hex.startsWith('#') || hex.length < 7) return '#ffffff';
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  const luminancia = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminancia > 0.62 ? '#1e293b' : '#ffffff';
}

export function obterEstiloTag(texto) {
  const corTag = state.colorRules.escaloes?.[texto];
  if (corTag) {
    return { bg: corTag, text: calcularCorTextoContraste(corTag) };
  }
  if (texto === 'Direção') return { bg: '#f3e8ff', text: '#6b21a8' };
  if (texto === 'Outros Assuntos') return { bg: '#ffedd5', text: '#9a3412' };
  if (!texto) return { bg: '#f1f5f9', text: '#334155' };

  let hash = 0;
  for (let i = 0; i < texto.length; i++) hash = texto.charCodeAt(i) + ((hash << 5) - hash);
  return TAG_COLORS[Math.abs(hash) % TAG_COLORS.length];
}

export function obterCorCartao(ev) {
  if (ev.cor) return ev.cor;

  const corTipo = state.colorRules.tipos?.[ev.tipo];
  if (corTipo) return corTipo;

  const estado = (ev.estado || '').toLowerCase();
  const tipo = (ev.tipo || '').toLowerCase();
  if (estado.includes('cancelado') || estado.includes('adiado')) return '#d50000';
  if (tipo.includes('jogo') || tipo.includes('torneio')) return '#0b8043';
  if (ev.source === 'DIRECAO') return '#8e24aa';
  if (ev.source === 'OUTROS') return '#e67c73';
  return '#1a73e8';
}

export function formatarDataLocal(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function formatarHoraLocal(d) {
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function somarUmaHora(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  const novaH = Math.min(h + 1, 23).toString().padStart(2, '0');
  return `${novaH}:${String(m || 0).padStart(2, '0')}`;
}