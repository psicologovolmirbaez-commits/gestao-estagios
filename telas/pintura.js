// Desenha a tela aberta.
import { CADASTROS } from '../base/cadastros.js?v=83';
import { $, esc, telaGrande } from '../base/dom.js?v=83';
import { alvo, aoPintar, estado, noPortal, pinta } from '../base/estado.js?v=83';
import { MANUAL } from '../base/manual.js?v=83';
import { menuCel, TELAS_PROPRIAS } from '../base/menu.js?v=83';
import { fatia } from '../base/paginas.js?v=83';
import { situacao } from '../regras/atendimento.js?v=83';
import { areas } from './areas.js?v=83';
import { semana } from './calendario.js?v=83';
import { telasDeEntrada } from './entrada.js?v=83';
import { portal, SUGESTOES } from './estudos.js?v=83';
import { avisoPedidos, avisoTempos } from './ficha-tempo.js?v=83';
import { historico } from './historico.js?v=83';
import { chipsFase, daFase, daTela, DATADAS, faixaDaFicha, linhas, tabela } from './lista.js?v=83';
import { listaPedidos } from './supervisao.js?v=83';
import { pintaAcao, pintaFiltros, pintaResumo, pintaTopo } from './topo.js?v=83';

telaGrande.addEventListener('change', () => {
  menuCel(false);
  if (['semana', 'agenda'].includes(estado.tela)) pinta();
  if (estado.tela === 'agenda') areas.abrir('agenda');
});
// Atualiza a situação dos atendimentos que já terminaram. Diz se algum mudou.
const emDia = () => {
  let m = false;
  for (const a of estado.dados.atendimentos) {
    const s = situacao(a);
    if (a.situacao !== s) {
      a.situacao = s;
      m = true;
    }
  }
  return m;
};
setInterval(() => {
  if (estado.adm && emDia() && !$('v').contains(document.activeElement)) pinta();
}, 6e4);
// Repintar a agenda não pode perder o ponto em que a pessoa estava.
function redesenha() {
  const era = Object.fromEntries(
    [...document.querySelectorAll('[data-rola]')].map(e => [e.dataset.rola === 'dia' ? 'dia' + e.dataset.dia : e.dataset.rola, e.scrollTop]),
  );
  const at = document.activeElement,
    foco = at?.dataset?.f || (at?.matches('#v h2') ? 'titulo' : ''),
    dados = !foco && $('v').contains(at) ? [...at.attributes].filter(a => a.name.startsWith('data-')) : [];
  pintaTela();
  // Quem usa o teclado continua no mesmo botão da lista.
  if (dados.length) $('v').querySelector(at.tagName + dados.map(a => `[${a.name}="${CSS.escape(a.value)}"]`).join(''))?.focus({ preventScroll: true });
  if (foco) ($('v').querySelector(`[data-f="${foco}"]`) || $('v').querySelector('h2[tabindex]'))?.focus({ preventScroll: true });
  for (const e of document.querySelectorAll('[data-rola]')) {
    const t = era[e.dataset.rola === 'dia' ? 'dia' + e.dataset.dia : e.dataset.rola];
    if (t) e.scrollTop = t;
  }
}
aoPintar(redesenha);
function pintaTela() {
  emDia();
  pintaAcao();
  const v = $('v');
  if (!estado.demo && estado.erro) {
    v.innerHTML = `<section class="vazio"><h2>Não foi possível abrir os dados</h2><p>${esc(estado.erro)}</p><div><button data-demo="1" ${estado.adm ? '' : 'hidden'}>Ver com dados de exemplo</button></div></section>`;
    return;
  }
  if (!estado.demo && estado.pronto.size < alvo().length) {
    v.innerHTML = '<p>Carregando os dados…</p>';
    return;
  }
  pintaResumo();
  if (noPortal()) {
    v.innerHTML = portal();
    return;
  }
  if (estado.tela === 'semana') {
    v.innerHTML = semana();
    return;
  }
  if (estado.tela === 'historico') {
    if (estado.demo) v.innerHTML = '<p>O histórico e a cópia de segurança só funcionam com os dados reais. Saia do exemplo para usar.</p>';
    else historico.pinta();
    return;
  }
  if (estado.tela === 'manual') {
    v.innerHTML = `<article class="doc">${telasDeEntrada.politicaHtml(MANUAL.texto)}</article>`;
    return;
  }
  if (estado.tela === 'dados' && $('md')?.firstChild) return; // o formulário já está na tela: refazer apagaria o que foi digitado
  if (TELAS_PROPRIAS[estado.tela]) {
    v.innerHTML = estado.demo ? '<p>Esta área só funciona com os dados reais. Saia do exemplo para usar.</p>' : areas.telas[estado.tela]();
    return;
  }
  const l = linhas(),
    r = daFase(l),
    s = CADASTROS[estado.tela],
    datada = DATADAS.includes(estado.tela) && daTela().length;
  let h = '';
  if (estado.tela === 'estudos' && !estado.dados.estudos.length)
    h = `<section class="vazio"><h2>Monte a biblioteca do estágio</h2><p>Adicione livros e temas, ou comece com ${SUGESTOES.length} obras conhecidas de TCC, sistêmica, entrevista motivacional e prevenção de recaída. Você pode editar ou excluir cada uma.</p><div><button class="pri" data-sug="1">Adicionar as ${SUGESTOES.length} sugestões</button></div></section>`;
  else
    h +=
      (estado.tela === 'supervisoes' ? listaPedidos() : estado.tela === 'estagiarios' ? avisoPedidos() + avisoTempos() : '') +
      faixaDaFicha() +
      (datada ? chipsFase(l) : '') +
      (r.length
        ? (f => tabela(estado.tela, f.itens) + f.rodape)(
            fatia(JSON.stringify([estado.tela, estado.clinica, estado.busca.trim(), estado.filtro, estado.fase, estado.de]), r),
          )
        : `<p>${datada && l.length ? 'Nada nesta parte da lista. Veja os outros botões acima.' : daTela().length ? 'Nenhum resultado para esta busca.' : estado.de ? 'Nenhum atendimento nesta ficha.' : estado.tela === 'estagiarios' ? 'Nenhum estagiário ainda. A ficha aparece aqui quando ele conclui o cadastro pelo convite.' : 'Nada cadastrado aqui ainda. Use o botão “' + s.a + ' ' + s.s + '”.'}</p>`);
  v.innerHTML = h;
}
export const pintaTudo = () => {
  pintaTopo();
  pintaFiltros();
  pinta();
};
