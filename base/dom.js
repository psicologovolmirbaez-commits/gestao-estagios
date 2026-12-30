// Peças de tela usadas em todo o sistema.
import { CLINICAS } from '../regras/opcoes.js?v=77';

export const $ = i => document.getElementById(i),
  esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
// Clínica aparece com um ponto da cor dela; situação, como etiqueta.
const TOM = {
  Ativo: 't-ok',
  'Em tratamento': 't-ok',
  Realizado: 't-ok',
  'Aguardando autorização': 't-av',
  'Aguardando o aluno': 't-av',
  Faltou: 't-mal',
  Pedida: 't-av',
  Confirmada: 't-ok',
  Recusada: 't-mal',
};
export const tag = v => (CLINICAS.includes(v) ? `<span class="cl ${v}"><i class="pt"></i>${v}</span>` : `<span class="tag ${TOM[v] || ''}">${esc(v)}</span>`);
export const ico = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
// estagiário novo só entra por convite: ele mesmo preenche a ficha
export const BOTAO_FILTROS = `<button id="filtra" aria-expanded="false" aria-label="Mostrar filtros">${ico('M4 7h16M7 12h10M10 17h4')}</button>`;
// Computador ou tela larga. No celular, a agenda e o menu mudam.
export const telaGrande = matchMedia('(min-width:901px)');
export const seta = (at, l, d) => `<button class="q" ${at} aria-label="${l}" title="${l}">${ico(d)}</button>`,
  SETA_ANTES = 'M15 5l-7 7 7 7',
  SETA_DEPOIS = 'M9 5l7 7-7 7';
export const BOTAO_FECHAR = `<button type="button" class="x" data-fecha="1" aria-label="Fechar">${ico('M6 6l12 12M18 6L6 18')}</button>`;
let relogioToast;
export function toast(t, fn) {
  clearTimeout(relogioToast);
  $('toast').innerHTML = `<span>${esc(t)}</span>${fn ? '<button>Desfazer</button>' : ''}`;
  $('toast').hidden = false;
  if (fn)
    $('toast').querySelector('button').onclick = () => {
      $('toast').hidden = true;
      fn();
    };
  relogioToast = setTimeout(() => ($('toast').hidden = true), 7000);
}
