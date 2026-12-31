// A janela que confirma o que não tem volta: diz o que sai e só então mostra o botão vermelho.
import { mostraErro } from '../base/campo.js?v=85';
import { $, BOTAO_FECHAR } from '../base/dom.js?v=85';
import { FALHA } from '../servicos/gravar.js?v=85';

let pedido = null; // o que o botão vermelho faz
export function semVolta(titulo, corpo, botao, faz) {
  pedido = faz;
  $('dlg2').innerHTML =
    `<form id="fsemvolta" class="saida"><h2 id="dt2">${titulo}</h2>${corpo}<p class="err" id="ferro2" role="alert" hidden></p><div class="act"><button type="button" class="r" data-volta>Voltar</button><button class="perigo">${botao}</button></div>${BOTAO_FECHAR.replace('data-fecha="1"', 'data-volta')}</form>`;
  if (!$('dlg2').open) $('dlg2').showModal();
  $('dlg2').scrollTop = 0;
}
$('dlg2').addEventListener('close', () => {
  pedido = null;
});
$('dlg2').addEventListener('submit', async e => {
  if (e.target.id !== 'fsemvolta') return;
  e.preventDefault();
  const eu = pedido,
    b = e.submitter;
  if (!eu || !b) return;
  b.disabled = true;
  try {
    await eu();
  } catch (x) {
    b.disabled = false;
    if (pedido === eu) mostraErro($('ferro2'), x?.m || FALHA);
  }
});
