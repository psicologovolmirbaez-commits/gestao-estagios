// "Minha agenda", do estagiário: os avisos de supervisão e a agenda.
import { esc } from '../base/dom.js?v=86';
import { telaDaAgenda } from './agenda.js?v=86';
import { aindaVale, avisoSup, desfeitas, guardaVistas, podePedir, supervisoes } from './avisos-supervisao.js?v=86';
import { espera, lido } from './lido.js?v=86';
import { grupo } from './pecas-relatorio.js?v=86';

// Relatório devolvido: o aviso fica até o aluno enviar a correção.
const avisoRelatorio = () => {
  const l = grupo(lido.relatorios || [], 'Devolvido');
  return l.length
    ? `<div class="avsup t-av"><b>${l.length === 1 ? 'Relatório para corrigir: ' + esc(l[0].titulo) : l.length + ' relatórios para corrigir'}</b><button class="link" data-ir="meus">Ver<span class="vh"> em Meus relatórios</span></button></div>`
    : '';
};
export const agenda = () => {
  guardaVistas();
  return telaDaAgenda(espera, avisoRelatorio() + avisoSup());
};
export const acaoAgenda = () =>
  !lido.semana?.supervisoes
    ? ''
    : podePedir()
      ? '<button class="pri" data-sup="1">Pedir supervisão</button>'
      : supervisoes().some(aindaVale) || desfeitas().length
        ? '<button data-sup="1">Minhas supervisões</button>'
        : '';
