// Novo estágio da mesma pessoa.
import { mostraErro } from '../base/campo.js?v=86';
import { dataBr } from '../base/datas.js?v=86';
import { fecha } from '../base/dialogo.js?v=86';
import { $, BOTAO_FECHAR, esc, toast } from '../base/dom.js?v=86';
import { estado } from '../base/estado.js?v=86';
import { CAMPOS_FICHA } from '../regras/campos.js?v=86';
import { avisoDezAtivos } from '../regras/estagio.js?v=86';
import { CLINICAS } from '../regras/opcoes.js?v=86';
import { conexao } from '../servicos/conexao.js?v=86';
import { FALHA, gravaNoExemplo, servico } from '../servicos/gravar.js?v=86';

export function formNovoEstagio(id) {
  const x = estado.dados.estagiarios.find(e => e.id === id);
  if (!x) return;
  const sel = (k, l, o) =>
      `<label class="f">${l}<select name="${k}" required><option value="">Escolher</option>${o.map(v => `<option>${v}</option>`).join('')}</select></label>`,
    f = CAMPOS_FICHA.find(f => f.k === 'tipo'),
    fim = x.encerrado,
    dez = avisoDezAtivos(estado.dados.estagiarios);
  $('dlg2').innerHTML =
    `<form id="fnovo" class="saida" data-id="${esc(id)}"><h2 id="dt2">Novo estágio</h2><p><b>${esc(x.nome)}</b> recebe um convite por e-mail${x.email ? ` em <b>${esc(x.email)}</b>` : ''}. Ao entrar, confere os dados pessoais e completa o restante.</p><fieldset>${sel('tipo', 'Tipo de estágio', f.o)}${sel('clinica', 'Clínica', CLINICAS)}</fieldset>${dez ? `<p class="guarda av">${dez}</p>` : ''}<p class="guarda">Até o aluno concluir, a ficha aparece como “Aguardando o aluno”. O estágio anterior${fim ? `, encerrado em ${dataBr(fim)},` : ''} não muda.</p><p class="err" id="ferro2" role="alert" hidden></p><div class="act"><button type="button" class="r" data-volta>Voltar</button><button class="pri">Abrir estágio</button></div>${BOTAO_FECHAR.replace('data-fecha="1"', 'data-volta')}</form>`;
  if (!$('dlg2').open) $('dlg2').showModal();
  $('dlg2').scrollTop = 0;
}
$('dlg2').addEventListener('submit', async e => {
  if (e.target.id !== 'fnovo') return;
  e.preventDefault();
  const x = estado.dados.estagiarios.find(y => y.id === e.target.dataset.id),
    f = new FormData(e.target),
    b = e.submitter,
    id = 'i' + crypto.randomUUID();
  if (!x || !b) return;
  b.disabled = true;
  try {
    if (estado.demo)
      gravaNoExemplo('estagiarios', id, {
        ...x,
        encerrado: '',
        ampliada: false,
        inicio: '',
        fim: '',
        meta: '',
        semanal: '',
        dias: [],
        obs: '',
        tipo: f.get('tipo'),
        clinica: f.get('clinica'),
        status: 'Aguardando o aluno',
      });
    else await servico().novoEstagio(x.id, id, f.get('tipo'), f.get('clinica'));
    const nome = x.nome.split(' ')[0];
    b.textContent = 'Enviando o convite…';
    const foi =
      !estado.demo &&
      (await conexao
        .use('sistema')
        .then(s => s.convidar({ email: x.email }))
        .then(
          r => r.enviado,
          () => false,
        ));
    fecha();
    toast(
      foi
        ? `Estágio aberto. ${nome} recebeu o convite por e-mail.`
        : `Estágio aberto, mas o convite não saiu. Avise ${nome} para entrar com a conta ${x.email}.`,
    );
  } catch (er) {
    if ($('ferro2')) {
      mostraErro($('ferro2'), er?.m || FALHA);
      b.disabled = false;
    }
  }
});
