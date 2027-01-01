// No formulário de atendimento: repetir, mudar a série e os avisos de dia do estágio e de limite de horas.
import { agenda } from '../base/cadastros.js?v=86';
import { dataBr } from '../base/datas.js?v=86';
import { $, esc } from '../base/dom.js?v=86';
import { estado } from '../base/estado.js?v=86';
import { situacao } from '../regras/atendimento.js?v=86';
import { conflito } from '../regras/conflito.js?v=86';
import {
  ateSugerido,
  avisoDeLimite,
  avisoDoDia,
  avisoDosDias,
  dataFixa,
  datasRepetidas,
  limiteRepetir,
  mudancaDaSerie,
  posicaoNoMes,
  seguintes,
  temEstagioEm,
} from '../regras/repeticao.js?v=86';
import { avisoPeriodo, nomeDoDia } from '../regras/tempo.js?v=86';

// Troca as letras, não o texto inteiro: ao clicar no botão logo depois de editar um campo, o Safari perderia o clique.
const botaoDiz = t => {
  $('ok').firstChild.data = t;
};

// As escolhas da pessoa: datas que ela tirou, datas depois do término que ela quis marcar e se já mexeu no "Até".
// Em vários dias por semana, os dias escolhidos, ou nulo enquanto valem os sugeridos.
let tiradas, postas, mexeu, escolhidos;
const SEMANA = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const curta = d => dataBr(d).slice(0, 5),
  valeData = d => /^20\d\d-\d\d-\d\d$/.test(d || '');
const estagiarioDe = x => estado.dados.estagiarios.find(e => e.id === x.estagiario);
export const contaAtendimentos = n => (n === 1 ? '1 atendimento' : n + ' atendimentos');

export function montaRepeticao(id, base) {
  tiradas = new Set();
  postas = new Set();
  mexeu = false;
  escolhidos = null;
  const fs = $('c_obs').closest('fieldset');
  fs.insertAdjacentHTML('afterend', '<p class="guarda av" id="r_limite" role="status" hidden></p>');
  // A marcação "participa" só faz sentido com um estagiário, por isso fica junto dele.
  const e = $('c_estagiario').closest('.f'),
    col = document.createElement('div');
  col.className = 'fcol';
  e.before(col);
  col.append(e, $('c_participa').closest('.f'));
  if (!id) {
    const sit = $('c_situacao').closest('.f');
    sit.insertAdjacentHTML(
      'beforebegin',
      '<label class="f">Repetir<select id="r_rep"><option value="">Não repetir</option><option value="7">Toda semana</option><option value="14">A cada duas semanas</option><option value="mes"></option><option value="dias">Vários dias por semana</option></select></label>',
    );
    sit.insertAdjacentHTML('afterend', '<label class="f" hidden>Até<input id="r_ate" type="date"></label>');
    $('c_obs')
      .closest('.f')
      .insertAdjacentHTML(
        'beforebegin',
        `<div class="f w" id="r_dias" role="group" aria-labelledby="r_diast" hidden><span id="r_diast">Dias da semana</span><div class="chk datas">${SEMANA.map(d => `<label><input type="checkbox" data-dia="${d}">${d}</label>`).join('')}</div><em></em></div>` +
          '<div class="f w" id="r_datas" role="group" aria-labelledby="r_tit" hidden><span id="r_tit"></span><div class="chk datas"></div><em>Desmarque as datas sem atendimento, como feriados e férias.</em><div class="guarda av" id="r_fora" role="status" hidden></div></div>',
      );
    return;
  }
  const l = seguintes(estado.dados.atendimentos, base);
  if (!l.length) return;
  const datas = estado.dados.atendimentos
    .filter(a => a.serie === base.serie && a.situacao !== 'Cancelado')
    .map(a => a.data)
    .sort();
  $('dt').insertAdjacentHTML(
    'afterend',
    `<div class="f serie">Aplicar a mudança a<div class="seg" role="group" aria-label="Aplicar a mudança a"><button type="button" data-toda="" aria-pressed="true">Só este</button><button type="button" data-toda="1" aria-pressed="false">${esteEos(l.length)}</button></div><em>Repetição de ${dataBr(datas[0])} a ${dataBr(datas.at(-1))}. Os que já passaram não mudam.${dataFixa(base) ? ' A data só muda em “Só este”.' : ''}</em></div>`,
  );
}
export const esteEos = n => (n === 1 ? 'Este e o seguinte' : `Este e os ${n} seguintes`);
export const mudaToda = () => !!document.querySelector('#form [data-toda="1"][aria-pressed=true]');
export function escolheToda(b) {
  b.parentNode.querySelectorAll('button').forEach(o => o.setAttribute('aria-pressed', o === b));
  const x = $('exc');
  if (x?.dataset.ok) {
    delete x.dataset.ok;
    x.textContent = 'Excluir';
    $('ferro').hidden = true;
  }
}
const daSerie = () => seguintes(estado.dados.atendimentos, estado.edicao.base);
export const quantosDaSerie = () => 1 + daSerie().length;

