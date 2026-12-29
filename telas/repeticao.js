// No formulário de atendimento: repetir toda semana, mudar a série e os avisos de dia do estágio e de limite de horas.
import { agenda } from '../base/cadastros.js?v=69';
import { dataBr } from '../base/datas.js?v=69';
import { $, esc } from '../base/dom.js?v=69';
import { estado } from '../base/estado.js?v=69';
import { conflito } from '../regras/conflito.js?v=69';
import { ateSugerido, avisoDeLimite, avisoDoDia, datasSemanais, limiteRepetir, mudancaDaSerie, seguintes, temEstagioEm } from '../regras/repeticao.js?v=69';
import { avisoTermino, nomeDoDia } from '../regras/tempo.js?v=69';

// As escolhas da pessoa: datas que ela tirou, datas depois do término que ela quis marcar e se já mexeu no "Até".
let tiradas, postas, mexeu;
const curta = d => dataBr(d).slice(0, 5),
  valeData = d => /^20\d\d-\d\d-\d\d$/.test(d || '');
const estagiarioDe = x => estado.dados.estagiarios.find(e => e.id === x.estagiario);
export const contaAtendimentos = n => (n === 1 ? '1 atendimento' : n + ' atendimentos');

export function montaRepeticao(id, base) {
  tiradas = new Set();
  postas = new Set();
  mexeu = false;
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
      '<label class="f">Repetir<select id="r_rep"><option value="">Não repetir</option><option value="1">Toda semana</option></select></label>',
    );
    sit.insertAdjacentHTML('afterend', '<label class="f" hidden>Até<input id="r_ate" type="date"></label>');
    $('c_obs')
      .closest('.f')
      .insertAdjacentHTML(
        'beforebegin',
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
    `<div class="f serie">Aplicar a mudança a<div class="seg" role="group" aria-label="Aplicar a mudança a"><button type="button" data-toda="" aria-pressed="true">Só este</button><button type="button" data-toda="1" aria-pressed="false">${esteEos(l.length)}</button></div><em>Atendimento semanal, de ${dataBr(datas[0])} a ${dataBr(datas.at(-1))}. Os que já passaram não mudam.</em></div>`,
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

// Cada data da repetição: se dá para marcar e se está marcada.
const linhas = x => {
  const fim = estagiarioDe(x)?.fim;
  return datasSemanais(x.data, $('r_ate').value).map(d => {
    const choque = conflito(agenda(), null, { ...x, data: d })?.curto,
      depois = !!fim && d > fim;
    return { d, choque, depois, sim: !choque && (depois ? postas.has(d) : !tiradas.has(d)) };
  });
};
const repete = () => !!$('r_rep')?.value;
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
  const t = e && valeData(x.data) ? [avisoDoDia(e, x.data), repete() ? '' : avisoTermino(e.fim, x.data)].filter(Boolean).join(' ') : '';
  if (t) f.insertAdjacentHTML('beforeend', `<em class="avd">${esc(t)}</em>`);
}
function veDatas(x) {
  const r = repete(),
    ate = $('r_ate');
  $('c_situacao').closest('.f').hidden = r;
  ate.closest('.f').hidden = !r;
  ate.required = r;
  if (!r) {
    $('r_datas').hidden = true;
    $('ok').textContent = 'Salvar';
    $('ok').disabled = false;
    return;
  }
  if (valeData(x.data)) {
    ate.min = x.data;
    ate.max = limiteRepetir(x.data);
    if (!mexeu) ate.value = ateSugerido(x.data);
  }
  const l = valeData(x.data) && valeData(ate.value) ? linhas(x) : [],
    e = estagiarioDe(x),
    foco = document.activeElement?.dataset?.data,
    n = l.filter(y => y.sim).length;
  $('r_datas').hidden = !l.length;
  if (l.length) {
    const dia = nomeDoDia(x.data);
    $('r_tit').textContent = `${dia === 'Sábado' || dia === 'Domingo' ? dia + 's' : dia + 's-feiras'}${x.hora ? ', às ' + x.hora : ''}`;
    $('r_datas').querySelector('.chk').innerHTML = l
      .map(
        y =>
          `<label class="${y.choque ? 'nao' : ''}"><input type="checkbox" data-data="${y.d}" ${y.sim ? 'checked' : ''} ${y.choque ? 'disabled' : ''}>${y.choque ? `<s>${curta(y.d)}</s>` : curta(y.d)}</label>`,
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
  $('ok').textContent = `Marcar ${contaAtendimentos(n)}`;
  $('ok').disabled = !n;
}
function veLimite(x) {
  const { id, base } = estado.edicao,
    e = estagiarioDe(x);
  let datas = datasEscolhidas(x) || [x.data],
    fora = id ? [id] : [];
  if (mudaToda() && valeData(x.data)) {
    const l = daSerie();
    datas = [x.data, ...l.map(mudancaDaSerie(base, x)).map(a => a.data)];
    fora = [id, ...l.map(a => a.id)];
  }
  const t = e && datas.every(valeData) && !['Faltou', 'Cancelado'].includes(x.situacao) ? avisoDeLimite(estado.dados, e, datas, x.duracao, fora) : '',
    p = $('r_limite');
  p.textContent = t;
  p.hidden = !t;
}
// Refaz os avisos depois de cada mudança. "alvo" é o campo que mudou.
export function veRepeticao(x, alvo) {
  if (alvo?.id === 'r_ate') mexeu = true;
  const d = alvo?.dataset?.data;
  if (d) {
    const depois = d > (estagiarioDe(x)?.fim || '9');
    if (alvo.checked) depois ? postas.add(d) : tiradas.delete(d);
    else depois ? postas.delete(d) : tiradas.add(d);
  }
  veEstagiario(x);
  if ($('r_rep')) veDatas(x);
  if (mudaToda()) $('ok').textContent = `Salvar ${contaAtendimentos(quantosDaSerie())}`;
  else if (estado.edicao.id) $('ok').textContent = 'Salvar';
  veLimite(x);
}
