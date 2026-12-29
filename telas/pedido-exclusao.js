// O estagiário pede a exclusão do cadastro em "Meus dados". Quem encerra o estágio e apaga os dados é o administrador.
import { dataBr, iso } from '../base/datas.js?v=76';
import { fecha } from '../base/dialogo.js?v=76';
import { $, esc, toast } from '../base/dom.js?v=76';
import { estado } from '../base/estado.js?v=76';
import { abreDialogo, aoEnviar, textoDoErro } from '../base/formulario.js?v=76';
import { lido } from './lido.js?v=76';

const miolo = pediu =>
  `<h2>Exclusão do cadastro</h2>` +
  (pediu
    ? `<p>Você pediu a exclusão em ${dataBr(iso(new Date(pediu)))}. Até ${esc(estado.responsavel)} encerrar o seu estágio, nada muda e você pode desistir.</p><div class="bar" style="margin-top:14px"><button type="button" data-excluime="desiste">Desistir do pedido</button></div>`
    : '<p>Encerra o seu estágio e o acesso ao sistema, e apaga os seus dados pessoais.</p><div class="bar" style="margin-top:14px"><button type="button" data-excluime="pede">Pedir exclusão do cadastro</button></div>');
export const blocoExclusao = pediu => `<section class="ficha" id="mexc">${miolo(pediu)}</section>`;
const muda = pediu => {
  lido.dados.pediuExclusao = pediu;
  if (!$('mexc')) return;
  $('mexc').innerHTML = miolo(pediu);
  $('mexc').querySelector('button').focus();
};
const lista = (t, l) => `<section><h3>${t}</h3><ul>${l.map(x => `<li><span>${x}</span></li>`).join('')}</ul></section>`;
export async function cliqueNaExclusao(b) {
  if (b.dataset.excluime === 'desiste') {
    b.disabled = true;
    try {
      await lido.sistema.exclusaoDesistir();
      muda(null);
      toast('Pedido retirado.');
    } catch (x) {
      b.disabled = false;
      toast(textoDoErro(x));
    }
    return;
  }
  const quem = esc(estado.responsavel);
  abreDialogo(
    `<form class="saida"><h2 id="dt">Pedir exclusão do cadastro</h2><p>${quem} recebe o pedido e encerra o seu estágio. A partir daí, você perde o acesso ao sistema.</p><div class="dois">${lista('Será apagado', ['Data de nascimento', 'Telefone e endereço', 'Contato de emergência', 'Preferências de supervisão'])}${lista('Fica guardado por cinco anos', ['Nome e e-mail', 'Faculdade e período do estágio', 'Horas e atendimentos', 'Relatórios e notas'])}</div><p class="guarda av">Seus atendimentos e supervisões futuros serão cancelados ou passarão a ${quem}. Até o estágio ser encerrado, nada muda e você pode desistir do pedido.</p><p class="err" id="ferro" role="alert" hidden></p><div class="act"><button type="button" class="r" data-fecha="1">Voltar</button><button class="perigo" id="ok">Enviar pedido</button></div></form>`,
  );
  aoEnviar(async () => {
    const quando = await lido.sistema.exclusaoPedir();
    fecha();
    muda(quando);
    toast('Pedido enviado.');
  }, 'Enviando…');
}
