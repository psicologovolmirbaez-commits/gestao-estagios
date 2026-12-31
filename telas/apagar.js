// Apagar os dados pessoais de quem saiu, a pedido da pessoa. Não tem volta: por isso, a tela mostra antes o que sai e o que fica.
import { dataBr } from '../base/datas.js?v=84';
import { fecha } from '../base/dialogo.js?v=84';
import { $, esc, toast } from '../base/dom.js?v=84';
import { estado } from '../base/estado.js?v=84';
import { CAMPOS_APAGAVEIS } from '../regras/campos.js?v=84';
import { estagiosDe } from '../regras/estagio.js?v=84';
import { guardaDoPaciente } from '../regras/guarda.js?v=84';
import { gravaNoExemplo, servico } from '../servicos/gravar.js?v=84';
import { abreFicha } from './ficha.js?v=84';
import { historico } from './historico.js?v=84';
import { fimDaGuarda } from './saida.js?v=84';
import { semVolta } from './sem-volta.js?v=84';

const AVISO = 'Os dados saem também do histórico de alterações e não podem ser recuperados. As cópias de segurança já baixadas continuam com eles.';
const lista = (t, l) => `<section><h3>${t}</h3><ul>${l.map(x => `<li><span>${x}</span></li>`).join('')}</ul></section>`;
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
  semVolta(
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
// "de" traz o nome e o início de um paciente já excluído, que só existe no histórico.
export function abreApagaPaciente(id, de) {
  const x = de || estado.dados.pacientes.find(p => p.id === id);
  if (!x) return;
  const versao = de ? null : estado.servicos?.versao('pacientes', id);
  semVolta(
    'Apagar dados do paciente',
    `<p>O prazo de cinco anos de <b>${esc(x.nome)}</b> terminou em ${dataBr(guardaDoPaciente(estado.dados.atendimentos, id, x.inicio))}.</p><div class="dois">${lista('Será apagado', ['Cadastro do paciente, com nome e observações', 'Transferências', 'Observações dos atendimentos'])}${lista('Continua, sem identificar', ['Data, hora e duração dos atendimentos', 'Horas que contam para os estagiários'])}</div><p class="guarda av">${AVISO}</p>`,
    'Apagar dados',
    async () => {
      if (estado.demo) {
        estado.dados.atendimentos.filter(a => a.paciente === id).forEach(a => gravaNoExemplo('atendimentos', a.id, { ...a, obs: '' }));
        gravaNoExemplo('pacientes', id);
      } else await servico().apagarPaciente(id, versao);
      $('dlg2').close();
      if (de) historico.le(true);
      else fecha();
      toast('Dados do paciente apagados.');
    },
  );
}
export function abreApagaDeVez(id, nome) {
  semVolta(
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