// Os que ainda não aconteceram e, com a mudança, passam a Realizado.
export const avisoRealizados = x => {
  const { base } = estado.edicao,
    l = daSerie(),
    muda = mudancaDaSerie(base, x),
    n = [[base, x], ...l.map(a => [a, muda(a)])].filter(([a, b]) => situacao(a) !== 'Realizado' && situacao(b) === 'Realizado').length,
    um = n === 1;
  return n
    ? `${contaAtendimentos(n)} ${um ? 'passará' : 'passarão'} a Realizado${x.estagiario ? ` e ${um ? 'contará' : 'contarão'} nas horas do aluno` : ''}.`
    : '';
};

// Sugere os dias do estágio. Sem estagiário, o dia da data escolhida, e a pessoa marca os outros.
const diasDaSemana = x => {
  if (escolhidos) return escolhidos;
  const dias = estagiarioDe(x)?.dias;
  return SEMANA.filter(d => (dias?.length ? dias.includes(d) : valeData(x.data) && nomeDoDia(x.data) === d));
};
// Cada data da repetição: se dá para marcar e se está marcada.
const linhas = x => {
  if (!valeData(x.data) || !valeData($('r_ate').value)) return [];
  const fim = estagiarioDe(x)?.fim;
  return datasRepetidas($('r_rep').value, x.data, $('r_ate').value, diasDaSemana(x)).map(d => {
    const choque = conflito(agenda(), null, { ...x, data: d })?.curto,
      depois = !!fim && d > fim;
    return { d, choque, depois, sim: !choque && (depois ? postas.has(d) : !tiradas.has(d)) };
  });
};
const repete = () => !!$('r_rep')?.value;
const variosDias = () => $('r_rep')?.value === 'dias';
// As datas a marcar, ou nulo quando o atendimento não se repete.
export const datasEscolhidas = x =>
  repete()
    ? linhas(x)
        .filter(l => l.sim)
        .map(l => l.d)
    : null;

