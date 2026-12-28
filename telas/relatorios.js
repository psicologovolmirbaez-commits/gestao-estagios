// Relatórios (envio e avaliação), convites e política de uso. O app.js chama estas telas e passa as ferramentas em "h".
import { conexao } from '../servicos/conexao.js?v=64';
import { mostraErro } from '../base/campo.js?v=64';
import { RASCUNHO_POLITICA } from '../base/politica.js?v=64';
import { ATIVIDADES, ESTUDO } from '../regras/campos.js?v=64';
import { avisoTermino, limiteDe } from '../regras/tempo.js?v=64';
import { agendaDoEstagiario } from './agenda.js?v=64';
import { telasDeEntrada } from './entrada.js?v=64';

export const telasDeEstagio = h => {
  const { $, esc, toast, tag } = h;
  // Mudou aqui, mude também public.relatorio_reservar no banco.
  const TIPOS_BASICO = ['Semanal', 'Seminário'],
    TIPOS_ESPECIFICO = ['Relatório'],
    TIPOS = [...TIPOS_BASICO, ...TIPOS_ESPECIFICO],
    SITS = ['Enviado', 'Em avaliação', 'Devolvido', 'Aprovado'];
  // Orientação única para os textos em que um paciente pode ser citado.
  const SIGLAS = 'Se citar um paciente, use só as siglas do nome e do último sobrenome. Ex.: Maria da Silva vira M. S.';
  const quando = d => (d ? new Date(d).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '');
  const tam = n => (n < 1048576 ? Math.max(1, Math.round(n / 1024)) + ' KB' : (n / 1048576).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' MB');
  const nota = n => (n === null || n === undefined ? '' : (+n).toLocaleString('pt-BR'));
  const op = (l, v, vazio) =>
    (vazio ? `<option value="">${vazio}</option>` : '') +
    l
      .map(o => {
        const [a, b] = Array.isArray(o) ? o : [o, o];
        return `<option value="${esc(a)}" ${a === v ? 'selected' : ''}>${esc(b)}</option>`;
      })
      .join('');
  const falha = x => x?.m || 'Não foi possível concluir. Verifique a internet e tente de novo.';
  let estagio = '',
    sis = null,
    rel = null,
    hor = null,
    dados = null,
    feitas,
    sema = null,
    conv = null,
    pol,
    ligada = false,
    erro = '',
    sit = '',
    tipo = '',
    ativos = '',
    busca = '',
    vez = 0;

  const abreDlg = html => {
    h.limpaDlg();
    $('dlg').innerHTML = html.replace(/<\/(form|div)>$/, h.X + '$&');
    if (!$('dlg').open) $('dlg').showModal();
    $('dlg').scrollTop = 0;
  };
  const acoes = (ok, extra = '') =>
    `<p class="err" id="ferro" role="alert" hidden></p><div class="act">${extra}<button type="button" class="r" data-fecha="1">Cancelar</button><button class="pri" id="ok">${ok}</button></div>`;
  // Liga um formulário do diálogo: trava o botão, mostra o erro e devolve os valores.
  function aoEnviar(fn, durante) {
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
          mostraErro($('ferro'), falha(x));
          bs.forEach(y => {
            y.disabled = false;
          });
          b.textContent = t;
        }
      }
    });
  }

  async function abrir(view) {
    sis ||= await conexao.use('sistema').catch(() => null);
    if (!sis) return;
    const n = ++vez;
    erro = '';
    try {
      if (view === 'convites') {
        const r = await Promise.all([sis.convites(), sis.politica(), sis.entradaLigada()]);
        if (n !== vez) return;
        [conv, pol, ligada] = r;
      } else if (view === 'horas') {
        const r = await sis.horas();
        if (n !== vez) return;
        hor = r;
      } else if (view === 'dados') {
        dados = null;
        const r = await Promise.all([sis.meusDados(), sis.horas(), sis.semana(hoje())]);
        if (n !== vez) return;
        [dados, hor] = r;
        feitas = cumpridas(hor, r[2]);
      } else if (view === 'agenda') {
        const r = await ag.abrir(
          sis,
          () => n === vez,
          () => h.pinta(),
        );
        if (n !== vez) return;
        sema = r;
        estagio = r.tipo;
      } else if (view === 'meus') {
        const r = await Promise.all([sis.relatorios(), estagio || sis.semana(h.iso(h.inicioDaSemana())).then(s => s.tipo)]);
        if (n !== vez) return;
        [rel, estagio] = r;
      } else {
        const r = await sis.relatorios();
        if (n !== vez) return;
        rel = r;
      }
    } catch (x) {
      if (n !== vez) return;
      erro = falha(x);
    }
    h.pinta();
  }
  const espera = pronto => (erro ? `<p class="err" role="alert">${esc(erro)}</p>` : pronto ? '' : '<p>Carregando…</p>');
  const ico = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`,
    SETA = 'M8 16L17 7M9 7h8v8',
    VAI = 'M9 6l6 6-6 6';
  const curta = d =>
    d
      ? new Date(d).toLocaleDateString('pt-BR', {
          day: '2-digit',
          month: '2-digit',
          ...(new Date(d).getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }),
        })
      : '';
  const ehPdf = v => /\.pdf$/i.test(v.nome);
  const abreVersao = (v, t) => `<button type="button" class="link lk" data-abre="${esc(v.id)}">${t}${ico(SETA)}</button>`;
  const recado = (t, c) => (c ? `<div class="rec"><small>${t}</small>${esc(c)}</div>` : '');
  const arquivo = v =>
    `<div class="arq"><span class="mi">${ico('M6 3h9l4 4v14H6zM15 3v4h4M9 13h6M9 17h4')}</span><div><b>Versão ${+v.numero}</b><small>${esc([ehPdf(v) ? 'PDF' : 'Word', tam(v.tamanho), 'enviada em ' + quando(v.criada_em)].join(', '))}</small></div>${abreVersao(v, ehPdf(v) ? 'Abrir' : 'Baixar')}</div>`;
  const anteriores = (r, t) => {
    const l = r.relatorio_versoes.slice(1);
    return l.length
      ? `<h3>${l.length === 1 ? 'Versão anterior' : 'Versões anteriores'}</h3>${l.map(v => `<p>${abreVersao(v, 'Versão ' + +v.numero)} <small>enviada em ${esc(curta(v.criada_em))}</small></p>${recado(t, v.comentario)}`).join('')}`
      : '';
  };
  // Os três grupos das listas. Em cada um, o mais recente fica no topo.
  const GRUPOS = [
    ['avaliar', ['Enviado', 'Em avaliação']],
    ['Devolvido', ['Devolvido']],
    ['Aprovado', ['Aprovado']],
  ];
  const data = r => (['Devolvido', 'Aprovado'].includes(r.situacao) && r.avaliado_em) || r.enviado_em;
  const grupo = (l, g) => l.filter(r => GRUPOS.find(x => x[0] === g)[1].includes(r.situacao)).sort((a, b) => new Date(data(b)) - new Date(data(a)));
  const secao = (t, l, linha) =>
    l.itens?.length || l.length
      ? `<section><h2 class="as">${t} <small>${l.total ?? l.length}</small></h2>${(l.itens || l).map(linha).join('')}${l.rodape || ''}</section>`
      : '';
  const porPagina = (k, l) => ({ ...h.fatia(k, l), total: l.length });
  const RECENTES = 5; // quantos devolvidos e aprovados aparecem com todos os grupos na tela
  // O semanal já diz o que é no título. Nos outros, o tipo entra na frente quando falta.
  const nomeDe = r => (r.tipo === 'Semanal' || r.titulo.toLowerCase().startsWith(r.tipo.toLowerCase()) ? r.titulo : r.tipo + ': ' + r.titulo);
  const passou = r =>
    (r.nota === null ? '' : `<b>Nota ${esc(nota(r.nota))}</b>`) +
    `<span>${r.situacao === 'Aprovado' ? 'Aprovado' : r.situacao === 'Devolvido' ? 'Devolvido' : 'Enviado'} em ${esc(curta(data(r)))}</span>`;
  const selo = s => `<span class="tag s${SITS.indexOf(s)}">${esc(s)}</span>`;

  // ---------- Estagiário ----------
  function meus() {
    const p = espera(rel);
    if (p) return p;
    if (!rel.length)
      return '<section class="vazio"><h2>Nenhum relatório enviado</h2><p>Envie em PDF ou Word, com até 10 MB. Depois acompanhe aqui a situação, a nota e os comentários.</p></section>';
    const linha = r =>
      `<article class="rl"><div><button class="link" data-rver="${esc(r.id)}">${esc(nomeDe(r))}</button><p>${esc([r.periodo, r.colegas && 'em grupo com ' + r.colegas].filter(Boolean).join(', '))}</p></div><div class="dr">${r.situacao === 'Em avaliação' ? selo(r.situacao) : ''}${passou(r)}</div>${ico(VAI)}</article>`;
    return (
      secao(
        'Para corrigir',
        grupo(rel, 'Devolvido'),
        r =>
          `<article class="cor"><div><button class="link" data-rver="${esc(r.id)}">${esc(nomeDe(r))}</button><p>${esc([r.periodo, 'devolvido em ' + curta(data(r))].join(', '))}</p></div><button class="pri" data-rel="${esc(r.id)}">Enviar correção</button>${recado('Comentário do Volmir', r.comentario)}</article>`,
      ) +
      secao('Em análise', grupo(rel, 'avaliar'), linha) +
      secao('Aprovados', porPagina('', grupo(rel, 'Aprovado')), linha)
    );
  }
  function verMeu(id) {
    const r = rel.find(x => x.id === id);
    if (!r) return;
    const envia = { Devolvido: 'Enviar correção', Enviado: 'Trocar o arquivo' }[r.situacao];
    abreDlg(
      `<div class="relat"><h2 id="dt">${esc(nomeDe(r))}</h2><p>${selo(r.situacao)} ${r.nota === null ? '' : `<b>Nota ${esc(nota(r.nota))}</b> `}${esc(r.periodo)}</p>${r.relatorio_versoes[0] ? arquivo(r.relatorio_versoes[0]) : ''}${recado('Comentário do Volmir', r.comentario)}${anteriores(r, 'Comentário do Volmir')}${r.tipo === 'Semanal' ? `<h3>Colegas do grupo</h3><p>${esc(r.colegas || 'Nenhum colega informado.')}</p><button type="button" data-colegas="${esc(r.id)}">${r.colegas ? 'Mudar colegas' : 'Informar colegas'}</button>` : ''}<div class="act"><button type="button" class="r" data-fecha="1">Fechar</button>${envia ? `<button type="button" class="pri" data-rel="${esc(r.id)}">${envia}</button>` : ''}</div></div>`,
    );
  }
  // Semanas para o relatório semanal: a atual e as sete anteriores.
  const semanas = () =>
    Array.from({ length: 8 }, (_, i) => {
      const a = new Date();
      a.setHours(12, 0, 0, 0);
      a.setDate(a.getDate() - ((a.getDay() + 6) % 7) - i * 7);
      const b = new Date(a);
      b.setDate(b.getDate() + 5);
      return [h.fd(h.iso(a)), `${h.fd(h.iso(a)).slice(0, 5)} a ${h.fd(h.iso(b))}`];
    });
  const campoColegas = v =>
    `<label class="f w" id="lcol">Colegas do grupo <span class="op">(opcional)</span><input name="colegas" maxlength="300" value="${esc(v)}" placeholder="Ex.: Ana Souza e Bruno Lima"><em>Se o relatório foi feito em grupo, um envio basta. Só o Volmir vê estes nomes.</em></label>`;
  function formColegas(id) {
    const r = rel.find(x => x.id === id);
    abreDlg(
      `<form><h2 id="dt" style="margin-bottom:18px">Colegas do grupo</h2><p>${esc(r.titulo)}</p><fieldset>${campoColegas(r.colegas)}</fieldset>${acoes('Salvar')}</form>`,
    );
    aoEnviar(async f => {
      await sis.colegas(r.id, f.get('colegas'));
      h.fecha();
      toast('Colegas salvos.');
      abrir('meus');
    }, 'Salvando…');
  }
  function formEnvio(id) {
    const r = id && rel.find(x => x.id === id),
      basico = /básico/i.test(estagio || ''),
      sems = semanas();
    abreDlg(
      `<form><h2 id="dt" style="margin-bottom:18px">${r ? 'Nova versão de ' + esc(r.titulo) : 'Enviar relatório'}</h2><fieldset>${r ? '' : `<label class="f">Tipo<select name="tipo" required>${basico ? op(TIPOS_BASICO, 'Semanal') : op(TIPOS_ESPECIFICO, 'Relatório')}</select></label>${basico ? `<label class="f" id="lsem">Semana observada<select name="semana">${op(sems)}</select></label>${campoColegas('')}` : ''}<label class="f" id="lper">${basico ? 'Data do seminário' : 'Período'}<input name="periodo" required maxlength="60" placeholder="${basico ? 'Ex.: 12/12/2026' : 'Ex.: dezembro de 2026'}"></label><label class="f w" id="ltit">Título<input name="titulo" required minlength="3" maxlength="120"><em>${SIGLAS}</em></label>`}<label class="f w">Arquivo<input name="arquivo" type="file" required accept=".pdf,.doc,.docx"><em>PDF ou Word, com até 10 MB.</em></label></fieldset><div class="ace"><label><input type="checkbox" name="sem_pacientes" value="sim" required><span>Confirmo que pacientes só são citados quando necessário e, sempre que possível, pelas siglas do nome e do último sobrenome. Ex.: Maria da Silva vira M. S.</span></label></div>${acoes('Enviar')}</form>`,
    );
    const fm = $('dlg').querySelector('form');
    // O semanal dispensa título e período: os dois saem da semana escolhida.
    const veTipo = () => {
      const s = fm.tipo.value === 'Semanal';
      $('lsem').hidden = $('lcol').hidden = !s;
      $('lper').hidden = $('ltit').hidden = fm.periodo.disabled = fm.titulo.disabled = s;
    };
    if (basico && !r) {
      fm.tipo.addEventListener('change', veTipo);
      veTipo();
    }
    aoEnviar(async f => {
      const a = f.get('arquivo'),
        semanal = f.get('tipo') === 'Semanal',
        colegas = semanal ? f.get('colegas').trim() : '';
      if (semanal) {
        f.set('titulo', 'Observação da semana de ' + f.get('semana'));
        f.set('periodo', sems.find(s => s[0] === f.get('semana'))[1]);
      }
      if (!/\.(pdf|docx?)$/i.test(a.name)) throw { m: 'Envie o arquivo em PDF ou Word.' };
      if (a.size > 10485760) throw { m: 'O arquivo passa de 10 MB.' };
      if (r) f.set('relatorio', r.id);
      await sis.enviar(f);
      h.fecha();
      let aviso = 'Relatório enviado.';
      // O último enviado é o que acabou de chegar.
      if (colegas)
        await sis
          .relatorios()
          .then(l => sis.colegas(l[0].id, colegas))
          .catch(() => {
            aviso = 'Relatório enviado, mas os colegas não foram salvos. Abra o relatório e use “Informar colegas”.';
          });
      toast(aviso);
      abrir('meus');
    }, 'Enviando…');
  }

  // Horas cumpridas até agora e as de hoje, para o aviso da carga horária. A semana traz os atendimentos de hoje.
  function cumpridas(r, semana) {
    const vale = r.registros.filter(x => r.estudo !== false || x.atividade !== ESTUDO),
      soma = l => l.reduce((s, x) => s + +x.horas, 0);
    return {
      total: (+r.atendimentos || 0) + soma(vale),
      hoje:
        soma(vale.filter(x => x.data === hoje())) +
        semana.atendimentos.filter(a => a.data === hoje() && a.situacao === 'Realizado').reduce((s, a) => s + (+a.duracao || 0) / 60, 0),
    };
  }
  // ---------- Estagiário: meus dados. O formulário fica em cadastro.js ----------
  function telaDados() {
    const p = espera(dados);
    if (p) return p;
    const d = dados;
    // O formulário só pode ser montado depois que a página recebe a caixa dele.
    queueMicrotask(() => {
      const cx = $('md');
      if (cx && !cx.firstChild)
        telasDeEntrada.meusDados(
          cx,
          d,
          [
            ['Nome', d.nome],
            ['E-mail de acesso', d.email],
            ['Data de nascimento', h.fd(d.nascimento)],
            ['Instituição de ensino', d.faculdade],
            ['Semestre', d.semestre],
            ['Modalidade do curso', d.modalidade],
            ['Tipo de estágio', d.tipo],
            ['Clínica', d.clinica],
          ],
          async f => {
            await sis.meusDadosSalvar(f);
            Object.assign(d, f);
            toast('Dados salvos.');
          },
          async t => {
            const r = await sis.meuTempoSalvar(t);
            toast('Datas e horas salvas.');
            return r;
          },
          feitas,
        );
    });
    return '<div id="md"></div>';
  }

  // ---------- Estagiário: agenda, só para consulta. As visões ficam em agenda.js ----------
  const ag = agendaDoEstagiario({ ...h, ico });
  const agenda = () => {
    guardaVistas();
    return ag.tela(espera, avisoSup());
  };
  // Avisos de supervisão, do mais ao menos importante. A cancelada só avisa quando não foi o próprio estagiário quem cancelou, e a excluída, só quando ele já a conhecia.
  const AVISOS = [
      ['Cancelada', 't-mal'],
      ['Excluída', 's0'],
      ['Recusada', 't-av'],
      ['Confirmada', 't-ok'],
    ],
    tomSup = s => AVISOS.find(a => a[0] === s.situacao)[1];
  const comAviso = () =>
    AVISOS.flatMap(([sit]) =>
      sups().filter(s => s.situacao === sit && s.data >= hoje() && (sit === 'Cancelada' ? s.avisar : sit !== 'Excluída' || jaVistas().includes(s.id))),
    );
  const desfeitas = () => comAviso().filter(s => s.situacao !== 'Confirmada');
  // O "Entendi" fica só neste navegador. A chave leva a situação e o horário: se um deles mudar, o aviso volta.
  let lidos = [],
    vistas = [];
  // As supervisões que já apareceram neste navegador. Se uma delas for excluída por erro de registro, o estagiário precisa saber; se nunca apareceu, some sem aviso.
  const jaVistas = () => {
    try {
      return JSON.parse(localStorage.supVistas || '[]');
    } catch (_) {
      return vistas;
    }
  };
  function guardaVistas() {
    if (!sema) return;
    const l = jaVistas(),
      n = sups()
        .filter(s => valem(s) || l.includes(s.id))
        .map(s => s.id);
    if (n.join() !== l.join()) {
      vistas = n;
      try {
        localStorage.supVistas = JSON.stringify(n);
      } catch (_) {
        /* vale até fechar a página */
      }
    }
  }
  const valem = s => s.data >= hoje() && ['Pedida', 'Confirmada'].includes(s.situacao);
  const chave = s => [s.id, s.situacao, s.data, s.hora].join(' ');
  const jaLidos = () => {
    try {
      return JSON.parse(localStorage.supLidas || '[]');
    } catch (_) {
      return lidos;
    }
  };
  const novas = () => {
    const l = jaLidos();
    return comAviso().filter(s => !l.includes(chave(s)));
  };
  const entendi = () => {
    lidos = comAviso().map(chave);
    try {
      localStorage.supLidas = JSON.stringify(lidos);
    } catch (_) {
      /* vale até fechar a página */
    }
    h.pinta();
  };
  const ERRO = 'Houve um erro no registro. Não é um cancelamento. Se precisar, peça outro horário.';
  const itemAviso = s =>
    `<li class="rec"><b>${diaCurto(s.data)}, às ${esc(s.hora)}</b><span class="tag ${tomSup(s)}">${s.situacao}</span>${s.resposta || s.situacao !== 'Confirmada' ? `<p>${s.situacao === 'Excluída' ? ERRO : esc(s.resposta) || 'Sem recado.'}</p>` : ''}</li>`;
  // Uma linha só, com qualquer número de avisos: o mais importante primeiro e a cor dele.
  function avisoSup() {
    const l = novas();
    if (!l.length) return '';
    const s = l[0],
      sit = s.situacao.toLowerCase(),
      n = l.filter(x => x.situacao === s.situacao).length,
      resto = l.length - n;
    return `<div class="avsup ${tomSup(s)}"><b>${l.length === 1 ? `${sit === 'excluída' ? 'Excluída por erro de registro' : 'Supervisão ' + sit}: ${h.fd(s.data).slice(0, 5)}, ${esc(s.hora)}` : (n === 1 ? `1 supervisão ${sit}` : `${n} supervisões ${sit}s`) + (sit === 'excluída' && !resto ? ' por erro' : '') + (resto ? ` e mais ${resto} ${resto === 1 ? 'aviso' : 'avisos'}` : '')}</b><button class="link" data-supaviso="1">Ver<span class="vh"> os avisos</span></button></div>`;
  }
  function verAvisos() {
    const l = novas(),
      pede = l.some(s => s.situacao !== 'Confirmada');
    if (!l.length) return;
    abreDlg(
      `<div><h2 id="dt">${l.length === 1 ? 'Supervisão ' + l[0].situacao.toLowerCase() : 'Avisos de supervisão'}</h2><ul class="ver">${l.map(itemAviso).join('')}</ul><p class="none">Até o dia passar, você encontra ${l.length === 1 ? 'este aviso' : 'estes avisos'} em “Pedir supervisão”.</p><div class="act">${pede ? '<button data-sup="1" data-entendi="1">Pedir outro horário</button>' : ''}<button class="pri r" data-entendi="1">Entendi</button></div></div>`,
    );
  }

  // ---------- Estagiário: supervisão ----------
  const sups = () => sema?.supervisoes || [];
  const diaCurto = d => {
    const [a, m, x] = d.split('-').map(Number);
    return (
      new Date(a, m - 1, x)
        .toLocaleDateString('pt-BR', { weekday: 'short' })
        .replace('.', '')
        .replace(/^./, c => c.toUpperCase()) +
      ', ' +
      h.fd(d).slice(0, 5)
    );
  };
  const acaoAgenda = () => (/específico/i.test(sema?.tipo || '') && sema.supervisoes ? '<button class="pri" data-sup="1">Pedir supervisão</button>' : '');
  function formSup() {
    const minhas = sups().filter(valem);
    abreDlg(
      `<form class="largo"><h2 id="dt">Supervisão com o Volmir</h2>${minhas.length ? `<h3>Marcadas</h3><ul class="ver">${minhas.map(s => `<li>${diaCurto(s.data)}, às ${esc(s.hora)}, ${s.forma === 'On-line' ? 'on-line' : 'em ' + esc(s.clinica)} ${tag(s.situacao)} <button type="button" data-supcanc="${esc(s.id)}">Cancelar</button>${s.resposta ? `<p>${esc(s.resposta)}</p>` : ''}</li>`).join('')}</ul>` : ''}${desfeitas().length ? `<h3>Canceladas, recusadas e excluídas</h3><ul class="ver">${desfeitas().map(itemAviso).join('')}</ul>` : ''}<h3>Novo pedido</h3><p>Só aparecem os dias e horários livres. O pedido vale depois que o Volmir confirmar.</p><fieldset><div class="f w" role="group" aria-label="Forma">Forma<div class="chk"><label><input type="radio" name="forma" value="Presencial" checked><span>Presencial<span id="supcli"></span></span></label><label><input type="radio" name="forma" value="On-line">On-line</label></div></div><div class="f w" id="supdias" role="group" aria-label="Dia" aria-live="polite"></div><div class="f w" id="suphoras" role="group" aria-label="Horário" aria-live="polite" hidden></div><p class="guarda av w" id="supfim" role="status" hidden></p><label class="f w">O que você quer revisar <span class="op">(opcional)</span><textarea name="obs" maxlength="500"></textarea><em>${SIGLAS}</em></label></fieldset>${acoes('Pedir supervisão')}</form>`,
    );
    const f = $('dlg').querySelector('form'),
      primeiro = hoje();
    let de = primeiro,
      livres = null,
      pedido = 0,
      fim = '';
    const mais = n => {
      const [a, m, d] = de.split('-').map(Number);
      return h.iso(new Date(a, m - 1, d + n));
    };
    const pintaFim = () => {
      const t = avisoTermino(fim, f.data?.value || '');
      $('supfim').hidden = !t;
      $('supfim').textContent = t && t + ' Você pode pedir assim mesmo. Se o estágio foi prorrogado, atualize a data em “Meus dados”.';
    };
    const pintaHoras = () => {
      pintaFim();
      const d = livres?.dias.find(x => x.data === f.data?.value);
      $('suphoras').hidden = !d;
      $('suphoras').innerHTML = d
        ? `Horários livres em ${diaCurto(d.data)}<div class="chk">${d.horas.map(x => `<label><input type="radio" name="hora" value="${esc(x)}" required>${esc(x)}</label>`).join('')}</div><em>Duração de ${+livres.duracao} minutos.</em>`
        : '';
    };
    const busca = async () => {
      const n = ++pedido;
      livres = null;
      $('ok').disabled = true;
      $('supdias').innerHTML = 'Procurando horários livres…';
      $('suphoras').hidden = $('supfim').hidden = true;
      try {
        const r = await sis.supHorarios(de, f.forma.value === 'On-line');
        if (n !== pedido || !f.isConnected) return;
        livres = r;
      } catch (x) {
        if (n === pedido && f.isConnected) $('supdias').innerHTML = `<p class="err" role="alert">${esc(falha(x))}</p>`;
        return;
      }
      $('ok').disabled = false;
      $('supcli').textContent = ' em ' + livres.clinica;
      const cheios = livres.dias.filter(d => !d.horas.length).length;
      $('supdias').innerHTML =
        `Dia<div class="chk g3">${livres.dias.map(d => `<label class="${d.horas.length ? '' : 'nao'}"><input type="radio" name="data" value="${esc(d.data)}" required ${d.horas.length ? '' : 'disabled'}><span>${diaCurto(d.data)}<br><small>${d.horas.length ? d.horas.length + (d.horas.length === 1 ? ' horário livre' : ' horários livres') : 'Sem horário livre'}</small></span></label>`).join('')}</div>${cheios === livres.dias.length ? '<em>Nenhum horário livre nestas duas semanas.</em>' : ''}<div class="bar" style="margin:10px 0 0">${de > primeiro ? '<button type="button" data-supmais="-14">Duas semanas antes</button>' : ''}${mais(14) <= maxSup() ? '<button type="button" data-supmais="14">Próximas duas semanas</button>' : ''}</div>`;
    };
    const maxSup = () => {
      const d = new Date();
      d.setDate(d.getDate() + 60);
      return h.iso(d);
    };
    f.addEventListener('change', e => {
      if (e.target.name === 'forma') busca();
      else if (e.target.name === 'data') pintaHoras();
    });
    f.addEventListener('click', e => {
      const b = e.target.closest('[data-supmais]');
      if (b) {
        de = mais(+b.dataset.supmais);
        busca();
      }
    });
    aoEnviar(async d => {
      try {
        await sis.supPedir(Object.fromEntries(d));
      } catch (x) {
        await busca();
        throw x;
      }
      h.fecha();
      toast('Pedido enviado. Acompanhe a resposta aqui.');
      ag.vence();
      abrir('agenda');
    }, 'Enviando…');
    // Só para o aviso: se esta consulta falhar, o pedido segue sem ele.
    sis
      .meusDados()
      .then(d => {
        if (f.isConnected) {
          fim = d.fim;
          pintaFim();
        }
      })
      .catch(() => {});
    busca();
  }

  // ---------- Administrador: horários de supervisão ----------
  // Padrão de quem ainda não mudou nada. O mesmo de privado.supervisao_regra no banco.
  const REGRA = { dias: ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta'], inicio: '08:00', fim: '18:00', duracao: 50 };
  async function formRegra() {
    const r = { ...REGRA, ...(await sis.supRegra()) };
    abreDlg(
      `<form><h2 id="dt">Horários de supervisão</h2><p>Os estagiários só veem os horários livres deste período.</p><fieldset><div class="f w" role="group" aria-label="Dias">Dias<div class="chk">${[...REGRA.dias, 'Sábado'].map(d => `<label><input type="checkbox" name="dias" value="${d}" ${r.dias.includes(d) ? 'checked' : ''}>${d}</label>`).join('')}</div></div><label class="f">Das<input name="inicio" type="time" required value="${esc(r.inicio)}"></label><label class="f">Até<input name="fim" type="time" required value="${esc(r.fim)}"></label><label class="f">Duração em minutos<input name="duracao" type="number" required min="15" max="240" step="5" value="${+r.duracao}"></label></fieldset>${acoes('Salvar')}</form>`,
    );
    aoEnviar(async d => {
      const n = { dias: d.getAll('dias'), inicio: d.get('inicio'), fim: d.get('fim'), duracao: +d.get('duracao') },
        min = t => t.slice(0, 2) * 60 + +t.slice(3, 5);
      if (!n.dias.length) throw { m: 'Marque pelo menos um dia.' };
      if (min(n.fim) - min(n.inicio) < n.duracao) throw { m: 'O período precisa caber pelo menos uma supervisão.' };
      await sis.supRegraSalvar(n);
      h.fecha();
      toast('Horários salvos.');
    }, 'Salvando…');
  }

  // ---------- Estagiário: horas ----------
  const hoje = () => {
    const d = new Date();
    return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(x => String(x).padStart(2, '0')).join('-');
  };
  function horas() {
    const p = espera(hor);
    if (p) return p;
    const pagina = h.fatia('', hor.registros),
      conta = hor.estudo !== false,
      soma = l => l.reduce((s, r) => s + +r.horas, 0),
      fora = conta ? 0 : soma(hor.registros.filter(r => r.atividade === ESTUDO)),
      at = +hor.atendimentos || 0,
      t = at + soma(hor.registros) - fora,
      m = +hor.meta || 0;
    return `<section class="cfg"><div style="flex:1"><b>${h.fh(t)} cumpridas${m ? ' de ' + h.fh(m) : ''}</b>${m ? `<div class="tr" style="margin:10px 0 6px;background:var(--line)"><i style="width:${Math.min(100, (t / m) * 100)}%"></i></div>` : ''}<p>${at ? `Inclui ${h.fh(at)} de atendimentos da agenda, que contam sozinhos.` : 'Os atendimentos da agenda já contam sozinhos. Não registre de novo.'}</p>${fora ? `<p>Fora do total: ${h.fh(fora)} de estudo e relatórios, que a sua faculdade não aceita como horas de estágio.</p>` : ''}</div></section>
    <div class="bar" style="margin-top:22px"><h2>Registros</h2><button class="pri" data-hora="novo">Registrar horas</button></div>${hor.registros.some(r => r.conferido) ? '<p>Registros já conferidos por Volmir Baez não mudam mais. Se houver erro, fale com ele.</p>' : ''}${
      hor.registros.length
        ? `<table class="stack"><thead><tr><th>Data</th><th>Horas</th><th>Atividade</th><th>Conferência</th><th>Observações</th></tr></thead><tbody>${pagina.itens
            .map(
              r =>
                `<tr ${r.conferido ? '' : 'class="abre"'}>${[
                  ['Data', r.conferido ? h.fd(r.data) : `<button class="link" data-hora="${esc(r.id)}" title="Editar registro">${h.fd(r.data)}</button>`],
                  ['Horas', h.fh(+r.horas)],
                  ['Atividade', esc(r.atividade)],
                  ['Conferência', r.conferido ? '<span class="tag t-ok">Conferido</span>' : 'A conferir'],
                  ['Observações', esc(r.obs)],
                ]
                  .map(([a, b]) => (b === '' ? '<td class="nd"></td>' : `<td data-l="${a}"><div>${b}</div></td>`))
                  .join('')}</tr>`,
            )
            .join('')}</tbody></table>${pagina.rodape}`
        : '<p>Nenhuma hora registrada ainda.</p>'
    }`;
  }
  function formHoras(id) {
    const L = limiteDe(hor.ampliada),
      r = (id && hor.registros.find(x => x.id === id)) || {},
      tot = Math.round((+r.horas || 0) * 60),
      mins = Array.from({ length: 12 }, (_, i) => i * 5);
    abreDlg(
      `<form><h2 id="dt" style="margin-bottom:18px">${r.id ? 'Editar registro' : 'Registrar horas'}</h2><fieldset><label class="f">Data<input name="data" type="date" required min="2020-01-01" max="${hoje()}" value="${esc(r.data || hoje())}"></label><div class="hm"><label class="f">Horas<input name="horas" type="number" min="0" max="${L.dia}" step="1" inputmode="numeric" placeholder="0" value="${tot ? (tot / 60) | 0 : ''}"></label><label class="f">Minutos<select name="minutos">${mins.map(n => `<option ${n === tot % 60 ? 'selected' : ''}>${n}</option>`).join('')}</select></label></div><p class="w none">Limite: ${L.dia} h por dia e ${L.semana} h por semana, com os atendimentos da agenda.</p><label class="f w">Atividade<select name="atividade" required>${op(r.atividade && !ATIVIDADES.includes(r.atividade) ? [...ATIVIDADES, r.atividade] : ATIVIDADES, r.atividade, 'Escolher')}</select><em>${hor.estudo === false ? 'Estudo e relatórios podem ser registrados, mas a sua faculdade não os conta no total.' : 'Os atendimentos da agenda já contam sozinhos.'}</em></label><label class="f w">Observações <span class="op">(opcional)</span><textarea name="obs" maxlength="500">${esc(r.obs)}</textarea><em>${SIGLAS}</em></label></fieldset>${acoes('Salvar', r.id ? `<button type="button" class="bad" data-horaexc="${esc(r.id)}">Excluir</button>` : '')}</form>`,
    );
    aoEnviar(async f => {
      const min = f.get('horas') * 60 + +f.get('minutos');
      if (!(min > 0)) throw { m: 'Informe o tempo. Ele precisa ser maior que zero.' };
      if (min > L.dia * 60) throw { m: `O limite é de ${L.dia} h por dia.` };
      await sis.horasSalvar({ ...Object.fromEntries(f), id: r.id });
      h.fecha();
      toast('Horas salvas.');
      abrir('horas');
    }, 'Salvando…');
  }

  // ---------- Administrador: relatórios ----------
  const dono = r => h.D().estagiarios.find(e => e.id === r.estagiario);
  const ha = d => {
    const n = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 864e5);
    return n < 1 ? 'Enviado hoje' : n === 1 ? 'Enviado ontem' : n <= 30 ? `Enviado há ${n} dias` : 'Enviado em ' + curta(d);
  };
  const NOMES = { avaliar: 'Para avaliar', Devolvido: 'Devolvidos', Aprovado: 'Aprovados' };
  function recebidos() {
    const p = espera(rel);
    if (p) return p;
    if (!rel.length)
      return '<section class="vazio"><h2>Nenhum relatório recebido</h2><p>Os relatórios enviados pelos estagiários aparecem aqui para avaliação.</p></section>';
    const q = busca.trim().toLowerCase(),
      l = rel.filter(
        r =>
          (!tipo || r.tipo === tipo) &&
          (!ativos || (dono(r)?.status === 'Ativo') === (ativos === 'sim')) &&
          (!h.clin() || dono(r)?.clinica === h.clin()) &&
          (!q || (r.titulo + ' ' + (dono(r)?.nome || '') + ' ' + (r.colegas || '')).toLowerCase().includes(q)),
      );
    const linha = r => {
      const e = dono(r),
        n = r.relatorio_versoes.length,
        espera = GRUPOS[0][1].includes(r.situacao);
      return `<article class="rl adm"><span class="${esc(e?.clinica || '')}" title="${esc(e?.clinica || '')}"><i class="pt"></i><span class="vh">${esc(e?.clinica || '')}</span></span><div><button class="link" data-aval="${esc(r.id)}">${esc(e?.nome || 'Ficha excluída')}<span class="vh">: ${esc(nomeDe(r))}</span></button><p>${esc([nomeDe(r), r.colegas && 'em grupo com ' + r.colegas, espera && n > 1 && 'versão ' + n].filter(Boolean).join(', '))}</p></div><div class="dr">${r.situacao === 'Em avaliação' ? selo(r.situacao) : ''}${espera ? `<span>${esc(ha(r.enviado_em))}</span>` : passou(r)}</div>${ico(VAI)}</article>`;
    };
    const html = GRUPOS.filter(g => !sit || g[0] === sit)
      .map(([g]) => {
        const t = grupo(l, g);
        if (sit) return secao(NOMES[g], porPagina([sit, busca, tipo, ativos], t), linha);
        return g === 'avaliar' || t.length <= RECENTES
          ? secao(NOMES[g], t, linha)
          : secao(
              NOMES[g],
              { itens: t.slice(0, RECENTES), total: t.length, rodape: `<p><button data-rsit="${g}">Ver os ${t.length} ${NOMES[g].toLowerCase()}</button></p>` },
              linha,
            );
      })
      .join('');
    return `<div class="chips" role="group" aria-label="Situação">${[['', 'Todos'], ...Object.entries(NOMES)].map(([v, t]) => `<button data-rsit="${v}" aria-pressed="${v === sit}">${t}</button>`).join('')}</div>${html || `<p>${sit === 'avaliar' && !q && !tipo && !ativos ? 'Nenhum relatório espera avaliação.' : 'Nenhum relatório com estes filtros.'}</p>`}`;
  }
  const ferrRecebidos = () =>
    `<div class="filt"><input id="rbusca" type="search" placeholder="Buscar" aria-label="Buscar relatório ou estagiário" value="${esc(busca)}">${h.FILTRA}<select id="rativos" aria-label="Estágios">${op(
      [
        ['sim', 'Só estágios ativos'],
        ['nao', 'Só estágios não ativos'],
      ],
      ativos,
      'Estágios: todos',
    )}</select><select id="rtipo" aria-label="Tipo">${op(TIPOS, tipo, 'Tipo: todos')}</select></div>`;
  // O último arquivo aberto fica na memória, para não ser baixado duas vezes.
  let ultimo = null,
    marca = Promise.resolve();
  const baixa = async v => {
    if (ultimo?.v !== v) ultimo = { v, blob: await sis.abrir(v) };
    return ultimo.blob;
  };
  // Ver o arquivo muda "Enviado" para "Em avaliação". Quem aprova ou devolve espera esta gravação terminar.
  const vista = r => {
    if (h.adm() && r.situacao === 'Enviado')
      marca = sis.avaliar(r.id, 'Em avaliação', null, null).then(() => {
        if (r.situacao !== 'Enviado') return;
        r.situacao = 'Em avaliação';
        h.pinta();
        const s = $('dlg').querySelector('.tag');
        if (s) s.outerHTML = selo(r.situacao);
      });
    return marca;
  };
  // PDF ao lado do comentário só no computador. No celular a tela é pequena: o arquivo abre em outra aba.
  const cabePdf = () => matchMedia('(min-width:901px) and (pointer:fine)').matches && navigator.pdfViewerEnabled !== false;
  async function mostraPdf(r, v) {
    const f = $('dlg').querySelector('form'),
      q = f.querySelector('.pdf');
    try {
      const b = await baixa(v.id);
      if (!f.isConnected) return;
      const u = URL.createObjectURL(b),
        i = document.createElement('iframe');
      i.title = 'Arquivo do relatório';
      i.src = u + '#view=FitH&navpanes=0';
      q.replaceChildren(i);
      $('dlg').addEventListener('close', () => URL.revokeObjectURL(u), { once: true });
      vista(r).catch(() => {});
    } catch (x) {
      if (f.isConnected) q.innerHTML = `<p class="err" role="alert">${esc(falha(x))}</p>`;
    }
  }
  function formAvalia(id) {
    const r = rel.find(x => x.id === id);
    if (!r) return;
    const e = dono(r),
      v = r.relatorio_versoes[0],
      lado = v && ehPdf(v) && cabePdf(),
      rasc = GRUPOS[0][1].includes(r.situacao) ? '' : r.comentario,
      antes = anteriores(r, 'Seu comentário');
    const campos = `<label class="f">Comentário<textarea name="comentario" maxlength="5000">${esc(rasc)}</textarea><em>Obrigatório para devolver. O estagiário lê este texto.</em></label><label class="f nt">Nota de 0 a 10 <span class="op">(opcional)</span><input name="nota" type="number" min="0" max="10" step="0.1" value="${r.nota ?? ''}"></label>`;
    abreDlg(
      `<form class="largo relat"${lado ? ' id="compdf"' : ''}><h2 id="dt">${esc(nomeDe(r))}</h2><p>${e ? `<span class="cl ${esc(e.clinica)}"><i class="pt"></i><b>${esc(e.nome)}</b></span>` : 'Ficha excluída'} <span>${esc(r.periodo)}</span> ${selo(r.situacao)}${r.colegas ? `<br>Em grupo com ${esc(r.colegas)}` : ''}</p><div class="av2">${lado ? `<div class="pdf"><p role="status">Abrindo o arquivo…</p></div><div><p class="vs"><span>Versão ${+v.numero}, ${esc(curta(v.criada_em))}</span>${abreVersao(v, 'Abrir em outra aba')}</p>${campos}${antes}</div>` : `<div>${v ? arquivo(v) : ''}${antes}</div><div>${campos}</div>`}</div><p class="err" id="ferro" role="alert" hidden></p><div class="act"><button type="button" class="bad" data-relexc="${esc(r.id)}">Excluir</button><button class="r" value="Devolvido">Devolver</button><button class="pri" id="ok" value="Aprovado">Aprovar</button></div></form>`,
    );
    aoEnviar(async (f, s) => {
      if (s === 'Devolvido' && !f.get('comentario').trim()) throw { m: 'Escreva o que precisa ser corrigido.' };
      await marca.catch(() => {});
      await sis.avaliar(r.id, s, f.get('nota') === '' ? null : +f.get('nota'), f.get('comentario'));
      r.situacao = s;
      h.fecha();
      toast(s === 'Aprovado' ? 'Relatório aprovado.' : 'Relatório devolvido.');
      abrir('relatorios');
    }, 'Salvando…');
    if (lado) mostraPdf(r, v);
  }
  async function abreArquivo(b) {
    const v = b.dataset.abre,
      r = rel.find(x => x.relatorio_versoes.some(y => y.id === v)),
      ver = r.relatorio_versoes.find(y => y.id === v),
      pdf = ehPdf(ver);
    const aba = pdf ? window.open('about:blank', '_blank') : null,
      t = b.innerHTML;
    if (aba) aba.opener = null;
    b.disabled = true;
    b.textContent = 'Abrindo…';
    try {
      const u = URL.createObjectURL(await baixa(v));
      if (aba) aba.location.replace(u);
      else {
        const a = document.createElement('a');
        a.href = u;
        a.download = ver.nome;
        a.click();
      }
      setTimeout(() => URL.revokeObjectURL(u), 60000);
      await vista(r);
    } catch (x) {
      aba?.close();
      toast(falha(x));
    }
    b.disabled = false;
    b.innerHTML = t;
  }

  // ---------- Administrador: convites ----------
  const sitConv = c => (c.concluido_em ? 'Concluído' : c.cancelado_em ? 'Cancelado' : new Date(c.expira_em) < new Date() ? 'Vencido' : 'Pendente');
  function convites() {
    const p = espera(conv);
    if (p) return p;
    const pagina = h.fatia('', conv),
      esperando = h.D().estagiarios.filter(e => e.status === 'Aguardando autorização');
    return `<section class="cfg"><div><b>Entrada dos estagiários: ${ligada ? 'ligada' : 'desligada'}</b><p>${ligada ? 'Convidados e estagiários ativos conseguem entrar.' : pol ? 'Nenhum estagiário entra e os convites não funcionam.' : 'Publique a política de uso para poder ligar.'}</p></div><button data-entrada="${ligada ? '' : '1'}" ${pol || ligada ? '' : 'disabled'}>${ligada ? 'Desligar entrada' : 'Ligar entrada'}</button></section>
    <section class="cfg"><div><b>Política de uso: ${pol ? 'versão ' + +pol.versao : 'não publicada'}</b><p>${pol ? 'Publicada em ' + esc(quando(pol.publicada_em)) + '.' : 'Há um rascunho pronto para revisar.'}</p></div><button data-politica="1">${pol ? 'Ver e atualizar' : 'Revisar rascunho'}</button></section>
    ${esperando.length ? `<h2>Aguardando sua autorização</h2><div class="lis">${esperando.map(e => `<article><div><h3>${esc(e.nome)}</h3>${tag(e.clinica)}</div><p>${esc([e.email, e.tipo, h.D().faculdades.find(x => x.id === e.faculdade)?.nome, e.semestre && e.semestre + ' semestre'].filter(Boolean).join(' · '))}</p><div class="bar"><button class="pri" data-autoriza="${esc(e.id)}">Autorizar</button><button data-ver="estagiarios" data-id="${esc(e.id)}">Ver ficha</button><button class="bad" data-recusa="${esc(e.id)}">Recusar</button></div></article>`).join('')}</div>` : ''}
    <div class="bar" style="margin-top:26px"><h2>Convites</h2><button class="pri" data-convite="1" ${pol && h.D().faculdades.length ? '' : 'disabled'}>Convidar estagiário</button></div>${h.D().faculdades.length ? '' : '<p><b>Cadastre as faculdades primeiro.</b> O estagiário escolhe a dele em uma lista. <a href="#faculdades">Abrir Faculdades</a></p>'}${
      conv.length
        ? `<table class="stack"><thead><tr><th>Para</th><th>Vale até</th><th>Situação</th><th></th></tr></thead><tbody>${pagina.itens
            .map(c => {
              const s = sitConv(c);
              return `<tr>${[
                ['Para', esc(c.email || 'Quem receber o link')],
                ['Vale até', esc(quando(c.expira_em))],
                ['Situação', esc(s)],
                [
                  'Ações',
                  s === 'Pendente' || s === 'Vencido'
                    ? `<button data-refaz="${esc(c.id)}">Gerar novo link</button> ${s === 'Pendente' ? `<button class="bad" data-cancela="${esc(c.id)}">Cancelar</button>` : ''}`
                    : '',
                ],
              ]
                .map(([a, b]) => (b === '' ? '<td class="nd"></td>' : `<td data-l="${a}"><div>${b}</div></td>`))
                .join('')}</tr>`;
            })
            .join('')}</tbody></table>${pagina.rodape}`
        : '<p>Nenhum convite enviado ainda.</p>'
    }`;
  }
  function formConvite() {
    abreDlg(
      `<form><h2 id="dt" style="margin-bottom:18px">Convidar estagiário</h2><fieldset><legend>Como enviar</legend><div class="ace w"><label><input type="radio" name="forma" value="email" checked><span><b>Enviar por e-mail</b><br>Só esta conta Google conclui o cadastro, com acesso imediato.</span></label><label><input type="radio" name="forma" value="link"><span><b>Copiar um link</b><br>Você envia por WhatsApp ou outro meio. O acesso espera sua autorização.</span></label></div><label class="f w" id="cemail">E-mail Google do estagiário<input name="email" type="email" required maxlength="200"></label></fieldset>${ligada ? '' : '<p><b>A entrada está desligada.</b> O link só vai funcionar depois que você ligar.</p>'}${acoes('Criar convite')}</form>`,
    );
    const f = $('dlg').querySelector('form');
    f.addEventListener('change', e => {
      if (e.target.name === 'forma') {
        const m = f.forma.value === 'email';
        $('cemail').hidden = !m;
        f.email.required = m;
      }
    });
    aoEnviar(async d => {
      const o = Object.fromEntries(d);
      mostraLink(o.forma === 'email' ? await sis.convidar(o) : await sis.convite(), o.forma === 'email');
      abrir('convites');
    }, 'Criando…');
  }
  function mostraLink(r, email) {
    abreDlg(
      `<div><h2 id="dt">${email && r.enviado ? 'Convite enviado' : 'Convite criado'}</h2><p>${email ? (r.enviado ? 'O e-mail com o link foi enviado.' : 'O e-mail não saiu. Copie o link e envie por outro meio.') : 'Copie o link e envie ao estagiário.'} Vale 7 dias e só pode ser usado uma vez. Por segurança, ele não será mostrado de novo, mas você pode gerar um novo link se necessário.</p><label class="f">Link<input id="clink" readonly value="${esc(r.link)}"></label><div class="act" style="margin-top:20px"><button class="r" data-fecha="1">Fechar</button><button class="pri" data-copia="1">Copiar link</button></div></div>`,
    );
  }
  function formPolitica() {
    abreDlg(
      `<form class="largo"><h2 id="dt">Política de uso</h2><p>${pol ? 'Ao publicar uma nova versão, todos os estagiários precisam aceitar de novo.' : 'Revise com apoio jurídico e preencha os trechos entre colchetes antes de publicar.'} Use “# ” para título e “- ” para item de lista.</p><label class="f">Texto<textarea name="texto" required maxlength="40000" style="min-height:46vh">${esc(pol && !pol.texto.startsWith('# TESTE') ? pol.texto : RASCUNHO_POLITICA)}</textarea></label>${acoes(pol ? 'Publicar nova versão' : 'Publicar')}</form>`,
    );
    aoEnviar(async d => {
      const t = d.get('texto').trim(),
        falta = t.match(/\[[^\]\n]*\]/g);
      if (falta) throw { m: 'Preencha antes de publicar: ' + falta.join(', ') };
      if (t === pol?.texto) throw { m: 'O texto não mudou.' };
      await sis.publicar(t);
      h.fecha();
      toast('Política publicada.');
      abrir('convites');
    }, 'Publicando…');
  }

  async function clique(b) {
    const d = b.dataset,
      tenta = async (fn, msg, view) => {
        b.disabled = true;
        try {
          await fn();
          if (msg) toast(msg);
          if (view) abrir(view);
        } catch (x) {
          b.disabled = false;
          toast(falha(x));
        }
      };
    const confirma = txt => {
      if (d.certeza) return true;
      d.certeza = 1;
      b.textContent = txt;
      return false;
    };
    if (d.rel) formEnvio(d.rel === 'novo' ? null : d.rel);
    else if (d.colegas) formColegas(d.colegas);
    else if (d.ag) ag.clique(b);
    else if (d.supaviso) verAvisos();
    else if (d.entendi) {
      entendi();
      if (d.sup) formSup();
      else {
        h.fecha();
        $('v').querySelector('.agb h2')?.focus({ preventScroll: true });
      }
    } else if (d.sup) formSup();
    else if (d.suph)
      tenta(async () => {
        sis ||= await conexao.use('sistema');
        await formRegra();
        b.disabled = false;
      });
    else if (d.supcanc) {
      if (confirma('Confirmar cancelamento'))
        tenta(
          async () => {
            await sis.supCancelar(d.supcanc);
            ag.vence();
            h.fecha();
          },
          'Supervisão cancelada.',
          'agenda',
        );
    } else if (d.hora) formHoras(d.hora === 'novo' ? null : d.hora);
    else if (d.horaexc) {
      if (confirma('Confirmar exclusão'))
        tenta(
          async () => {
            await sis.horasExcluir(d.horaexc);
            h.fecha();
          },
          'Registro excluído.',
          'horas',
        );
    } else if (d.abre) abreArquivo(b);
    else if (d.aval) formAvalia(d.aval);
    else if (d.rver) verMeu(d.rver);
    else if ('rsit' in d) {
      sit = d.rsit;
      h.pinta();
      $('v').querySelector('.chips [aria-pressed=true]')?.focus({ preventScroll: true });
    } else if (d.relexc) {
      if (confirma('Confirmar exclusão'))
        tenta(
          async () => {
            const r = await sis.excluir(d.relexc);
            h.fecha();
            toast(r.arquivos ? 'Relatório excluído. Os arquivos foram para a lixeira do Drive.' : 'Relatório excluído, mas os arquivos continuam no Drive.');
          },
          '',
          'relatorios',
        );
    } else if (d.convite) formConvite();
    else if (d.politica) formPolitica();
    else if ('entrada' in d) {
      if (confirma(d.entrada ? 'Confirmar: ligar' : 'Confirmar: desligar'))
        tenta(() => sis.entrada(!!d.entrada), d.entrada ? 'Entrada ligada.' : 'Entrada desligada.', 'convites');
    } else if (d.refaz) {
      const c = conv.find(x => x.id === d.refaz);
      if (!confirma('Confirmar novo link')) toast('O link anterior e o rascunho do aluno deixam de valer.');
      else tenta(async () => mostraLink(await (c.email ? sis.convidar({ id: c.id }) : sis.refazer(c.id)), !!c.email), '', 'convites');
    } else if (d.cancela) {
      if (confirma('Confirmar cancelamento')) tenta(() => sis.cancelar(d.cancela), 'Convite cancelado.', 'convites');
    } else if (d.autoriza) {
      const e = h.D().estagiarios.find(x => x.id === d.autoriza);
      tenta(() => h.autoriza(e), 'Estagiário autorizado.');
    } else if (d.recusa) {
      if (confirma('Confirmar recusa e excluir a ficha')) tenta(() => h.recusa(d.recusa), 'Cadastro recusado.');
    } else if (d.copia) {
      $('clink').select();
      try {
        await navigator.clipboard.writeText($('clink').value);
        toast('Link copiado.');
      } catch (_) {
        toast('Selecione o link e copie com Ctrl+C.');
      }
    } else return false;
    return true;
  }
  document.addEventListener('input', e => {
    const v = e.target.value;
    if (e.target.id === 'rbusca') busca = v;
    else if (e.target.id === 'rativos') ativos = v;
    else if (e.target.id === 'rtipo') tipo = v;
    else return;
    h.pinta();
  });
  return {
    abrir,
    clique,
    rotaAgenda: ag.rota,
    telas: { agenda, meus, horas, dados: telaDados, relatorios: recebidos, convites },
    ferr: { relatorios: ferrRecebidos },
    acao: { agenda: acaoAgenda, meus: () => '<button class="pri" data-rel="novo">Enviar relatório</button>' },
  };
};
