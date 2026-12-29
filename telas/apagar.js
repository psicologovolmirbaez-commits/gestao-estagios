// Apagar os dados pessoais de quem saiu, a pedido da pessoa. Não tem volta: por isso, a tela mostra antes o que sai e o que fica.
import { mostraErro } from '../base/campo.js?v=75';
import { $, BOTAO_FECHAR, esc, toast } from '../base/dom.js?v=75';
import { estado } from '../base/estado.js?v=75';
import { CAMPOS_APAGAVEIS } from '../regras/campos.js?v=75';
import { estagiosDe } from '../regras/estagio.js?v=75';
import { FALHA, gravaNoExemplo, servico } from '../servicos/gravar.js?v=75';
import { abreFicha } from './ficha.js?v=75';
import { historico } from './historico.js?v=75';
import { fimDaGuarda } from './saida.js?v=75';

let pedido = null; // o que o botão vermelho faz
const AVISO = 'Os dados saem também do histórico de alterações e não podem ser recuperados. As cópias de segurança já baixadas continuam com eles.';
const lista = (t, l) => `<section><h3>${t}</h3><ul>${l.map(x => `<li><span>${x}</span></li>`).join('')}</ul></section>`;
function mostra(titulo, corpo, botao, faz) {
  pedido = faz;
  $('dlg2').innerHTML =
    `<form id="fapaga" class="saida"><h2 id="dt2">${titulo}</h2>${corpo}<p class="err" id="ferro2" role="alert" hidden></p><div class="act"><button type="button" class="r" data-volta>Voltar</button><button class="perigo">${botao}</button></div>${BOTAO_FECHAR.replace('data-fecha="1"', 'data-volta')}</form>`;
  if (!$('dlg2').open) $('dlg2').showModal();
  $('dlg2').scrollTop = 0;
}
export function abreApagaDados(id) {
  const x = estado.dados.estagiarios.find(e => e.id === id);
  if (!x) return;
  const versao = estado.servicos?.versao('estagiarios', id),
    todos = estagiosDe(estado.dados.estagiarios, x),
    // Com mais de um estágio, vale o prazo do último.
    ate = fimDaGuarda(
      todos
        .map(e => e.encerrado || '')
        .sort()
        .at(-1),
    );
  mostra(
    'Apagar dados pessoais',
    `<p>Use quando <b>${esc(x.nome)}</b> pedir a exclusão dos dados.</p><div class="dois">${lista('Será apagado agora', ['Data de nascimento', 'Telefone e endereço', 'Contato de emergência', 'Preferências de supervisão', 'Pendências, informações complementares e observações'])}${lista(ate ? 'Fica guardado até ' + ate : 'Fica guardado por cinco anos', ['Nome e e-mail', 'Faculdade, semestre e modalidade', 'Clínica, período e documentos entregues', 'Horas, atendimentos e supervisões', 'Relatórios e aceite da política'])}</div><p class="guarda av">${AVISO}</p>`,
    'Apagar dados pessoais',
    async () => {
      if (estado.demo) gravaNoExemplo('estagiarios', id, { ...x, ...Object.fromEntries(CAMPOS_APAGAVEIS.map(k => [k, ''])) });
      else await servico().apagarDados(id, versao);
      $('dlg2').close();
      abreFicha('estagiarios', id);
      toast('Dados pessoais apagados.');
    },
  );
}
export function abreApagaDeVez(id, nome) {
  mostra(
    'Apagar de vez',
    `<p>O cadastro de <b>${esc(nome)}</b> já foi excluído, mas continua no histórico, de onde pode ser recuperado. Ao apagar de vez, saem os dados pessoais, o convite e o aceite da política.</p><p class="guarda av">${AVISO}</p>`,
    'Apagar de vez',
    async () => {
      await servico().apagarDeVez(id);
      $('dlg2').close();
      toast('Cadastro apagado de vez.');
      historico.le(true);
    },
  );
}
$('dlg2').addEventListener('close', () => {
  pedido = null;
});
$('dlg2').addEventListener('submit', async e => {
  if (e.target.id !== 'fapaga') return;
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
