// Datas e horas que esperam a conferência: o aviso na lista e o quadro na ficha.
import { CADASTROS, daClinica, horas, ordem, valorDe } from '../base/cadastros.js?v=85';
import { dataBr, iso } from '../base/datas.js?v=85';
import { esc } from '../base/dom.js?v=85';
import { estado } from '../base/estado.js?v=85';
import { avisoAntesDoInicio, avisoDoisAnos } from '../regras/estagio.js?v=85';
import { avisoTempo, informado, porConferir, TEMPO } from '../regras/tempo.js?v=85';

// Quem pediu a exclusão do cadastro e espera o encerramento.
const abreEnc = x => `<button data-encerra="${esc(x.id)}">Encerrar estágio</button>`;
const quando = x => dataBr(iso(new Date(x.pediuExclusao)));
export const pedidosDeExclusao = () =>
  ordem(
    'estagiarios',
    daClinica('estagiarios').filter(x => x.pediuExclusao && x.status === 'Ativo'),
  );
export const avisoPedidos = () =>
  pedidosDeExclusao()
    .map(x => `<div class="cfg"><div><b>${esc(x.nome)} pediu a exclusão do cadastro</b><p>Em ${quando(x)}.</p></div>${abreEnc(x)}</div>`)
    .join('');
export const fichaPedido = x =>
  x.pediuExclusao && x.status === 'Ativo'
    ? `<p class="guarda av"><b>Pediu a exclusão do cadastro</b> em ${quando(x)}. Para atender, encerre o estágio.</p>`
    : '';
// Fichas com algo para conferir: as datas e horas do estágio ou os registros de horas do aluno.
export const fichasPorConferir = () => {
  const comRegistro = new Set(estado.dados.horas.filter(h => !h.conferido).map(h => h.estagiario));
  return ordem(
    'estagiarios',
    daClinica('estagiarios').filter(x => porConferir(x) || comRegistro.has(x.id)),
  );
};
export function avisoTempos() {
  const l = fichasPorConferir();
  if (!l.length) return '';
  const b = (x, t, c) => `<button ${c} data-ver="estagiarios" data-id="${esc(x.id)}">${t}</button>`;
  return l.length === 1
    ? `<div class="cfg"><b>${esc(l[0].nome)} ${!porConferir(l[0]) ? 'registrou horas do estágio' : l[0].novoInicio ? 'mudou datas e horas do estágio' : 'informou datas e horas do estágio'}</b>${b(l[0], 'Conferir', '')}</div>`
    : `<div class="cfg"><div><b>${l.some(porConferir) ? 'Datas e horas' : 'Horas'} para conferir em ${l.length} fichas</b><p>${l.map(x => b(x, esc(x.nome), 'class="link"')).join(' ')}</p></div></div>`;
}
export function fichaTempo(x) {
  if (x.status !== 'Ativo') return '';
  const id = esc(x.id);
  if (!porConferir(x)) return '';
  const n = informado(x),
    muda = !!x.novoInicio,
    v = (k, o) => esc(valorDe('estagiarios', k, o) || 'Não informado'),
    cheio = n.inicio && n.fim && n.meta && n.semanal,
    av = avisoTempo(n, { total: horas(x.id), hoje: horas(x.id, iso(new Date())) }),
    antes = avisoAntesDoInicio(estado.dados, x.id, n.inicio),
    anos = avisoDoisAnos(estado.dados.estagiarios, x, n);
  return `<section class="cf"><h3>Datas e horas para conferir</h3><p class="none">${muda ? `O aluno mudou em ${dataBr(x.mudou)}. A última conferência foi em ${dataBr(x.conferido)}.` : x.mudou ? `O aluno informou em ${dataBr(x.mudou)}.` : 'Ainda não foram conferidas.'}</p><table class="cmp">${muda ? '<thead><tr><th></th><th>Conferido</th><th>Informado agora</th></tr></thead>' : ''}<tbody>${TEMPO.map(
    k => {
      const r = CADASTROS.estagiarios.f.find(f => f.k === k).l,
        igual = v(k, x) === v(k, n);
      return `<tr><td>${r}</td>${muda ? `<td>${v(k, x)}</td>` : ''}<td>${muda && igual ? 'Sem mudança' : `<b>${v(k, n)}</b>`}</td></tr>`;
    },
  ).join(
    '',
  )}</tbody></table>${av ? `<p class="guarda av"><b>Confira a carga horária.</b> ${esc(av)}</p>` : ''}${antes ? `<p class="guarda av"><b>Registros antes do início.</b> ${esc(antes)}</p>` : ''}${anos ? `<p class="guarda av"><b>Mais de dois anos.</b> ${esc(anos)}</p>` : ''}<p class="err" id="ftmsg" role="alert" hidden></p><div class="bar">${cheio ? `<button class="pri" data-confere="${id}">Marcar como conferido</button>` : ''}<button data-corrige="${id}">${cheio ? 'Corrigir' : 'Preencher'}</button></div></section>`;
}
