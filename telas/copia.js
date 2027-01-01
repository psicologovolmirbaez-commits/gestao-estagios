// Cópia de segurança: baixar e restaurar.
import { iso } from '../base/datas.js?v=86';
import { fecha } from '../base/dialogo.js?v=86';
import { $, esc, toast } from '../base/dom.js?v=86';
import { COLECOES, estado } from '../base/estado.js?v=86';
import { compara, defeitoDaCopia, FORMATO_COPIA, VERSAO_COPIA } from '../regras/copia.js?v=86';
import { servico } from '../servicos/gravar.js?v=86';
import { historico } from './historico.js?v=86';

// histórico e cópia de segurança
let copia = null,
  criada = null;
export async function baixaCopia(b) {
  if (!estado.seguranca || !estado.downloads) return toast('Os dados ainda não abriram. Tente de novo em instantes.');
  b.disabled = true;
  try {
    const [registros, complemento] = await Promise.all([estado.seguranca.copia(), estado.seguranca.complemento()]);
    await estado.seguranca.baixou('copia', registros.length);
    await estado.downloads.save({
      filename: 'copia-gestao-de-estagios-' + iso(new Date()) + '.json',
      tipo: 'application/json',
      data: JSON.stringify({ formato: FORMATO_COPIA, versao: VERSAO_COPIA, criada_em: new Date().toISOString(), registros, complemento }),
    });
    toast(registros.length === 1 ? 'Cópia baixada com 1 cadastro.' : `Cópia baixada com ${registros.length} cadastros.`);
    estado.ultimaCopia = new Date().toISOString();
    historico.le(true);
  } catch (_) {
    toast('Não foi possível gerar a cópia. Tente de novo.');
  }
  b.disabled = false;
}
export async function leCopia(t) {
  const f = t.files[0];
  t.value = '';
  if (!f || !estado.seguranca) return;
  try {
    const j = JSON.parse(await f.text()),
      defeito = defeitoDaCopia(j, ['pessoas', ...COLECOES, 'config']);
    if (defeito === 'versao') {
      copia = null;
      return toast('Esta cópia é de outra versão do sistema e não pode ser restaurada.');
    }
    if (defeito) throw 0;
    const { novos, mudados: dif } = compara(j.registros, await estado.seguranca.copia());
    copia = [...novos, ...dif];
    criada = j.criada_em;
    estado.edicao = estado.ficha = null;
    $('dlg').innerHTML =
      `<div><h2 id="dt">Restaurar cópia de segurança</h2>${copia.length ? `<p>Cópia de ${esc(new Date(j.criada_em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }))}.</p><p>Cadastros que serão incluídos de volta: <b>${novos.length}</b><br>Cadastros atuais que voltarão ao que eram na cópia: <b>${dif.length}</b></p><p>Nenhum cadastro será excluído. Dados apagados a pedido da pessoa depois desta cópia não voltam. Tudo fica registrado no histórico.</p>` : '<p>Os cadastros atuais já são iguais aos da cópia. Não há nada para restaurar.</p>'}<div class="act" style="margin-top:20px"><button class="r" data-fecha="1">${copia.length ? 'Cancelar' : 'Fechar'}</button>${copia.length ? '<button class="pri" id="restaura">Restaurar</button>' : ''}</div></div>`;
    $('dlg').showModal();
  } catch (_) {
    copia = null;
    toast('Este arquivo não é uma cópia de segurança válida.');
  }
}
export async function restauraCopia(b) {
  if (!copia?.length) return;
  b.disabled = true;
  b.textContent = 'Restaurando…';
  try {
    const { choques: n } = await servico().restaurar(copia, criada);
    copia = null;
    fecha();
    toast('Cópia restaurada.' + (n ? ` Confira a agenda: ${n === 1 ? '1 evento está' : n + ' eventos estão'} em choque de horário.` : ''));
    historico.le(true);
  } catch (e) {
    b.disabled = false;
    b.textContent = 'Tentar de novo';
    toast(e?.m || 'Não foi possível confirmar a restauração. Confira os cadastros e tente de novo.');
  }
}
