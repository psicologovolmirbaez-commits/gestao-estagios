// Avisos de supervisão na agenda do estagiário: cancelada, excluída, recusada e confirmada.
import { dataBr, hoje } from '../base/datas.js?v=85';
import { esc } from '../base/dom.js?v=85';
import { pinta } from '../base/estado.js?v=85';
import { abreDialogo } from '../base/formulario.js?v=85';
import { lido } from './lido.js?v=85';

// Avisos de supervisão, do mais ao menos importante. A cancelada só avisa quando não foi o próprio estagiário quem cancelou, e a excluída, só quando ele já a conhecia.
const AVISOS = [
    ['Cancelada', 't-mal'],
    ['Excluída', 's0'],
    ['Recusada', 't-av'],
    ['Confirmada', 't-ok'],
  ],
  tomSup = s => AVISOS.find(a => a[0] === s.situacao)[1];
const comAviso = () =>
  AVISOS.flatMap(([sit]) =>
    supervisoes().filter(s => s.situacao === sit && s.data >= hoje() && (sit === 'Cancelada' ? s.avisar : sit !== 'Excluída' || jaVistas().includes(s.id))),
  );
export const desfeitas = () => comAviso().filter(s => s.situacao !== 'Confirmada');
// O "Entendi" fica só neste navegador. A chave leva a situação e o horário: se um deles mudar, o aviso volta.
let lidos = [],
  vistas = [];
// As supervisões que já apareceram neste navegador. Se uma delas for excluída por erro de registro, o estagiário precisa saber; se nunca apareceu, some sem aviso.
const jaVistas = () => {
  try {
    return JSON.parse(localStorage.supVistas || '[]');
  } catch (_) {
    return vistas;
  }
};
export function guardaVistas() {
  if (!lido.semana) return;
  const l = jaVistas(),
    n = supervisoes()
      .filter(s => aindaVale(s) || l.includes(s.id))
      .map(s => s.id);
  if (n.join() !== l.join()) {
    vistas = n;
    try {
      localStorage.supVistas = JSON.stringify(n);
    } catch (_) {
      /* vale até fechar a página */
    }
  }
}
export const aindaVale = s => s.data >= hoje() && ['Pedida', 'Confirmada'].includes(s.situacao);
const chave = s => [s.id, s.situacao, s.data, s.hora].join(' ');
const jaLidos = () => {
  try {
    return JSON.parse(localStorage.supLidas || '[]');
  } catch (_) {
    return lidos;
  }
};
const novas = () => {
  const l = jaLidos();
  return comAviso().filter(s => !l.includes(chave(s)));
};
export const entendi = () => {
  lidos = comAviso().map(chave);
  try {
    localStorage.supLidas = JSON.stringify(lidos);
  } catch (_) {
    /* vale até fechar a página */
  }
  pinta();
};
// Só o estágio específico pede supervisão. No básico, quem marca é o psicólogo.
export const podePedir = () => /específico/i.test(lido.semana?.tipo || '');
const ERRO = 'Houve um erro no registro. Não é um cancelamento.';
export const itemAviso = s =>
  `<li class="rec"><b>${diaCurto(s.data)}, às ${esc(s.hora)}</b><span class="tag ${tomSup(s)}">${s.situacao}</span>${s.resposta || s.situacao !== 'Confirmada' ? `<p>${s.situacao === 'Excluída' ? ERRO + (podePedir() ? ' Se precisar, peça outro horário.' : '') : esc(s.resposta) || 'Sem recado.'}</p>` : ''}</li>`;
// Uma linha só, com qualquer número de avisos: o mais importante primeiro e a cor dele.
export function avisoSup() {
  const l = novas();
  if (!l.length) return '';
  const s = l[0],
    sit = s.situacao.toLowerCase(),
    n = l.filter(x => x.situacao === s.situacao).length,
    resto = l.length - n;
  return `<div class="avsup ${tomSup(s)}"><b>${l.length === 1 ? `${sit === 'excluída' ? 'Excluída por erro de registro' : 'Supervisão ' + sit}: ${dataBr(s.data).slice(0, 5)}, ${esc(s.hora)}` : (n === 1 ? `1 supervisão ${sit}` : `${n} supervisões ${sit}s`) + (sit === 'excluída' && !resto ? ' por erro' : '') + (resto ? ` e mais ${resto} ${resto === 1 ? 'aviso' : 'avisos'}` : '')}</b><button class="link" data-supaviso="1">Ver<span class="vh"> os avisos</span></button></div>`;
}
export function verAvisos() {
  const l = novas(),
    pede = podePedir() && l.some(s => s.situacao !== 'Confirmada');
  if (!l.length) return;
  abreDialogo(
    `<div><h2 id="dt">${l.length === 1 ? 'Supervisão ' + l[0].situacao.toLowerCase() : 'Avisos de supervisão'}</h2><ul class="ver">${l.map(itemAviso).join('')}</ul><p class="none">Até o dia passar, você encontra ${l.length === 1 ? 'este aviso' : 'estes avisos'} em “${podePedir() ? 'Pedir supervisão' : 'Minhas supervisões'}”.</p><div class="act">${pede ? '<button data-sup="1" data-entendi="1">Pedir outro horário</button>' : ''}<button class="pri r" data-entendi="1">Entendi</button></div></div>`,
  );
}
export const supervisoes = () => lido.semana?.supervisoes || [];
export const diaCurto = d => {
  const [a, m, x] = d.split('-').map(Number);
  return (
    new Date(a, m - 1, x)
      .toLocaleDateString('pt-BR', { weekday: 'short' })
      .replace('.', '')
      .replace(/^./, c => c.toUpperCase()) +
    ', ' +
    dataBr(d).slice(0, 5)
  );
};
