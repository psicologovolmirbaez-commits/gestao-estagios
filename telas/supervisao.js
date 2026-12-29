// Pedidos de supervisão, para o administrador.
import { agenda, daClinica, nomeDe } from '../base/cadastros.js?v=65';
import { mostraErro } from '../base/campo.js?v=65';
import { dataBr, iso, paraData } from '../base/datas.js?v=65';
import { fecha } from '../base/dialogo.js?v=65';
import { $, esc, tag, toast } from '../base/dom.js?v=65';
import { estado } from '../base/estado.js?v=65';
import { supervisaoVale } from '../regras/atendimento.js?v=65';
import { conflito } from '../regras/conflito.js?v=65';
import { avisoTermino } from '../regras/tempo.js?v=65';
import { FALHA, gravaNoExemplo, servico } from '../servicos/gravar.js?v=65';

// Pedidos de supervisão que ainda vão acontecer e esperam a resposta do psicólogo.
const pedidos = () => daClinica('supervisoes').filter(s => s.situacao === 'Pedida' && s.data >= iso(new Date()));
export const avisoDePedidos = () => {
  const n = pedidos().length;
  return n
    ? `<div class="cfg"><b>${n === 1 ? '1 pedido de supervisão espera' : n + ' pedidos de supervisão esperam'} sua resposta</b><button data-ir="supervisoes">Ver ${n === 1 ? 'pedido' : 'pedidos'}</button></div>`
    : '';
};
// O pedido depois do término previsto só recebe um aviso. Recusada ou cancelada, a data já não importa.
export const avisoDoTermino = s => (supervisaoVale(s) ? avisoTermino(estado.dados.estagiarios.find(e => e.id === s.estagiario)?.fim, s.data) : '');
export function listaPedidos() {
  const l = pedidos().sort((a, b) => (a.data + a.hora).localeCompare(b.data + b.hora));
  return l.length
    ? `<h2>Esperando sua resposta</h2><div class="lis">${l
        .map(
          s =>
            `<article><div><h3>${esc(nomeDe('estagiarios', s.estagiario))}</h3>${tag(s.clinica)}</div><p>${paraData(s.data)
              .toLocaleDateString('pt-BR', { weekday: 'long' })
              .replace(/^./, c =>
                c.toUpperCase(),
              )}, ${dataBr(s.data)}, às ${esc(s.hora)} · ${esc(s.forma)}</p>${s.obs ? `<p>${esc(s.obs)}</p>` : ''}${avisoDoTermino(s) ? `<p class="guarda av">${avisoDoTermino(s)}</p>` : ''}<div class="bar"><button class="pri" data-ver="supervisoes" data-id="${esc(s.id)}">Responder</button></div></article>`,
        )
        .join('')}</div><h2>Lista de supervisões</h2>`
    : '';
}
// Resposta ao pedido de supervisão. Confirmar confere os conflitos, porque a agenda pode ter mudado depois do pedido.
export async function respondeSup(f, b) {
  const x = estado.dados.supervisoes.find(s => s.id === f.dataset.id);
  if (!x || !b) return;
  const novo = { ...x, situacao: b.value, resposta: f.resposta.value.trim() },
    cf = conflito(agenda(), x.id, novo, 'supervisoes'),
    bs = [...f.querySelectorAll('button')];
  const diz = m => mostraErro($('ferro'), m);
  if (cf) return diz(cf.m);
  bs.forEach(y => (y.disabled = true));
  try {
    if (estado.demo) gravaNoExemplo('supervisoes', x.id, novo);
    else await servico().responder(x.id, novo.situacao, novo.resposta);
    fecha();
    toast(b.value === 'Confirmada' ? 'Supervisão confirmada.' : 'Pedido recusado.');
  } catch (e) {
    diz(e?.m || FALHA);
    bs.forEach(y => (y.disabled = false));
  }
}
