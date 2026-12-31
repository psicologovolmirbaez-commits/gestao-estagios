// Mantém a tela aberta em dia com o que mudou em outro aparelho: ao voltar para a aba e a cada 10 minutos, só com a aba à vista e sem janela aberta.
// Não conta como uso: quem não mexe no sistema continua saindo com 1 hora.
import { alvo, estado } from '../base/estado.js?v=82';
import { TELAS_PROPRIAS } from '../base/menu.js?v=82';
import { conexao } from '../servicos/conexao.js?v=82';
import { abrir, leRelatorios } from './abrir.js?v=82';
import { historico } from './historico.js?v=82';
import { lido } from './lido.js?v=82';

const SEMPRE = 10 * 6e4,
  AO_VOLTAR = 3e4,
  DE_NOVO = 3e4, // depois de uma leitura que falhou ou que não chegou
  PARADO = 5e3; // não troca a lista debaixo de quem está clicando ou digitando
let ultima = Date.now(),
  mexeu = 0;
const falta = () => estado.pronto.size < alvo().length || !!lido.erro;
async function atualiza() {
  ultima = Date.now();
  const { tela } = estado;
  if (tela === 'historico') historico.atualiza();
  // "Meus dados" é um formulário na própria página: só se refaz quando ainda não abriu.
  else if (TELAS_PROPRIAS[tela] && tela !== 'manual' && (tela !== 'dados' || lido.erro)) abrir(tela, true);
  if (['semana', 'agenda'].includes(tela)) leRelatorios();
  (await conexao.use('atualiza'))();
}
export function mantemEmDia() {
  const confere = espera => {
    if (!document.hidden && !estado.demo && Date.now() - ultima >= espera && !document.querySelector('dialog[open]')) atualiza().catch(() => {});
  };
  for (const t of ['pointerdown', 'keydown', 'wheel', 'touchmove', 'input'])
    addEventListener(
      t,
      () => {
        mexeu = Date.now();
      },
      { capture: true, passive: true },
    );
  document.addEventListener('visibilitychange', () => confere(AO_VOLTAR));
  setInterval(() => {
    if (Date.now() - mexeu >= PARADO && !getSelection().toString()) confere(falta() ? DE_NOVO : SEMPRE);
  }, 1e4);
}
