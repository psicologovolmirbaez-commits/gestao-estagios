// Ficha de um cadastro, só para ver, com as ações dela.
import { agenda, CADASTROS, horas, marcadosFora, ordem, valorDe } from '../base/cadastros.js?v=84';
import { mostraErro } from '../base/campo.js?v=84';
import { dataBr, hoje, iso } from '../base/datas.js?v=84';
import { $, BOTAO_FECHAR, esc, tag, toast } from '../base/dom.js?v=84';
import { estado } from '../base/estado.js?v=84';
import { opcoesDeSituacao, situacao } from '../regras/atendimento.js?v=84';
import { CAMPOS_APAGAVEIS, CAMPOS_DA_PESSOA } from '../regras/campos.js?v=84';
import { conferePessoas, conflito } from '../regras/conflito.js?v=84';
import { estagiosDe, horasPorAtividade, podeNovo } from '../regras/estagio.js?v=84';
import { ENCERRADOS } from '../regras/opcoes.js?v=84';
import { cincoAnos, guardaDoPaciente } from '../regras/guarda.js?v=84';
import { excessos, fh, textoExcessos } from '../regras/tempo.js?v=84';
import { seguintes } from '../regras/repeticao.js?v=84';
import { FALHA, gravaNoExemplo, salvaSerie, servico } from '../servicos/gravar.js?v=84';
import { fichaPedido, fichaTempo } from './ficha-tempo.js?v=84';
import { contaAtendimentos, esteEos } from './repeticao.js?v=84';
import { avisoDaReuniao, avisoDoTermino, avisoVencido } from './supervisao.js?v=84';

