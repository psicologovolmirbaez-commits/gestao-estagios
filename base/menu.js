// Menu lateral, barra do celular e tema.
import { CADASTROS } from './cadastros.js?v=84';
import { $, ico } from './dom.js?v=84';
import { estado } from './estado.js?v=84';
import { MANUAL } from './manual.js?v=84';

export const TELAS_PROPRIAS = {
  manual: ['Manual do estagiário', MANUAL.local],
  relatorios: ['Relatórios recebidos', 'Avaliação dos relatórios enviados pelos estagiários'],
  convites: ['Convites', 'Entrada dos estagiários e política de uso'],
  historico: ['Histórico', 'Quem mudou cada cadastro e cópia de segurança dos dados'],
  meus: ['Meus relatórios', 'Envio, situação, notas e comentários'],
  horas: ['Minhas horas', 'Registro das atividades do estágio'],
  dados: ['Meus dados', 'Mantenha o seu contato atualizado'],
  agenda: ['Minha agenda', 'Seus atendimentos, reuniões e supervisões'],
};
const ICONES = {
  dados: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4 21c0-4 3.500-6 8-6s8 2 8 6',
  manual: 'M6 3h11a1 1 0 0 1 1 1v16H7a2 2 0 0 1-2-2V4a1 1 0 0 1 1-1M5 18a2 2 0 0 1 2-2h11M9 7h5M9 10h5',
  relatorios: 'M6 3h9l4 4v14H6zM15 3v4h4M9 13l2 2 4-4',
  meus: 'M6 3h9l4 4v14H6zM15 3v4h4M9 13l2 2 4-4',
  convites: 'M3 6h18v12H3zM3 7l9 7 9-7',
  historico: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM12 8v4l3 2',
  semana: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  estagiarios: 'M12 4l9 4-9 4-9-4zM7 10.5v5c3 2 7 2 10 0v-5M21 8v6',
  faculdades: 'M4 9l8-5 8 5M4 9h16M6 9v8M10 9v8M14 9v8M18 9v8M4 20h16',
  horas: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 7v5l3 2',
  pacientes: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4 20c0-6 16-6 16 0',
  atendimentos: 'M4 5h16v11H11l-4 4v-4H4zM8 9h8M8 12h5',
  reunioes: 'M7 4h10v16H7zM10 8h4M10 12h4M10 16h2',
  estudos: 'M4 5c4-1 6 0 8 2 2-2 4-3 8-2v13c-4-1-6 0-8 2-2-2-4-3-8-2zM12 7v13',
};
ICONES.agenda = ICONES.semana;
ICONES.supervisoes = 'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6M3 19c0-5 12-5 12 0M16 5h5v5M21 5l-5 5';
export const SUBTITULOS = {
  estagiarios: 'Fichas, horas cumpridas e contato de urgência',
  faculdades: 'Lista do cadastro, portal e contato da coordenação',
  pacientes: 'Clínica, encarregado e situação de cada um',
  atendimentos: 'Agenda, situação e encarregados',
  supervisoes: 'Encontros para revisar atendimentos com o estágio específico',
  reunioes: 'Encontros semanais e mensais de cada clínica',
  estudos: 'Livros, vídeos e links para a turma',
};
export function pintaTema() {
  const a = document.documentElement.dataset.tema || 'claro';
  $('tema').innerHTML = [
    ['claro', 'Claro', 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1 1M18 18l1 1M19 5l-1 1M6 18l-1 1'],
    ['escuro', 'Escuro', 'M20 14A8 8 0 1 1 10 4a7 7 0 0 0 10 10z'],
  ]
    .map(([k, n, i]) => `<button data-tema="${k}" aria-pressed="${k === a}" title="Tema ${n.toLowerCase()}">${ico(i)}<span>${n}</span></button>`)
    .join('');
}
// No computador, o menu pode ficar só com os ícones. No celular, há uma barra embaixo e o menu completo abre em "Mais".
const MENU = [
    ['Agenda', [['semana', 'Calendário'], ['atendimentos'], ['supervisoes'], ['reunioes']]],
    ['Pessoas', [['estagiarios'], ['pacientes'], ['faculdades']]],
    ['Acompanhamento', [['relatorios', 'Relatórios'], ['estudos']]],
    [
      'Administração',
      [
        ['convites', 'Convites'],
        ['historico', 'Histórico'],
      ],
    ],
  ],
  BARRA = ['semana', 'estagiarios', 'pacientes', 'relatorios'];
const MENU_EST = [
    ['', [['agenda', 'Minha agenda'], ['meus', 'Meus relatórios'], ['horas', 'Minhas horas'], ['estudos'], ['dados', 'Meus dados'], ['manual', 'Manual']]],
  ],
  BARRA_EST = ['agenda', 'meus', 'horas', 'estudos'],
  // Quem já saiu não tem mais agenda.
  MENU_SAIU = [['', MENU_EST[0][1].filter(([k]) => k !== 'agenda')]],
  BARRA_SAIU = ['meus', 'horas', 'estudos', 'dados'],
  CURTO = { agenda: 'Agenda', meus: 'Relatórios', horas: 'Horas', dados: 'Dados' };
export function trocaTema(t) {
  const r = document.documentElement;
  if (t === 'escuro') r.dataset.tema = 'escuro';
  else delete r.dataset.tema;
  try {
    localStorage.tema = r.dataset.tema || '';
  } catch (_) {}
  pintaTema();
  $('tema').querySelector('[aria-pressed=true]').focus();
}
export function recolheMenu() {
  const r = document.documentElement,
    de = $('lado').offsetWidth;
  if (r.dataset.menu) delete r.dataset.menu;
  else r.dataset.menu = 'min';
  moveMenu(de);
  try {
    localStorage.menu = r.dataset.menu || '';
  } catch (_) {}
  pintaRecolhe();
}
export function pintaMenu() {
  const g = estado.adm ? MENU : estado.acesso ? MENU_SAIU : MENU_EST,
    b = estado.adm ? BARRA : estado.acesso ? BARRA_SAIU : BARRA_EST,
    nome = ([k, n]) => n || CADASTROS[k].n,
    at = k => (k === estado.tela ? 'aria-current="page"' : '');
  $('nav').innerHTML = g
    .map(
      ([t, l]) =>
        `<div class="gr">${t ? `<p>${t}</p>` : ''}${l.map(i => `<a href="#${i[0]}" class="${b.includes(i[0]) ? 'nabarra' : ''}" title="${nome(i)}" ${at(i[0])}>${ico(ICONES[i[0]])}<span>${nome(i)}</span></a>`).join('')}</div>`,
    )
    .join('');
  $('barra').innerHTML =
    b.map(k => `<a href="#${k}" ${at(k)}><i>${ico(ICONES[k])}</i>${CURTO[k] || nome(g.flatMap(x => x[1]).find(i => i[0] === k))}</a>`).join('') +
    `<button id="abremenu" class="${b.includes(estado.tela) ? '' : 'on'}" aria-expanded="false" aria-controls="lado"><i>${ico('M5 7h14M5 12h14M5 17h14')}</i>Mais</button>`;
}
export function pintaRecolhe() {
  const m = document.documentElement.dataset.menu === 'min',
    t = m ? 'Expandir o menu' : 'Minimizar o menu',
    b = $('recolhe');
  b.setAttribute('aria-expanded', !m);
  b.setAttribute('aria-label', t);
  b.title = t;
}
// A tela é refeita uma vez só, já na largura final. O deslize usa transform no conteúdo e largura apenas no menu, para não pesar.
function moveMenu(de) {
  if (matchMedia('(prefers-reduced-motion:reduce)').matches) return;
  const l = $('lado'),
    c = $('corpo'),
    t = $('tema'),
    o = { duration: 180, easing: 'ease-out' };
  for (const e of [l, c, t]) e.getAnimations().forEach(a => a.cancel());
  const para = l.offsetWidth;
  if (de === para) return;
  l.animate([{ width: de + 'px' }, { width: para + 'px' }], o);
  c.animate([{ transform: `translateX(${de - para}px)` }, { transform: 'none' }], o);
  t.animate([{ opacity: 0 }, { opacity: 1 }], o);
}
export function menuCel(abre) {
  const l = $('lado');
  if (l.classList.contains('aberto') === abre) return;
  l.classList.toggle('aberto', abre);
  $('veu').hidden = !abre;
  $('corpo').inert = abre;
  $('abremenu')?.setAttribute('aria-expanded', abre);
  if (abre) l.querySelector('nav a:not(.nabarra)')?.focus();
  else $('abremenu')?.focus();
}
$('veu').addEventListener('click', () => menuCel(false));
addEventListener('keydown', e => {
  if (e.key === 'Escape') menuCel(false);
});