// Primeiro quem tem estágio no dia da semana escolhido. Os outros continuam na lista, com um aviso.
function veEstagiario(x) {
  const s = $('c_estagiario'),
    v = s.value,
    [nenhum, ...l] = s.querySelectorAll('option'),
    vai = o => valeData(x.data) && temEstagioEm(estado.dados.estagiarios.find(e => e.id === o.value) || {}, x.data),
    sim = l.filter(vai),
    ordenado = l.sort((a, b) => a.text.localeCompare(b.text, 'pt-BR'));
  s.replaceChildren(nenhum);
  if (!sim.length) s.append(...ordenado);
  else
    for (const [nome, g] of [
      ['Estágio ' + (nomeDoDia(x.data) === 'Sábado' ? 'no sábado' : 'na ' + nomeDoDia(x.data).toLowerCase()), sim],
      ['Outros dias', ordenado.filter(o => !sim.includes(o))],
    ]) {
      if (!g.length) continue;
      const o = document.createElement('optgroup');
      o.label = nome;
      o.append(...g);
      s.append(o);
    }
  s.value = v;
  const e = estagiarioDe(x),
    f = s.closest('.f');
  f.querySelector('.avd')?.remove();
  const t =
    e && valeData(x.data)
      ? [variosDias() ? '' : avisoDoDia(e, x.data), avisoPeriodo(repete() ? { inicio: e.inicio } : e, x.data)].filter(Boolean).join(' ')
      : '';
  if (t) f.insertAdjacentHTML('beforeend', `<em class="avd">${esc(t)}</em>`);
}
function veDias(x) {
  const q = $('r_dias'),
    e = estagiarioDe(x),
    dias = diasDaSemana(x),
    aviso = avisoDosDias(e, dias),
    dica = q.querySelector('em');
  q.hidden = !variosDias();
  q.querySelectorAll('[data-dia]').forEach(i => (i.checked = dias.includes(i.dataset.dia)));
  dica.className = aviso ? 'avd' : '';
  dica.textContent = aviso || (e?.dias?.length ? `Já vêm marcados os dias de estágio de ${e.nome}.` : 'Marque os dias em que o paciente será atendido.');
}
const plural = d => d + (d === 'Sábado' || d === 'Domingo' ? 's' : 's-feiras');
// "Segundas e quintas", "Terças-feiras alternadas", "Primeira terça de cada mês".
function titulo(x, datas) {
  const tipo = $('r_rep').value;
  let t = plural(nomeDoDia(x.data)) + (tipo === '14' ? ' alternad' + (/^(Sáb|Dom)/.test(nomeDoDia(x.data)) ? 'os' : 'as') : '');
  if (tipo === 'mes') t = posicaoNoMes(x.data) + ' de cada mês';
  if (tipo === 'dias') {
    const l = SEMANA.filter(d => datas.some(y => nomeDoDia(y) === d)).map(d => d.toLowerCase() + 's');
    t = l.length > 1 ? `${l.slice(0, -1).join(', ')} e ${l.at(-1)}` : l[0];
  }
  return t[0].toUpperCase() + t.slice(1) + (x.hora ? ', às ' + x.hora : '');
}
function veDatas(x) {
  const r = repete(),
    ate = $('r_ate');
  $('r_rep').querySelector('[value=mes]').textContent = valeData(x.data)
    ? `Todo mês, n${posicaoNoMes(x.data).split(' ')[0].at(-1)} ${posicaoNoMes(x.data)}`
    : 'Todo mês';
  veDias(x);
  $('c_situacao').closest('.f').hidden = r;
  ate.closest('.f').hidden = !r;
  ate.required = r;
  if (!r) {
    $('r_datas').hidden = true;
    botaoDiz('Salvar');
    $('ok').disabled = false;
    return;
  }
  if (valeData(x.data)) {
    ate.min = x.data;
    ate.max = limiteRepetir($('r_rep').value, x.data);
    if (!mexeu) ate.value = ateSugerido($('r_rep').value, x.data);
  }
  const l = linhas(x),
    e = estagiarioDe(x),
    foco = document.activeElement?.dataset?.data,
    n = l.filter(y => y.sim).length;
  $('r_datas').hidden = !l.length;
  if (l.length) {
    const rotulo = d => (variosDias() ? nomeDoDia(d).slice(0, 3).toLowerCase() + ' ' : '') + curta(d);
    $('r_tit').textContent = titulo(
      x,
      l.map(y => y.d),
    );
    $('r_datas').classList.toggle('comdia', variosDias());
    $('r_datas').querySelector('.chk').innerHTML = l
      .map(
        y =>
          `<label class="${y.choque ? 'nao' : ''}"><input type="checkbox" data-data="${y.d}" ${y.sim ? 'checked' : ''} ${y.choque ? 'disabled' : ''}>${y.choque ? `<s>${rotulo(y.d)}</s>` : rotulo(y.d)}</label>`,
      )
      .join('');
    if (foco) $('r_datas').querySelector(`[data-data="${foco}"]`)?.focus();
    // Só explica as datas que o sistema deixou de fora. As que a pessoa desmarcou, ela já sabe.
    const fora = l.filter(y => y.choque || (y.depois && !y.sim)),
      termino = fora.filter(y => !y.choque),
      p = $('r_fora');
    p.hidden = !fora.length;
    p.innerHTML =
      `<b>${fora.length === 1 ? '1 data não será marcada' : fora.length + ' datas não serão marcadas'}</b>` +
      fora
        .filter(y => y.choque)
        .map(y => `<div><b>${curta(y.d)}:</b> ${esc(y.choque)}</div>`)
        .join('') +
      (termino.length
        ? `<div><b>${termino.length === 1 ? curta(termino[0].d) : `De ${curta(termino[0].d)} em diante`}:</b> o estágio de ${esc(e.nome)} termina antes, em ${curta(e.fim)}. Se quiser marcar mesmo assim, selecione ${termino.length === 1 ? 'a data' : 'as datas'}.</div>`
        : '');
  }
  botaoDiz(`Marcar ${contaAtendimentos(n)}`);
  $('ok').disabled = !n;
}
// As datas que o formulário vai gravar: a do atendimento, as da repetição ou as da série.
export const datasDoFormulario = x =>
  mudaToda() && valeData(x.data)
    ? [
        x.data,
        ...daSerie()
          .map(mudancaDaSerie(estado.edicao.base, x))
          .map(a => a.data),
      ]
    : datasEscolhidas(x) || [x.data];
