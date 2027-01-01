// Formulário de inclusão e edição dos cadastros.
import { agenda, CADASTROS, nomeComPapel, ordem } from '../base/cadastros.js?v=86';
import { ligaNumero, mostraErro } from '../base/campo.js?v=86';
import { dataBr, hoje } from '../base/datas.js?v=86';
import { fecha } from '../base/dialogo.js?v=86';
import { $, BOTAO_FECHAR, esc, pedeOutroClique, toast } from '../base/dom.js?v=86';
import { estado } from '../base/estado.js?v=86';
import { opcoesDeSituacao, pedidaPeloAluno } from '../regras/atendimento.js?v=86';
import { avisoReuniao, confereAgenda } from '../regras/conflito.js?v=86';
import { avisoAntesDoInicio, avisoDepoisDoTermino, avisoOutraClinica, emailRepetido, mesmoEmail } from '../regras/estagio.js?v=86';
import { limpaNumero, pontua } from '../regras/numeros.js?v=86';
import { lePreferencia } from '../regras/preferencia.js?v=86';
import { avisoNomeRepetido, mesmoNome } from '../regras/repetidos.js?v=86';
import { seguintes } from '../regras/repeticao.js?v=86';
import { DIAS, ENCERRADOS, EXCECOES } from '../regras/opcoes.js?v=86';
import { avisoInicioDistante, confereLimite } from '../regras/tempo.js?v=86';
import { aDesmarcar, desfeita, exclui, excluiSerie, FALHA, repete, salva, salvaPaciente, salvaSerie } from '../servicos/gravar.js?v=86';
import { refazFicha } from './ficha.js?v=86';
import {
  avisoRealizados,
  contaAtendimentos,
  datasDoFormulario,
  datasEscolhidas,
  escolheToda,
  montaRepeticao,
  mudaToda,
  quantosDaSerie,
  veRepeticao,
} from './repeticao.js?v=86';
import { abreSaida } from './saida.js?v=86';
import { semVolta } from './sem-volta.js?v=86';
import { avisoDoTermino, respondeSup } from './supervisao.js?v=86';
import { transfere } from './transferencia.js?v=86';

// formulário
// "so" limita a lista a uma situação. Quem já está no registro continua aparecendo, mesmo que a situação tenha mudado.
const opcoesDe = (f, cl, sel) =>
  ordem(f.r, estado.dados[f.r]).filter(
    x =>
      [].concat(sel || []).includes(x.id) ||
      (f.ativos ? x.status === 'Ativo' && x.clinica === cl : (!f.so || x.status === f.so) && (!cl || !x.clinica || x.clinica === cl)),
  );
// Lista separada por título, na ordem de "grupos". Título sem ninguém não aparece.
const porGrupo = (f, o, op) =>
  f.grupos
    .map(g => [g, o.filter(([id]) => estado.dados[f.r].find(x => x.id === id).tipo === g)])
    .filter(g => g[1].length)
    .map(([g, l]) => `<optgroup label="${g}">${op(l)}</optgroup>`)
    .join('');
