// Formulários no diálogo da página: abrir, travar o botão ao enviar e mostrar o erro.
import { mostraErro } from './campo.js?v=72';
import { $, BOTAO_FECHAR, esc } from './dom.js?v=72';
import { estado } from './estado.js?v=72';

// Orientação única para os textos em que um paciente pode ser citado.
export const SIGLAS = 'Se citar um paciente, use só as siglas do nome e do último sobrenome. Ex.: Maria da Silva vira M. S.';
export const opcoesHtml = (l, v, vazio) =>
  (vazio ? `<option value="">${vazio}</option>` : '') +
  l
    .map(o => {
      const [a, b] = Array.isArray(o) ? o : [o, o];
      return `<option value="${esc(a)}" ${a === v ? 'selected' : ''}>${esc(b)}</option>`;
    })
    .join('');
export const textoDoErro = x => x?.m || 'Não foi possível concluir. Verifique a internet e tente de novo.';
export const abreDialogo = html => {
  estado.edicao = estado.ficha = null;
  $('dlg').innerHTML = html.replace(/<\/(form|div)>$/, BOTAO_FECHAR + '$&');
  if (!$('dlg').open) $('dlg').showModal();
  $('dlg').scrollTop = 0;
};
export const acoes = (ok, extra = '') =>
  `<p class="err" id="ferro" role="alert" hidden></p><div class="act">${extra}<button type="button" class="r" data-fecha="1">Cancelar</button><button class="pri" id="ok">${ok}</button></div>`;
// Liga um formulário do diálogo: trava o botão, mostra o erro e devolve os valores.
export function aoEnviar(fn, durante) {
  const f = $('dlg').querySelector('form');
  f.addEventListener('submit', async e => {
    e.preventDefault();
    e.stopPropagation();
    const b = e.submitter || $('ok'),
      t = b.textContent,
      bs = [...f.querySelectorAll('.act button')];
    bs.forEach(x => {
      x.disabled = true;
    });
    b.textContent = durante;
    $('ferro').hidden = true;
    try {
      await fn(new FormData(f), b.value);
    } catch (x) {
      if (f.isConnected) {
        mostraErro($('ferro'), textoDoErro(x));
        bs.forEach(y => {
          y.disabled = false;
        });
        b.textContent = t;
      }
    }
  });
}
