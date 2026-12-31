// Conferência e correção das datas e horas do estágio.
import { CADASTROS } from '../base/cadastros.js?v=82';
import { mostraErro } from '../base/campo.js?v=82';
import { iso } from '../base/datas.js?v=82';
import { $, BOTAO_FECHAR, esc, toast } from '../base/dom.js?v=82';
import { estado } from '../base/estado.js?v=82';
import { avisoAntesDoInicio } from '../regras/estagio.js?v=82';
import { confereLimite, informado, TEMPO } from '../regras/tempo.js?v=82';
import { FALHA, gravaNoExemplo, servico } from '../servicos/gravar.js?v=82';
import { abreFicha, confereHoras, versoesHoras } from './ficha.js?v=82';
import { avisaCampo, campo } from './formulario.js?v=82';

// "Corrigir" abre só estes campos, com o que o aluno informou. Salvar já deixa conferido.
export function formCorrige(id) {
  const x = estado.dados.estagiarios.find(e => e.id === id);
  if (!x) return;
  const n = { ...informado(x), ampliada: x.ampliada },
    f = k =>
      campo({ ...CADASTROS.estagiarios.f.find(f => f.k === k), ...(k !== 'ampliada' && { req: k !== 'dias', h: '' }) }, n[k]).replaceAll('c_' + k, 't_' + k);
  $('dlg2').innerHTML =
    `<form id="fcorrige" class="saida" data-id="${esc(id)}" data-versao="${esc(estado.ficha?.versao || '')}"><h2 id="dt2">Corrigir datas e horas</h2><p>Ao salvar, a ficha de <b>${esc(x.nome)}</b> fica conferida com estes números.</p><fieldset>${[...TEMPO, 'ampliada'].map(f).join('')}</fieldset><p class="err" id="ferro2" role="alert" hidden></p><div class="act"><button type="button" class="r" data-volta>Voltar</button><button class="pri">Salvar e conferir</button></div>${BOTAO_FECHAR.replace('data-fecha="1"', 'data-volta')}</form>`;
  const inicio = $('t_inicio'),
    ve = () => avisaCampo(inicio, avisoAntesDoInicio(estado.dados, id, inicio.value));
  inicio.addEventListener('change', ve);
  ve();
  $('dlg2').showModal();
  $('dlg2').scrollTop = 0;
}
async function confere(id, dados, versao) {
  const x = estado.dados.estagiarios.find(e => e.id === id);
  if (estado.demo)
    gravaNoExemplo('estagiarios', id, {
      ...x,
      ...(dados || informado(x)),
      conferido: iso(new Date()),
      novoInicio: '',
      novoFim: '',
      novoMeta: '',
      novoSemanal: '',
      novoDias: [],
    });
  else await servico().conferir(id, dados, versao);
  $('dlg2').close();
  abreFicha('estagiarios', id);
  toast('Datas e horas conferidas.');
}
$('dlg2').addEventListener('submit', async e => {
  if (e.target.id !== 'fcorrige') return;
  e.preventDefault();
  const g = k => $('t_' + k),
    b = e.submitter,
    diz = m => mostraErro($('ferro2'), m);
  const o = {
      inicio: g('inicio').value,
      fim: g('fim').value,
      meta: +g('meta').value,
      semanal: +g('semanal').value,
      dias: [...g('dias').querySelectorAll(':checked')].map(i => i.value),
      ampliada: g('ampliada').checked,
    },
    t = confereLimite(o);
  if (t) return diz(t.m);
  b.disabled = true;
  try {
    await confere(e.target.dataset.id, o, e.target.dataset.versao);
  } catch (er) {
    if ($('ferro2')) {
      diz(er?.m || FALHA);
      b.disabled = false;
    }
  }
});
export async function cliqueDeConferencia(b) {
  const d = b.dataset;
  b.disabled = true;
  const p = () => $(d.confere ? 'ftmsg' : 'fhmsg');
  try {
    await (d.confere
      ? confere(d.confere, null, estado.ficha?.versao)
      : d.libera
        ? confereHoras(d.est, [d.libera], false)
        : confereHoras(
            d.confereh,
            estado.dados.horas.filter(h => h.estagiario === d.confereh && versoesHoras[h.id] !== undefined && !h.conferido).map(h => h.id),
            true,
          ));
  } catch (e) {
    b.disabled = false;
    const m = e?.m || FALHA;
    if (p()) mostraErro(p(), m);
    else toast(m);
  }
}