function veLimite(x) {
  const { id } = estado.edicao,
    e = estagiarioDe(x),
    datas = datasDoFormulario(x),
    fora = mudaToda() && valeData(x.data) ? [id, ...daSerie().map(a => a.id)] : id ? [id] : [];
  const t = e && datas.every(valeData) && !['Faltou', 'Cancelado'].includes(x.situacao) ? avisoDeLimite(estado.dados, e, datas, x.duracao, fora) : '',
    p = $('r_limite');
  p.textContent = t;
  p.hidden = !t;
}
// Refaz os avisos depois de cada mudança. "alvo" é o campo que mudou.
export function veRepeticao(x, alvo) {
  if (alvo?.id === 'r_ate') mexeu = true;
  // Outro tipo de repetição tem outro prazo, e outro estagiário tem outros dias.
  if (alvo?.id === 'r_rep') mexeu = false;
  if (['r_rep', 'c_estagiario'].includes(alvo?.id)) escolhidos = null;
  if (alvo?.dataset?.dia) escolhidos = [...$('r_dias').querySelectorAll(':checked')].map(i => i.dataset.dia);
  // Depois de outra mudança, a confirmação pedida já não vale.
  if ($('ok').dataset.passado) {
    delete $('ok').dataset.passado;
    $('ferro').hidden = true;
  }
  const d = alvo?.dataset?.data;
  if (d) {
    const depois = d > (estagiarioDe(x)?.fim || '9');
    if (alvo.checked) depois ? postas.add(d) : tiradas.delete(d);
    else depois ? postas.delete(d) : tiradas.add(d);
  }
  if (estado.edicao.id) {
    const trava = mudaToda() && dataFixa(estado.edicao.base);
    if (trava) $('c_data').value = x.data = estado.edicao.base.data;
    $('c_data').disabled = trava;
  }
  veEstagiario(x);
  if ($('r_rep')) veDatas(x);
  if (mudaToda()) botaoDiz(`Salvar ${contaAtendimentos(quantosDaSerie())}`);
  else if (estado.edicao.id) botaoDiz('Salvar');
  veLimite(x);
}
