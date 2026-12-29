// Reabrir um estágio encerrado.
import { mostraErro } from '../base/campo.js?v=65';
import { dataBr } from '../base/datas.js?v=65';
import { fecha } from '../base/dialogo.js?v=65';
import { $, BOTAO_FECHAR, esc, toast } from '../base/dom.js?v=65';
import { estado } from '../base/estado.js?v=65';
import { FALHA, gravaNoExemplo, servico } from '../servicos/gravar.js?v=65';
import { linhaDoEvento } from './eventos.js?v=65';
import { historico } from './historico.js?v=65';

// Reabrir um estágio encerrado por engano. O banco diz o que pode voltar para a agenda e por que o resto não pode; a tela mostra e pede a confirmação.
let reabertura = null;
const origemEv = i =>
  i.colecao === 'reunioes'
    ? 'Reunião ' + (i.tipo || '').toLowerCase()
    : i.colecao === 'supervisoes'
      ? i.situacao === 'Pedida'
        ? 'Pedido de supervisão'
        : 'Supervisão confirmada'
      : i.cancelado
        ? 'Atendimento cancelado'
        : 'Em conjunto, ficou com o psicólogo';
const textoReabre = n => (n ? 'Reabrir e devolver ' + n : 'Reabrir estágio');
export async function abreReabre(id, versao = estado.servicos?.versao('estagiarios', id), erro = '', tirados = []) {
  const x = estado.dados.estagiarios.find(e => e.id === id);
  if (!x) return;
  const eu = (reabertura = { id, versao }),
    fim = b => `<div class="act"><button type="button" class="r" data-volta>Voltar</button>${b}</div>${BOTAO_FECHAR.replace('data-fecha="1"', 'data-volta')}`;
  const mostra = h => {
    $('dlg2').innerHTML = `<form id="freabre" class="saida"><h2 id="dt2">Reabrir estágio</h2>${h}</form>`;
    if (!$('dlg2').open) $('dlg2').showModal();
    $('dlg2').scrollTop = 0;
  };
  if (!$('dlg2').open) mostra('<p role="status">Conferindo a agenda…</p>' + fim(''));
  let r = { itens: [] };
  if (!estado.demo)
    try {
      r = await servico().reabertura(id);
    } catch (e) {
      if (reabertura === eu && $('dlg2').open)
        mostra(`<p class="err" role="alert">${esc(e?.m || 'Não foi possível conferir a agenda. Verifique a conexão e tente de novo.')}</p>` + fim(''));
      return;
    }
  if (reabertura !== eu || !$('dlg2').open) return;
  eu.marca = r.marca ?? null;
  const chave = i => i.colecao + '/' + i.id,
    pode = r.itens.filter(i => !i.motivo),
    nao = r.itens.filter(i => i.motivo),
    marcados = pode.filter(i => !tirados.includes(chave(i))).length;
  mostra(
    `<p><b>${esc(x.nome)}</b> volta a ficar “Ativo” e recupera o acesso ao sistema.${x.encerrado ? ` A data de término, ${dataBr(x.encerrado)}, é apagada.` : ''}</p><p class="guarda">Use só para corrigir um encerramento feito por engano. Para outro estágio da mesma pessoa, use “Novo estágio”.</p>` +
      (r.itens.length ? '' : '<p>Nenhum compromisso mudou com o encerramento.</p>') +
      (pode.length
        ? `<section><h3>${pode.length === 1 ? 'Pode voltar' : 'Podem voltar'} (${pode.length})</h3><p>O horário continua livre. Desmarque o que não deve voltar.</p><ul>${pode.map(i => `<li class="dev"><span>${linhaDoEvento(i)}<small>${esc(origemEv(i))}</small></span><label><input type="checkbox" name="devolver" value="${esc(chave(i))}" ${tirados.includes(chave(i)) ? '' : 'checked'}>Devolver</label></li>`).join('')}</ul></section>`
        : '') +
      (nao.length
        ? `<section><h3>${nao.length === 1 ? 'Não pode voltar' : 'Não podem voltar'} (${nao.length})</h3><p>${nao.length === 1 ? 'Continua como está' : 'Continuam como estão'}. Se precisar, remarque pela agenda.</p><ul>${nao.map(i => `<li class="dev"><span>${linhaDoEvento(i)}<small>${esc(i.motivo)}</small></span></li>`).join('')}</ul></section>`
        : '') +
      `<p class="err" id="ferro2" role="alert" ${erro ? '' : 'hidden'}>${esc(erro)}</p>` +
      fim(`<button class="pri" id="reabre">${textoReabre(marcados)}</button>`),
  );
  if (erro) mostraErro($('ferro2'), erro);
}
$('dlg2').addEventListener('change', e => {
  if (e.target.name === 'devolver') $('reabre').textContent = textoReabre(e.target.form.querySelectorAll('[name=devolver]:checked').length);
});
$('dlg2').addEventListener('close', () => {
  reabertura = null;
});
$('dlg2').addEventListener('submit', async e => {
  if (e.target.id !== 'freabre') return;
  e.preventDefault();
  const s = reabertura,
    b = e.submitter,
    x = s && estado.dados.estagiarios.find(y => y.id === s.id),
    l = [...e.target.querySelectorAll('[name=devolver]')];
  if (!x || !b) return;
  b.disabled = true;
  try {
    const n = estado.demo
      ? (gravaNoExemplo('estagiarios', x.id, { ...x, status: 'Ativo', encerrado: '' }), 0)
      : await servico().reabrir(
          s.id,
          s.versao,
          s.marca,
          l.filter(i => i.checked).map(i => i.value),
        );
    fecha();
    toast('Estágio reaberto.' + (n ? ` ${n === 1 ? '1 compromisso voltou' : n + ' compromissos voltaram'} para a agenda.` : ''));
    if (estado.tela === 'historico') historico.le(true);
  } catch (er) {
    if (reabertura === s)
      abreReabre(
        s.id,
        s.versao,
        er?.m || FALHA,
        l.filter(i => !i.checked).map(i => i.value),
      );
  }
});
