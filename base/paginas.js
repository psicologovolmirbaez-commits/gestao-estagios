// Páginas das listas, iguais em todas as telas. Só contas: quem desenha a tela é quem chama.

const LINHAS = matchMedia('(min-width:901px)');
export const tamanho = () => (LINHAS.matches ? 20 : 10);
let chave = '',
  pagina = 1;
// Mudou a tela, a busca ou um filtro, muda a "chave" e a lista volta à primeira página.
export const daChave = k => {
  if (k !== chave) {
    chave = k;
    pagina = 1;
  }
  return pagina;
};
export const rodape = (total, p, tam) => {
  const n = Math.ceil(total / tam),
    num = x => x.toLocaleString('pt-BR');
  return n < 2
    ? ''
    : `<nav class="pag" aria-label="Páginas da lista"><span>${num((p - 1) * tam + 1)} a ${num(Math.min(total, p * tam))} de ${num(total)}</span><button data-pag="-1" data-f="pag-1" ${p > 1 ? '' : 'disabled'}>Anterior</button><b>Página ${num(p)} de ${num(n)}</b><button data-pag="1" data-f="pag1" ${p < n ? '' : 'disabled'}>Próxima</button></nav>`;
};
// A parte da lista que cabe na página e o rodapé dela. Se a lista encolheu, fica na última página que existe.
export const fatia = (k, l) => {
  const tam = tamanho();
  pagina = Math.max(1, Math.min(daChave(k), Math.ceil(l.length / tam)));
  return { itens: l.slice((pagina - 1) * tam, pagina * tam), rodape: rodape(l.length, pagina, tam) };
};

export const anda = n => {
  pagina += n;
};