export function campo(f, v, cl) {
  if (f.g) return '';
  const i = 'c_' + f.k,
    r = f.req ? 'required' : '',
    L = f.l + (f.req || f.vz ? '' : ' <span style="font-weight:400;color:var(--mut)">(opcional)</span>'),
    h = f.h ? `<em>${f.h}</em>` : '';
  if (f.t === 'dias' || f.t === 'multi') {
    const o = f.t === 'dias' ? (f.o || DIAS).map(d => [d, d]) : opcoesDe(f, cl, v).map(x => [x.id, CADASTROS[f.r].nome(x)]);
    return `<div class="f w" id="${i}" role="group" aria-label="${f.l}">${f.l}<div class="chk">${o.map(([a, b]) => `<label><input type="checkbox" value="${esc(a)}" ${(v || []).includes(a) ? 'checked' : ''}>${esc(b)}</label>`).join('') || `<span class="none">${f.ativos ? (cl ? 'Nenhum estagiário ativo nesta clínica.' : 'Escolha a clínica para ver os estagiários ativos dela.') : 'Nenhum cadastro nesta clínica ainda.'}</span>`}</div></div>`;
  }
  if (f.t === 'sel' || f.t === 'ref') {
    const op = l => l.map(([a, b]) => `<option value="${esc(a)}" ${a === v ? 'selected' : ''}>${esc(b)}</option>`).join('');
    const o = f.t === 'sel' ? f.o.map(x => [x, x]) : opcoesDe(f, cl, v).map(x => [x.id, f.papel ? nomeComPapel(x.id) : CADASTROS[f.r].nome(x)]);
    return `<label class="f ${f.w ? 'w' : ''}">${L}<select id="${i}" ${r}><option value="">${f.vz || 'Escolher'}</option>${f.grupos ? porGrupo(f, o, op) : op(o)}</select>${f.t === 'ref' && !f.vz && !o.length ? `<em>${f.so && estado.dados[f.r].length ? `Nenhum ${CADASTROS[f.r].s} com a situação “${f.so}”${cl ? ' nesta clínica' : ''}.` : `Cadastre primeiro em ${CADASTROS[f.r].n}.`}</em>` : h}</label>`;
  }
  if (f.t === 'file')
    return `<div class="f w"><label for="${i}">${L}</label><input id="${i}" type="file" accept="application/pdf,video/mp4,video/webm" ${estado.anexos ? '' : 'disabled'}>${v ? `<em>Arquivo atual: ${esc(v.nome)}</em><div class="chk"><label><input type="checkbox" id="c_tira">Remover o arquivo atual</label></div>` : ''}${h}</div>`;
  if (f.t === 'marca')
    return `<div class="f ${f.w ? 'w' : ''}"><div class="chk"><label><input type="checkbox" id="${i}" ${(v ?? f.d) ? 'checked' : ''}>${f.l}</label></div>${h}</div>`;
  if (f.t === 'area') return `<label class="f w">${L}<textarea id="${i}" ${r} maxlength="5000">${esc(v)}</textarea>${h}</label>`;
  return `<label class="f ${f.w ? 'w' : ''}">${L}<input id="${i}" type="${f.t}" ${r} value="${esc(f.n ? pontua(f.n, v || '') : v)}" ${f.t === 'number' ? `min="${f.min ?? 0}" step="${f.step || 1}"` : 'maxlength="300"'} ${f.list ? 'list="psis"' : f.sug ? `list="l_${f.k}"` : ''} ${f.t === 'url' ? 'pattern="https://.+" title="O link precisa começar com https://"' : ''}>${f.sug ? `<datalist id="l_${f.k}">${f.sug.map(o => `<option value="${esc(o)}">`).join('')}</datalist>` : ''}${h}</label>`;
}
// Na agenda, o evento novo pode ser atendimento ou reunião. A troca mantém clínica, data e horário.
const EVENTO = { atendimentos: 'Atendimento', supervisoes: 'Supervisão', reunioes: 'Reunião' };
export function troca(c) {
  if (c === estado.edicao.c) return;
  abreFormulario(c, null, { clinica: $('c_clinica').value, data: $('c_data').value, hora: $('c_hora').value });
  $('dlg').querySelector('[data-troca][aria-pressed=true]').focus();
}
// Onde se muda a situação de cada ficha.
const DICA_SITUACAO = {
  Ativo: 'Para mudar, feche e use “Encerrar”, na ficha.',
  'Aguardando autorização': 'Para autorizar ou recusar o cadastro, feche e abra “Convites”.',
};
const AVISO = '<p class="guarda av w" id="c_aviso" role="status" hidden></p>';
export function abreFormulario(c, id, vals) {
  const s = CADASTROS[c],
    x = id
      ? vals || estado.dados[c].find(y => y.id === id)
      : { ...Object.fromEntries(s.f.filter(f => f.k).map(f => [f.k, f.k === 'clinica' ? estado.clinica : typeof f.d === 'function' ? f.d() : f.d])), ...vals };
  if (!x) return;
  estado.edicao = {
    c,
    id: id || null,
    versao: id ? estado.servicos?.versao(c, id) : null,
    base: id ? estado.dados[c].find(y => y.id === id) || {} : Object.fromEntries(s.f.filter(f => f.soEd).map(f => [f.k, f.d])),
  };
  estado.ficha = null;
  const saiu = c === 'estagiarios' && ENCERRADOS.includes(estado.edicao.base.status),
    gs = [];
  for (let f of s.f) {
    if ((f.soEd && !id) || (f.k === 'encerrado' && !saiu)) continue;
    if (c === 'estagiarios' && f.k === 'status')
      f = {
        ...f,
        o: saiu ? ENCERRADOS : id && estado.edicao.base.status !== 'Ativo' ? [estado.edicao.base.status || 'Aguardando autorização', 'Ativo'] : ['Ativo'],
        h: saiu ? 'Se o encerramento foi engano, feche e use “Reabrir”, na ficha.' : DICA_SITUACAO[id && estado.edicao.base.status] || '',
      };
    if (f.g || !gs.length) gs.push([f.g || '', []]);
    if (f.k) gs.at(-1)[1].push(f);
  }
  const ps = [
    ...new Set([estado.responsavel, ...estado.dados.pacientes.map(p => p.psicologo), ...estado.dados.atendimentos.map(p => p.psicologo)].filter(Boolean)),
  ];
  $('dlg').innerHTML = `<form id="form" autocomplete="off"><h2 id="dt" style="margin-bottom:18px">${id ? 'Editar' : s.a} ${s.s}</h2>${
    !id && estado.tela === 'semana' && EVENTO[c]
      ? `<div class="seg ev2" role="group" aria-label="Tipo de evento">${Object.entries(EVENTO)
          .map(([k, n]) => `<button type="button" data-troca="${k}" aria-pressed="${k === c}">${n}</button>`)
          .join('')}</div>`
      : ''
  }<datalist id="psis">${ps.map(p => `<option value="${esc(p)}">`).join('')}</datalist>${gs.map(([g, fs]) => `<fieldset>${g ? `<legend>${g}</legend>` : ''}${fs.map(f => campo(f, x[f.k], x.clinica) + (c === 'supervisoes' && f.k === 'estagiario' ? '<div class="f" id="c_pref" role="status"></div>' : '')).join('')}</fieldset>`).join('')}${c === 'supervisoes' || saiu ? '<p class="guarda av" id="c_termino" role="status" hidden></p>' : ''}${['atendimentos', 'supervisoes', 'reunioes'].includes(c) ? AVISO : ''}<p class="err" id="ferro" role="alert" hidden></p><div class="act">${id && !(c === 'supervisoes' && pedidaPeloAluno(id)) ? '<button type="button" class="bad" id="exc">Excluir</button>' : ''}<button type="button" class="r" data-fecha="1">Cancelar</button><button class="pri" id="ok">Salvar</button></div>${BOTAO_FECHAR}</form>`;
  for (const f of s.f) if (f.n && $('c_' + f.k)) ligaNumero($('c_' + f.k), f.n);
  if (c === 'atendimentos') montaRepeticao(id, estado.edicao.base);
  veParticipa();
  veSituacao();
  veTermino();
  vePreferencia();
  if (c === 'atendimentos') veRepeticao(leFormulario());
  // O nome repetido aparece junto do nome; no fim, ficaria fora da tela.
  if (['pacientes', 'faculdades'].includes(c)) $('c_nome').closest('.f').insertAdjacentHTML('afterend', AVISO);
  veAviso();
  if (!$('dlg').open) $('dlg').showModal();
  $('dlg').scrollTop = 0;
}
// Reunião no mesmo horário ou cadastro com o mesmo nome. Nunca impede de salvar.
function veAviso() {
  const p = $('c_aviso');
  if (!p) return;
  const { c, id, base } = estado.edicao,
    x = { ...base, ...leFormulario() };
  let t = '';
  if (['pacientes', 'faculdades'].includes(c)) {
    if (!id || mesmoNome(x.nome) !== mesmoNome(base.nome)) t = avisoNomeRepetido(c, estado.dados[c], id, x.nome);
    if (c === 'pacientes' && (!id || x.inicio !== base.inicio)) t = [t, avisoInicioDistante(x.inicio, hoje())].filter(Boolean).join(' ');
  } else {
    const l = (c === 'atendimentos' ? datasDoFormulario(x) : [x.data])
      .map(data => ({ data, m: avisoReuniao(agenda(), c, id, { ...x, data }) }))
      .filter(y => y.m);
    t =
      l.length > 1
        ? `Há reunião no horário de ${l.length} dos atendimentos: ${l
            .slice(0, 6)
            .map(y => dataBr(y.data).slice(0, 5))
            .join(', ')}${l.length > 6 ? ` e mais ${l.length - 6}` : ''}.`
        : (l[0]?.m ?? '');
    t &&= t + ' Você pode salvar assim mesmo.';
  }
  if (p.textContent !== t) p.textContent = t;
  p.hidden = !t;
}
const veTermino = () => {
  const p = $('c_termino');
  if (!p) return;
  p.textContent =
    estado.edicao.c === 'estagiarios' ? avisoDepoisDoTermino(estado.dados, estado.edicao.id, $('c_encerrado').value) : avisoDoTermino(leFormulario());
  p.hidden = !p.textContent;
};
// Recado curto dentro do próprio campo.
export const avisaCampo = (e, t) => {
  const f = e.closest('.f');
  f.querySelector('.avd')?.remove();
  if (t) f.insertAdjacentHTML('beforeend', `<em class="avd">${esc(t)}</em>`);
};
// Ao mudar a clínica ou o início do estágio, o que já está marcado ou registrado. Nunca impede de salvar.
const veEstagio = () => {
  const { c, id, base } = estado.edicao;
  if (c !== 'estagiarios' || !id) return;
  const de = $('c_inicio').value,
    cl = $('c_clinica').value;
  avisaCampo($('c_inicio'), de !== base.inicio ? avisoAntesDoInicio(estado.dados, id, de) : '');
  avisaCampo($('c_clinica'), cl !== base.clinica ? avisoOutraClinica(estado.dados, id, cl) : '');
};
// O que o estagiário escolhido prefere, só para consulta: nada é preenchido.
const vePreferencia = () => {
  const p = $('c_pref');
  if (!p) return;
  const id = $('c_estagiario').value,
    x = lePreferencia(estado.dados.estagiarios.find(e => e.id === id));
  p.innerHTML = `<span>Preferência do estagiário</span><p class="lado">${x ? x.linhas.map(esc).join('<br>') : id ? 'Não informada' : 'Escolha o estagiário para ver'}</p><p class="frase">${esc(x?.frase)}</p>`;
  p.classList.toggle('sem', !x);
};
const veParticipa = () => {
  const p = $('c_participa');
  if (p) p.closest('.f').hidden = !$('c_estagiario').value;
};
// Oferece "Agendado" ou "Realizado" conforme o horário digitado, além das exceções.
const veSituacao = () => {
  const s = $('c_situacao');
  if (!s || estado.edicao.c !== 'atendimentos') return;
  const l = opcoesDeSituacao({ data: $('c_data').value, hora: $('c_hora').value, duracao: $('c_duracao').value }),
    v = EXCECOES.includes(s.value) && l.includes(s.value) ? s.value : l[0];
  s.innerHTML = l.map(o => `<option ${o === v ? 'selected' : ''}>${o}</option>`).join('');
};
function leFormulario() {
  const o = {};
  for (const f of CADASTROS[estado.edicao.c].f) {
    if (!f.k) continue;
    if (f.t === 'file') continue;
    const e = $('c_' + f.k);
    if (!e) continue;
    o[f.k] =
      f.t === 'dias' || f.t === 'multi'
        ? [...e.querySelectorAll(':checked')].map(i => i.value)
        : f.t === 'marca'
          ? e.checked
          : f.t === 'number'
            ? e.value === ''
              ? ''
              : +e.value
            : f.n
              ? limpaNumero(f.n, e.value)
              : e.value.trim();
  }
  return o;
}
$('dlg').addEventListener('submit', async e => {
  e.preventDefault();
  if (e.target.id === 'ftransf') return transfere(e.target.dataset.id);
  if (e.target.id === 'fresp') return respondeSup(e.target, e.submitter, refazFicha);
  if (!estado.edicao) return;
  const b = $('ok'),
    { c, id, base, versao } = estado.edicao,
    rotulo = c === 'atendimentos' ? b.textContent : 'Salvar',
    confirmado = b.dataset.semArquivo; // a perda do arquivo antigo, na segunda janela
  delete b.dataset.semArquivo;
  b.disabled = true;
  b.textContent = 'Salvando…';
  let sobe = null;
  try {
    const novo = { ...base, ...leFormulario() },
      datas = c === 'atendimentos' && !id ? datasEscolhidas(novo) : null,
      toda = c === 'atendimentos' && mudaToda(),
      a = $('c_arquivo')?.files[0],
      velho = base.arquivo?.id,
      ag = agenda();
    if (datas) {
      if (!datas.length) throw { m: 'Escolha pelo menos uma data.' };
      novo.data = datas[0];
      novo.situacao = 'Agendado';
    }
    // Os seguintes mudam junto: o lugar antigo deles não conta como conflito.
    if (toda) {
      const l = seguintes(estado.dados.atendimentos, base);
      ag.dados = { ...ag.dados, atendimentos: ag.dados.atendimentos.filter(a => !l.includes(a)) };
    }
    const tempo = estado.edicao.c === 'estagiarios' ? confereLimite(novo) || emailRepetido(estado.dados.estagiarios, id, novo) : confereAgenda(ag, c, id, novo);
    if (tempo) throw tempo;
    // O e-mail é a chave de entrada do aluno: a troca pede uma segunda confirmação.
    if (c === 'estagiarios' && id && base.email && mesmoEmail(base.email) !== mesmoEmail(novo.email) && b.dataset.email !== mesmoEmail(novo.email)) {
      b.dataset.email = mesmoEmail(novo.email);
      b.disabled = false;
      pedeOutroClique(b, novo.email ? 'Confirmar troca do e-mail' : 'Confirmar retirada do e-mail');
      mostraErro(
        $('ferro'),
        novo.email
          ? `O acesso passa de ${base.email} para ${novo.email}. A conta antiga deixa de entrar na hora. Confira o endereço com o aluno.`
          : `Sem e-mail, ${novo.nome} não consegue mais entrar no sistema.`,
      );
      return;
    }
    // Mover a repetição para trás pode ser o registro do que já aconteceu: avisa, sem impedir.
    const passado = toda ? avisoRealizados(novo) : '';
    if (passado && b.dataset.passado !== passado) {
      b.dataset.passado = passado;
      b.disabled = false;
      pedeOutroClique(b, 'Confirmar e salvar');
      mostraErro($('ferro'), passado);
      return;
    }
    // Quem deixa o tratamento sai da agenda, com a confirmação de quantos atendimentos serão cancelados.
    const cancela = c === 'pacientes' && id && base.status === 'Em tratamento' && novo.status !== 'Em tratamento' ? aDesmarcar(id).length : 0;
    if (cancela && b.dataset.cancela !== String(cancela)) {
      b.dataset.cancela = cancela;
      b.disabled = false;
      pedeOutroClique(b, 'Confirmar e salvar');
      mostraErro(
        $('ferro'),
        `${cancela === 1 ? 'O atendimento que ainda não aconteceu será cancelado' : `Os ${cancela} atendimentos que ainda não aconteceram serão cancelados`}.`,
      );
      return;
    }
    if (a) {
      if (!/^(application\/pdf|video\/(mp4|webm))$/.test(a.type)) throw { m: 'Escolha um arquivo em PDF, MP4 ou WebM.' };
      if (a.size > 32 * 1048576) throw { m: 'O arquivo passa de 32 MB. Use um link para ele.' };
    }
    // O arquivo que sai do material é apagado de vez.
    if (velho && !estado.demo && (a || $('c_tira')?.checked) && !confirmado) {
      b.disabled = false;
      b.textContent = rotulo;
      const acao = a ? 'Trocar arquivo' : 'Remover arquivo';
      return semVolta(
        acao,
        `<p><b>${esc(base.titulo)}</b></p><p class="guarda av">O arquivo ${esc(base.arquivo.nome)} não pode ser recuperado.</p>`,
        `${acao} e salvar`,
        () => {
          $('dlg2').close();
          b.dataset.semArquivo = 1;
          e.target.requestSubmit(b);
        },
      );
    }
    if (a) {
      b.textContent = 'Enviando arquivo…';
      try {
        sobe = await estado.anexos.upload(a);
      } catch (_) {
        throw { m: 'Não foi possível enviar o arquivo. Tente de novo ou use um link.' };
      }
      novo.arquivo = { id: sobe.id, nome: a.name, tipo: a.type };
    } else if ($('c_tira')?.checked) delete novo.arquivo;
    const n = toda ? quantosDaSerie() : (datas?.length ?? 1);
    if (toda) await salvaSerie(base, novo, versao);
    else if (n > 1) await repete(novo, datas);
    else if (c === 'pacientes' && id) await salvaPaciente(id, novo, versao, cancela);
    else await salva(c, id || 'i' + crypto.randomUUID(), novo, versao);
    if (velho && velho !== novo.arquivo?.id && !estado.demo) estado.anexos?.delete(velho).catch(() => {});
    fecha();
    toast(toda ? `${contaAtendimentos(n)} alterados.` : n > 1 ? `${contaAtendimentos(n)} marcados.` : 'Salvo.');
  } catch (x) {
    if (sobe) estado.anexos.delete(sobe.id).catch(() => {});
    if ($('ferro')) {
      mostraErro($('ferro'), x?.m || FALHA);
      b.disabled = false;
      b.textContent = rotulo;
    }
  }
});
// A cada tecla, para o aviso já estar na tela quando a pessoa for salvar.
$('dlg').addEventListener('input', () => estado.edicao && veAviso());
$('dlg').addEventListener('change', e => {
  if (e.target.id === 'c_clinica') {
    const v = leFormulario();
    for (const f of CADASTROS[estado.edicao.c].f)
      if (f.t === 'ref' || f.t === 'multi') {
        const h = $('c_' + f.k),
          n = document.createElement('div');
        const keep = [].concat(v[f.k] || []).filter(i => {
          const x = estado.dados[f.r].find(x => x.id === i);
          return x && (!x.clinica || x.clinica === v.clinica);
        });
        n.innerHTML = campo(f, f.t === 'ref' ? keep[0] || '' : keep, v.clinica);
        (f.t === 'ref' ? h.closest('label') : h).replaceWith(n.firstElementChild);
      }
  }
  if (e.target.id === 'c_paciente' && estado.edicao.c === 'atendimentos') {
    const p = estado.dados.pacientes.find(x => x.id === e.target.value);
    if (p) {
      if (!$('c_clinica').value) {
        $('c_clinica').value = p.clinica;
        $('c_clinica').dispatchEvent(new Event('change', { bubbles: true }));
      }
      $('c_psicologo').value = p.psicologo || estado.responsavel;
    }
  }
  if (estado.edicao) {
    veParticipa();
    veTermino();
    veEstagio();
    vePreferencia();
    if (e.target.id !== 'c_situacao') veSituacao();
    if (estado.edicao.c === 'atendimentos') veRepeticao(leFormulario(), e.target);
    veAviso();
  }
});
$('dlg').addEventListener('click', e => {
  const b = e.target.closest('[data-toda]');
  if (!b) return;
  escolheToda(b);
  veRepeticao(leFormulario());
  veAviso();
});
// Botão Excluir do formulário: o primeiro toque pede a confirmação.
export async function excluiAberto(b) {
  const d = b.dataset;
  const { c, id, base, versao } = estado.edicao,
    n = c === 'pacientes' ? aDesmarcar(id).length : 0,
    toda = c === 'atendimentos' && mudaToda();
  if (c === 'estagiarios') return abreSaida(id, 'excluir', versao);
  const arquivo = !estado.demo && base.arquivo;
  if (arquivo?.id)
    return semVolta(
      'Excluir material',
      `<p><b>${esc(base.titulo)}</b></p><p class="guarda av">O arquivo ${esc(arquivo.nome)} não pode ser recuperado.</p>`,
      'Excluir material',
      async () => {
        await exclui(c, id, base, versao);
        fecha();
        estado.anexos?.delete(arquivo.id).catch(() => {});
        toast('Excluído.');
      },
    );
  if (!d.ok) {
    d.ok = 1;
    pedeOutroClique(b, 'Confirmar exclusão');
    if (toda) mostraErro($('ferro'), `Este atendimento e os seguintes serão excluídos, ${quantosDaSerie()} no total.`);
    if (n)
      mostraErro(
        $('ferro'),
        n === 1 ? 'O atendimento que ainda não aconteceu será cancelado.' : `Os ${n} atendimentos que ainda não aconteceram serão cancelados.`,
      );
    return;
  }
  b.disabled = true;
  try {
    if (toda) {
      const [k, volta] = await excluiSerie(base, versao);
      fecha();
      return toast(`${contaAtendimentos(k)} excluídos.`, () => desfeita(volta));
    }
    const [canc, desfaz] = await exclui(c, id, base, versao);
    fecha();
    toast(canc ? `Excluído. ${canc === 1 ? '1 atendimento cancelado' : canc + ' atendimentos cancelados'}.` : 'Excluído.', () => desfeita(desfaz));
  } catch (e) {
    b.disabled = false;
    toast(e?.m || FALHA);
  }
}
