// Cartões e linhas dos eventos, no calendário do administrador e na agenda do estagiário.
import { dataBr } from '../base/datas.js?v=83';
import { esc, ico } from '../base/dom.js?v=83';
import { EXCECOES } from '../regras/opcoes.js?v=83';

export const fora = e => EXCECOES.includes(e.situacao),
  contaEventos = l => {
    const a = l.filter(e => e.situacao).length,
      s = l.filter(e => e.sup).length,
      r = l.length - a - s;
    return [
      a ? a + (a === 1 ? ' atendimento' : ' atendimentos') : '',
      s ? s + (s === 1 ? ' supervisão' : ' supervisões') : '',
      r ? r + (r === 1 ? ' reunião' : ' reuniões') : '',
    ]
      .filter(Boolean)
      .join(', ')
      .replace(/, ([^,]*)$/, ' e $1');
  };
const marca = s =>
  s === 'Realizado'
    ? `<span class="ok" role="img" aria-label="Realizado" title="Realizado">${ico('M5 12.5l4.5 4.5L19 7.5')}</span>`
    : EXCECOES.includes(s)
      ? `<span>${s}</span>`
      : '';
export const classeDoEvento = (e, linha) =>
  `ev ${linha ? 'li' : ''} ${esc(e.clinica)} ${e.situacao ? '' : 'reu'} ${fora(e) ? 'off' : ''} ${e.sup === 'Pedida' ? 'pedida' : ''}`;
export const mioloDoEvento = (e, quando) =>
  `<span class="eh">${esc(quando)}</span><span class="es">${e.sup === 'Pedida' ? '<span>Pedida</span>' : marca(e.situacao)}</span><b>${esc(e.titulo)}</b><span class="eq">${esc(e.quem || '')}</span>`;
// Um evento na agenda: cartão ou, com "linha", uma linha curta. Só abre a ficha na agenda do administrador.
export function evento(e, quando, linha) {
  const t = e.abre ? 'button' : 'div',
    txt = [quando, e.titulo, e.papel || e.quem, e.situacao, e.sup].filter(Boolean).join(', ');
  return `<${t} class="${classeDoEvento(e, linha)}" title="${esc(txt)}" ${linha && e.abre ? `aria-label="${esc(txt)}"` : ''} ${e.abre ? `data-ver="${e.abre}" data-id="${esc(e.id)}"` : ''}>${linha ? `${esc(e.hora || '')} <b>${esc(linha)}</b>` : mioloDoEvento(e, quando)}</${t}>`;
}
// Na semana, todo evento tem o mesmo cartão de duas linhas: hora, quem atende e situação; embaixo, o paciente. O resto fica no title e na ficha.
export const cartao = e => {
  const txt = [e.hora, e.titulo, e.papel || e.quem, e.situacao, e.sup].filter(Boolean).join(', ');
  return `<button class="${classeDoEvento(e)} cp" title="${esc(txt)}" aria-label="${esc(txt)}" data-ver="${e.abre}" data-id="${esc(e.id)}"><span class="eh">${esc(e.hora || '')}</span><span class="eq">${esc(e.curto)}</span><span class="es">${e.sup === 'Pedida' ? '<span>Pedida</span>' : marca(e.situacao)}</span><b>${esc(e.titulo)}</b></button>`;
};
export const linhaDoEvento = i => esc(dataBr(i.data) + (i.hora ? ', ' + i.hora : '') + (i.paciente ? ', ' + i.paciente : ''));
