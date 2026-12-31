// Pedidos de supervisão, para o administrador.
import { agenda, daClinica, nomeDe } from '../base/cadastros.js?v=85';
import { mostraErro } from '../base/campo.js?v=85';
import { dataBr, paraData } from '../base/datas.js?v=85';
import { fecha } from '../base/dialogo.js?v=85';
import { $, esc, tag, toast } from '../base/dom.js?v=85';
import { estado } from '../base/estado.js?v=85';
import { pedidoVencido, supervisaoVale } from '../regras/atendimento.js?v=85';
import { avisoReuniao, conflito } from '../regras/conflito.js?v=85';
import { avisoPeriodo } from '../regras/tempo.js?v=85';
import { FALHA, gravaNoExemplo, servico } from '../servicos/gravar.js?v=85';

// Pedidos de supervisão que esperam a resposta do psicólogo, também os que venceram sem ela.
export const pedidos = () => daClinica('supervisoes').filter(s => s.situacao === 'Pedida');
export const avisoVencido = s => (pedidoVencido(s) ? 'O horário deste pedido já passou. Confirme só se a supervisão aconteceu. Se não, recuse.' : '');
// O pedido antes do início ou depois do término previsto só recebe um aviso. Recusada ou cancelada, a data já não importa.
export const avisoDoTermino = s =>
  supervisaoVale(s)
    ? avisoPeriodo(
        estado.dados.estagiarios.find(e => e.id === s.estagiario),
        s.data,
      )
    : '';
// Reunião no horário do pedido: não impede a confirmação.
export const avisoDaReuniao = s => {
  const t = s.situacao === 'Pedida' ? avisoReuniao(agenda(), 'supervisoes', s.id, s) : '';
  return t && t + ' Você pode confirmar assim mesmo.';
};
export function listaPedidos() {
  const l = pedidos().sort((a, b) => (a.data + a.hora).localeCompare(b.data + b.hora));
  return l.length
    ? `<h2>Esperando sua resposta</h2><div class="lis">${l
        .map(
          s =>
            `<article><div><h3>${esc(nomeDe('estagiarios', s.estagiario))}</h3>${tag(s.clinica)}</div><p>${paraData(s.data)
              .toLocaleDateString('pt-BR', { weekday: 'long' })
              .replace(/^./, c => c.toUpperCase())}, ${dataBr(s.data)}, às ${esc(s.hora)} · ${esc(s.forma)}</p>${s.obs ? `<p>${esc(s.obs)}</p>` : ''}${[
              avisoVencido(s),
              avisoDoTermino(s),
              avisoDaReuniao(s),
            ]
              .filter(Boolean)
              .map(m => `<p class="guarda av">${esc(m)}</p>`)
              .join('')}<div class="bar"><button class="pri" data-ver="supervisoes" data-id="${esc(s.id)}">Responder</button></div></article>`,
        )
        .join('')}</div><h2>Lista de supervisões</h2>`
    : '';
}
// Resposta ao pedido de supervisão. Confirmar confere os conflitos, porque a agenda pode ter mudado depois do pedido.
// "refaz" é refazFicha(), de ficha.js, que já depende deste arquivo.
export async function respondeSup(f, b, refaz) {
  const x = estado.dados.supervisoes.find(s => s.id === f.dataset.id);
  if (!x || !b) return;
  const novo = { ...x, situacao: b.value, resposta: f.resposta.value.trim() },
    cf = conflito(agenda(), x.id, novo, 'supervisoes'),
    bs = [...f.querySelectorAll('button')],
    ficha = estado.ficha;
  const diz = m => mostraErro($('ferro'), m);
  if (cf) return diz(cf.m);
  bs.forEach(y => (y.disabled = true));
  try {
    if (estado.demo) gravaNoExemplo('supervisoes', x.id, novo);
    else await servico().responder(x.id, novo.situacao, novo.resposta, ficha?.versao ?? null);
    fecha();
    toast(b.value === 'Confirmada' ? 'Supervisão confirmada.' : 'Pedido recusado.');
  } catch (e) {
    // A resposta escrita continua no formulário.
    if (await refaz(ficha, e)) {
      const r = $('fresp')?.resposta;
      if (r) r.value = novo.resposta;
      return;
    }
    diz(e?.m || FALHA);
    bs.forEach(y => (y.disabled = false));
  }
}
