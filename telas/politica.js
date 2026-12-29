// Publicação da política de uso.
import { fecha } from '../base/dialogo.js?v=66';
import { esc, toast } from '../base/dom.js?v=66';
import { abreDialogo, acoes, aoEnviar } from '../base/formulario.js?v=66';
import { RASCUNHO_POLITICA } from '../base/politica.js?v=66';
import { abrir } from './abrir.js?v=66';
import { lido } from './lido.js?v=66';

export function formPolitica() {
  abreDialogo(
    `<form class="largo"><h2 id="dt">Política de uso</h2><p>${lido.politica ? 'Ao publicar uma nova versão, todos os estagiários precisam aceitar de novo.' : 'Revise com apoio jurídico e preencha os trechos entre colchetes antes de publicar.'} Use “# ” para título e “- ” para item de lista.</p><label class="f">Texto<textarea name="texto" required maxlength="40000" style="min-height:46vh">${esc(lido.politica && !lido.politica.texto.startsWith('# TESTE') ? lido.politica.texto : RASCUNHO_POLITICA)}</textarea></label>${acoes(lido.politica ? 'Publicar nova versão' : 'Publicar')}</form>`,
  );
  aoEnviar(async d => {
    const t = d.get('texto').trim(),
      falta = t.match(/\[[^\]\n]*\]/g);
    if (falta) throw { m: 'Preencha antes de publicar: ' + falta.join(', ') };
    if (t === lido.politica?.texto) throw { m: 'O texto não mudou.' };
    await lido.sistema.publicar(t);
    fecha();
    toast('Política publicada.');
    abrir('convites');
  }, 'Publicando…');
}
