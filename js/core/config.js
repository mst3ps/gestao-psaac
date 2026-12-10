export const APP_CONFIG = {
  API_URL: 'https://script.google.com/macros/s/AKfycbzDQrNPsUrd3O7pWpP-eW2VUj1DQjhb7ISeh5VOn1sm9MDQuQhLe9lISFztgEFxeIdw/exec',
  CLIENT_ID: '735900957777-v8tr7pgf3ftvkv5df857fqpg6nq202i1.apps.googleusercontent.com',
  STORAGE_TOKEN_KEY: 'psaac_id_token',
  STORAGE_USER_KEY: 'psaac_user_profile',
  POLL_INTERVAL_MS: 60000
};

// Registo central de ferramentas do Portal PSAAC
// Para adicionar ou remover um módulo no futuro, basta editar este array.
export const MODULES_REGISTRY = [
  {
    id: 'EVENTOS',
    title: 'Gestão de Eventos',
    description: 'Calendário de treinos, jogos, direção e outros assuntos, com recorrência e exportação WhatsApp/PDF.',
    icon: '📅',
    url: 'eventos.html',
    status: 'ATIVO'
  },
  {
    id: 'ATLETAS',
    title: 'Atletas e Membros',
    description: 'Fichas de atletas, documentação, exame médico e registo de pagamentos em pré-aprovação.',
    icon: '🏃',
    url: 'atletas.html',
    status: 'BREVEMENTE'
  },
  {
    id: 'FINANCEIRO',
    title: 'Gestão Financeira',
    description: 'Aprovação de movimentos da tesouraria, folhas de caixa por utilizador e gestão de cláusulas.',
    icon: '💶',
    url: 'financeiro.html',
    status: 'BREVEMENTE'
  },
  {
    id: 'TREINADORES',
    title: 'Área Técnica / Treinadores',
    description: 'Convocatórias, presenças em treino, unidades de treino e notas técnicas por escalão.',
    icon: '📋',
    url: 'treinadores.html',
    status: 'BREVEMENTE'
  }
];