// Registros de horas: os que esperam a conferência e os já conferidos, que o aluno não muda mais.
const versoesDe = l => Object.fromEntries(l.map(h => [h.id, estado.servicos?.versao('horas', h.id)]));
export let versoesHoras = {};
export async function confereHoras(id, ids, sim) {
  const p = Object.fromEntries(ids.map(i => [i, versoesHoras[i]]));
  if (estado.demo) ids.forEach(i => gravaNoExemplo('horas', i, { ...estado.dados.horas.find(h => h.id === i), conferido: sim ? iso(new Date()) : '' }));
  else await servico().conferirHoras(id, p, sim);
  const y = $('dlg').scrollTop;
  abreFicha('estagiarios', id);
  $('dlg').scrollTop = y;
  toast(sim ? (ids.length === 1 ? '1 registro conferido.' : ids.length + ' registros conferidos.') : 'Registro liberado para o aluno corrigir.');
}
// Horas do estagiário para conferência: total, soma por atividade e cada registro feito por ele.
function registrosDe(id, r, ampliada) {
  versoesHoras = versoesDe(r);
  const soma = l => fh(l.reduce((s, h) => s + (+h.horas || 0), 0)),
    sim = r.filter(h => h.conferido),
    nao = r.filter(h => !h.conferido),
    n = l => (l.length === 1 ? '1 registro' : l.length + ' registros');
  // Só os dias e as semanas do que falta conferir, na soma com tudo o que ele fez.
  const acima = textoExcessos(
    excessos(
      [
        ...r.map(h => ({ data: h.data, minutos: h.horas * 60 })),
        ...estado.dados.atendimentos.filter(a => a.estagiario === id && situacao(a) === 'Realizado').map(a => ({ data: a.data, minutos: +a.duracao })),
      ],
      nao.map(h => h.data),
      ampliada,
    ),
  );
  const li = h =>
      `<li><div class="lib"><span>${dataBr(h.data)}, <b>${fh(+h.horas)}</b>, ${esc(h.atividade)}</span>${h.conferido ? `<small>Conferido em ${dataBr(h.conferido)}</small><button class="link" data-libera="${esc(h.id)}" data-est="${esc(id)}">Liberar para correção</button>` : ''}</div>${h.obs ? `<p>${esc(h.obs)}</p>` : ''}</li>`,
    ul = l => `<ul class="ver">${l.map(li).join('')}</ul>`;
  return (
    `<p>${!sim.length ? 'Nenhum registro do estagiário foi conferido ainda.' : nao.length ? `Dos registros do estagiário, ${soma(sim)} já conferidas e ${soma(nao)} para conferir.` : 'Todos os registros do estagiário foram conferidos.'}</p>` +
    (nao.length
      ? `<section class="cf"><h4>Para conferir</h4>${acima ? `<p class="guarda av" id="fhexc"><b>Acima do limite da lei:</b> ${acima}. Você pode conferir assim mesmo.</p>` : ''}${nao.length > 10 ? `<details><summary>${n(nao)}</summary>${ul(nao)}</details>` : ul(nao)}<p class="none">Depois da conferência, o aluno não altera nem exclui estes registros.</p><p class="err" id="fhmsg" role="alert" hidden></p><div class="bar"><button class="pri" data-confereh="${esc(id)}">Conferir ${n(nao)}</button></div></section>`
      : '') +
    (sim.length ? `<details><summary>${sim.length === 1 ? '1 registro conferido' : sim.length + ' registros conferidos'}</summary>${ul(sim)}</details>` : '')
  );
}
function fichaHoras(id, x) {
  const r = ordem(
      'horas',
      estado.dados.horas.filter(h => h.estagiario === id),
    ),
    t = horas(id),
    m = +x.meta || 0,
    por = horasPorAtividade(estado.dados, id).filter(p => p[1]),
    fora = por.filter(p => !p[2]).reduce((s, p) => s + p[1], 0);
  return `<h3>Horas</h3><div class="hr" style="grid-template-columns:minmax(0,1fr) auto">${m ? `<div class="tr"><i style="width:${Math.min(100, (t / m) * 100)}%"></i></div>` : '<div class="none">Sem total exigido na ficha</div>'}<span><b>${fh(t)}</b>${m ? ' de ' + fh(m) : ''}</span></div>${
    t
      ? `<p>${por
          .filter(p => p[2])
          .map(([a, n]) => `${a}: ${fh(n)}`)
          .join(' · ')}</p>`
      : ''
  }${fora ? `<p>Fora do total: ${fh(fora)} de estudo e relatórios, que a faculdade não aceita.</p>` : ''}${r.length ? registrosDe(id, r, x.ampliada) : '<p class="none">O estagiário ainda não registrou horas.</p>'}`;
}
// Os outros estágios da mesma pessoa, do mais novo para o mais antigo.
function fichaEstagios(x) {
  const l = estagiosDe(estado.dados.estagiarios, x);
  if (l.length < 2) return '';
  return `<h3>Estágios desta pessoa</h3><div class="eps">${l
    .map((e, i) => {
      const n = `${i + 1}º estágio, ${esc((e.tipo || '').replace('Estágio ', ''))}`,
        h = horas(e.id);
      return `<div><span>${e.id === x.id ? `<b>${n}</b>` : `<button class="link" data-ver="estagiarios" data-id="${esc(e.id)}">${n}</button>`}</span><small>${esc([e.clinica, e.inicio && (ENCERRADOS.includes(e.status) && e.encerrado ? `${dataBr(e.inicio)} a ${dataBr(e.encerrado)}` : 'desde ' + dataBr(e.inicio)), h && fh(h), e.status].filter(Boolean).join(' · '))}</small></div>`;
    })
    .reverse()
    .join('')}</div>`;
}
// O que muda a vida do estágio fica no alto, com a ação ao lado da informação.
function fichaSituacao(x) {
  const saiu = ENCERRADOS.includes(x.status),
    id = esc(x.id),
    linha = (r, v, b) => `<div><span>${r}</span><b>${v}</b>${b}</div>`,
    acesso = () =>
      linha(
        'Acesso do aluno',
        (x.acesso < hoje() ? 'Terminou em ' : 'Até ') + dataBr(x.acesso),
        `<button class="link" data-acesso="${id}">Mudar data</button>`,
      );
  return `<section class="situ">${linha(
    'Situação',
    tag(x.status) + (saiu ? (x.encerrado ? ' em ' + dataBr(x.encerrado) : '') : x.status === 'Ativo' && x.fim ? ' até ' + dataBr(x.fim) : ''),
    saiu
      ? `<button class="link" data-reabre="${id}">Reabrir</button>`
      : x.status === 'Ativo'
        ? `<button class="link" data-encerra="${id}">Encerrar</button>`
        : '',
  )}${x.acesso && podeNovo(estado.dados.estagiarios, x) ? acesso() : ''}</section>`;
}
// Depois que o paciente sai: até quando os dados ficam e, passado o prazo, como apagar.
function fichaGuarda(x) {
  if (x.status === 'Em tratamento') return '';
  const ate = guardaDoPaciente(estado.dados.atendimentos, x.id, x.inicio);
  if (!ate) return '';
  return `<p class="fimd">${ate < hoje() ? `O prazo de cinco anos terminou em ${dataBr(ate)}. <button class="link bad" data-apagapac="${esc(x.id)}">Apagar dados</button>` : `Dados guardados até ${dataBr(ate)}, cinco anos depois do ${ate === cincoAnos(x.inicio) ? 'início do tratamento' : 'último atendimento'}.`}</p>`;
}
// O cadastro mudou em outro aparelho com a ficha aberta: mostra como está agora, e o motivo da recusa. Devolve se era esse o caso.
export async function refazFicha(ficha, erro) {
  await erro?.relido;
  if (!ficha || estado.ficha !== ficha || estado.servicos?.versao(ficha.c, ficha.id) === ficha.versao) return false;
  if (!estado.dados[ficha.c].some(y => y.id === ficha.id)) return false;
  abreFicha(ficha.c, ficha.id);
  const p = $('ferro'),
    m = 'Este cadastro mudou depois que você abriu, e nada foi salvo. Agora ele aparece como está.';
  // Sem o campo de erro, a ficha não tem mais o que responder: o pedido foi cancelado, por exemplo.
  if (!p) toast(m);
  else {
    p.className = 'err';
    mostraErro(p, m);
  }
  return true;
}
const NA_FICHA = 5; // atendimentos de cada lado: próximos e últimos
export function abreFicha(c, id) {
  const x = estado.dados[c].find(y => y.id === id);
  if (!x) return;
  estado.ficha = { c, id, versao: estado.servicos?.versao(c, id) };
  estado.edicao = null;
  const s = CADASTROS[c];
  let m = '';
  const linha = (cc, y) =>
      `<div><button class="link" data-ver="${cc}" data-id="${esc(y.id)}">${esc(CADASTROS[cc].nome(y))}</button>${cc === 'atendimentos' ? ' ' + tag(y.situacao) : ''}</div>`,
    lst = (t, cc, r) =>
      `<h3>${t}</h3>${r.length ? `<div class="cols">${r.map(y => linha(cc, y)).join('')}</div>` : '<p class="none">Nada registrado ainda.</p>'}`;
  // Só os mais próximos de hoje. A lista inteira fica na tela Atendimentos, com páginas e períodos.
  const atendimentos = quem => {
    const l = ordem(
        'atendimentos',
        estado.dados.atendimentos.filter(a => a[quem] === id),
      ),
      passou = a => situacao({ ...a, situacao: '' }) === 'Realizado',
      parte = (t, p) =>
        `<section><h4>${t}</h4>${
          p
            .slice(0, NA_FICHA)
            .map(a => linha('atendimentos', a))
            .join('') || '<p class="none">Nenhum.</p>'
        }</section>`,
      vem = l.filter(a => !passou(a)).reverse(),
      foi = l.filter(passou);
    if (!l.length) return lst('Atendimentos', 'atendimentos', l);
    return `<h3>Atendimentos</h3><div class="cols">${parte('Próximos', vem)}${parte('Últimos', foi)}</div>${Math.max(vem.length, foi.length) > NA_FICHA ? `<p><button class="link" data-todos="${c}" data-id="${esc(id)}">Ver todos os atendimentos</button></p>` : ''}`;
  };
  if (c === 'estagiarios')
    m =
      fichaEstagios(x) +
      lst(
        'Pacientes',
        'pacientes',
        ordem(
          'pacientes',
          estado.dados.pacientes.filter(p => estado.dados.atendimentos.some(a => a.paciente === p.id && a.estagiario === id)),
        ),
      ) +
      atendimentos('estagiario');
  if (c === 'atendimentos')
    m = `<label class="f">Situação<select data-sit="${esc(id)}">${opcoesDeSituacao(x)
      .map(o => `<option ${o === situacao(x) ? 'selected' : ''}>${o}</option>`)
      .join('')}</select><em>Passa a Realizado sozinho quando o horário termina.</em></label><p id="ferro" role="status" hidden></p>`;
  if (c === 'supervisoes')
    m = [avisoVencido(x), avisoDoTermino(x), avisoDaReuniao(x)]
      .filter(Boolean)
      .map(a => `<p class="guarda av">${esc(a)}</p>`)
      .join('');
  if (c === 'supervisoes' && x.situacao === 'Pedida')
    m += `<form id="fresp" data-id="${esc(id)}"><label class="f">Recado para o estagiário <span class="op">(opcional)</span><textarea name="resposta" maxlength="500">${esc(x.resposta)}</textarea></label><p class="err" id="ferro" role="alert" hidden></p><div class="bar"><button class="pri" value="Confirmada">Confirmar</button><button class="bad" value="Recusada">Recusar</button></div></form>`;
  if (c === 'pacientes')
    m =
      (x.transferencias.length
        ? `<h3>Transferências entre as clínicas</h3><ul class="ver">${x.transferencias.map(t => `<li>${dataBr(t.data)}, de ${esc(t.de)} para ${esc(t.para)}</li>`).join('')}</ul>`
        : '') +
      (marcadosFora(x).length ? lst('Ainda marcados na outra clínica', 'atendimentos', marcadosFora(x)) : '') +
      atendimentos('paciente') +
      fichaGuarda(x);
  const est = c === 'estagiarios',
    novo = est && podeNovo(estado.dados.estagiarios, x),
    // Na ficha do estagiário, a situação e o término já estão no alto.
    fora = ['nome', 'titulo', ...(est ? ['status', 'encerrado'] : []), ...(c === 'atendimentos' ? ['situacao'] : []), ...(x.ampliada ? [] : ['ampliada'])],
    dl = l =>
      `<dl>${l
        .map(f => {
          const v = valorDe(c, f.k, x);
          return v === ''
            ? ''
            : `<div><dt>${f.l}</dt><dd>${f.t === 'url' && /^https:\/\//.test(v) ? `<a href="${esc(v)}" target="_blank" rel="noopener" style="color:inherit">${esc(v)}</a>` : f.k === 'clinica' ? tag(v) : esc(v)}</dd></div>`;
        })
        .join('')}</dl>`,
    fs = s.f.filter(f => f.k && !fora.includes(f.k)),
    daPessoa = f => est && CAMPOS_DA_PESSOA.includes(f.k),
    apaga =
      novo && CAMPOS_APAGAVEIS.some(k => x[k])
        ? `<p class="fimd">Horas, atendimentos e relatórios continuam guardados. <button class="link bad" data-apagadados="${esc(id)}">Apagar dados pessoais</button></p>`
        : '';
  $('dlg').innerHTML =
    `<div class="ficha"><h2 id="dt">${esc(s.nome(x))}</h2>${est ? fichaSituacao(x) + fichaPedido(x) + fichaTempo(x) + fichaHoras(id, x) + '<h3>Estágio</h3>' : ''}${dl(fs.filter(f => !daPessoa(f)))}${m}${est ? `<details class="pes"><summary>Dados pessoais e contato de emergência</summary>${dl(fs.filter(daPessoa))}${apaga}</details>` : ''}<div class="act" style="margin-top:20px"><button class="r" data-fecha="1">Fechar</button>${c === 'pacientes' && x.status === 'Em tratamento' ? `<button data-transf="${esc(id)}">Transferir de clínica</button>` : ''}${novo ? `<button data-novoest="${esc(id)}">Novo estágio</button>` : ''}<button class="${m.includes('id="fresp"') ? '' : 'pri'}" data-edit="${c}" data-id="${esc(id)}">Editar</button></div>${BOTAO_FECHAR}</div>`;
  if (!$('dlg').open) $('dlg').showModal();
  $('dlg').scrollTop = 0;
}
// Situação trocada na ficha do atendimento: grava na hora e avisa ali mesmo.
// Ao cancelar um atendimento que se repete e ainda tem outros pela frente, pergunta antes até onde vai. "toda" é a resposta.
export async function mudaSit(t, toda) {
  const x = estado.dados.atendimentos.find(a => a.id === t.dataset.sit);
  if (!x) return;
  const novo = { ...x, situacao: t.value };
  const diz = (m, erro) => {
    const p = $('ferro');
    if (!p) return;
    p.textContent = m;
    p.className = erro ? 'err' : '';
    if (erro) mostraErro(p, m);
    else p.hidden = false;
  };
  $('sitq')?.remove();
  const l = t.value === 'Cancelado' && x.situacao !== 'Cancelado' ? seguintes(estado.dados.atendimentos, x) : [];
  if (l.length && toda === undefined) {
    $('ferro').hidden = true;
    $('ferro').insertAdjacentHTML(
      'afterend',
      `<div class="guarda" id="sitq" role="status"><p>Este atendimento se repete. O que você quer cancelar?</p><div class="bar"><button data-cancela="">Só este</button><button data-cancela="1">${esteEos(l.length)}</button></div></div>`,
    );
    return;
  }
  const cf = x.situacao === 'Cancelado' && (conferePessoas(agenda(), 'atendimentos', x.id, novo) || conflito(agenda(), x.id, novo));
  if (cf) {
    t.value = x.situacao;
    return diz(cf.m, 1);
  }
  const ficha = estado.ficha;
  t.disabled = true;
  try {
    if (toda) await salvaSerie(x, novo, ficha?.versao ?? null);
    else if (estado.demo) gravaNoExemplo('atendimentos', x.id, novo);
    else await servico().situacao(x.id, novo.situacao, ficha?.versao ?? null);
    if (ficha) ficha.versao = estado.servicos?.versao('atendimentos', x.id);
    diz(toda ? `${contaAtendimentos(l.length + 1)} cancelados.` : 'Situação atualizada.');
  } catch (e) {
    if (await refazFicha(ficha, e)) return;
    t.value = x.situacao;
    diz(e?.m || FALHA, 1);
  }
  t.disabled = false;
}
$('dlg').addEventListener('click', e => {
  const b = e.target.closest('#sitq [data-cancela]');
  if (b) mudaSit($('dlg').querySelector('[data-sit]'), !!b.dataset.cancela);
});
