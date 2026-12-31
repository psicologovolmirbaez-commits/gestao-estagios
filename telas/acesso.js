// Até quando o aluno que já saiu ainda entra no sistema.
import { mostraErro } from '../base/campo.js?v=82';
import { dataBr, hoje } from '../base/datas.js?v=82';
import { $, BOTAO_FECHAR, esc, toast } from '../base/dom.js?v=82';
import { estado } from '../base/estado.js?v=82';
import { FALHA, gravaNoExemplo, servico } from '../servicos/gravar.js?v=82';
import { abreFicha } from './ficha.js?v=82';

export function formAcesso(id) {
  const x = estado.dados.estagiarios.find(e => e.id === id);
  if (!x) return;
  $('dlg2').innerHTML =
    `<form id="facesso" class="saida" data-id="${esc(id)}"><h2 id="dt2">Acesso do aluno</h2><p><b>${esc(x.nome)}</b> vê horas, notas, “Meus dados” e materiais de estudo, e ainda pode lançar horas do período do estágio e enviar relatórios.</p><fieldset><label class="f">Pode entrar até<input type="date" name="ate" required min="${hoje()}" value="${esc(x.acesso)}"></label></fieldset><p class="err" id="ferro2" role="alert" hidden></p><div class="act"><button type="button" class="r" data-volta>Voltar</button><button class="pri">Salvar</button></div>${BOTAO_FECHAR.replace('data-fecha="1"', 'data-volta')}</form>`;
  if (!$('dlg2').open) $('dlg2').showModal();
  $('dlg2').scrollTop = 0;
}
$('dlg2').addEventListener('submit', async e => {
  if (e.target.id !== 'facesso') return;
  e.preventDefault();
  const id = e.target.dataset.id,
    ate = e.target.ate.value,
    b = e.submitter;
  if (!b) return;
  b.disabled = true;
  try {
    if (estado.demo) gravaNoExemplo('estagiarios', id, { ...estado.dados.estagiarios.find(x => x.id === id), acesso: ate });
    else await servico().acesso(id, ate);
    $('dlg2').close();
    abreFicha('estagiarios', id);
    toast(`O aluno pode entrar até ${dataBr(ate)}.`);
  } catch (er) {
    mostraErro($('ferro2'), er?.m || FALHA);
    b.disabled = false;
  }
});
