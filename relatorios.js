'use strict';
// Relatórios (envio e avaliação), convites e política de uso. O app.js chama estas telas e passa as ferramentas em "h".
window.telasDeEstagio = h => {
  const { $, esc, toast, tag } = h;
  // Mudou aqui, mude também relatorio_reservar em supabase/18_semanal_supervisao.sql.
  const TIPOS_BASICO = ['Semanal', 'Seminário'], TIPOS_ESPECIFICO = ['Relatório'], TIPOS = [...TIPOS_BASICO, ...TIPOS_ESPECIFICO], SITS = ['Enviado', 'Em avaliação', 'Devolvido', 'Aprovado'];
  // Orientação única para os textos em que um paciente pode ser citado.
  const SIGLAS = 'Se citar um paciente, use só as siglas do nome e do último sobrenome. Ex.: Maria da Silva vira M. S.';
  const quando = d => d ? new Date(d).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '';
  const tam = n => n < 1048576 ? Math.max(1, Math.round(n / 1024)) + ' KB' : (n / 1048576).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' MB';
  const nota = n => n === null || n === undefined ? '' : (+n).toLocaleString('pt-BR');
  const op = (l, v, vazio) => (vazio ? `<option value="">${vazio}</option>` : '') + l.map(o => { const [a, b] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(a)}" ${a === v ? 'selected' : ''}>${esc(b)}</option>`; }).join('');
  const falha = x => x?.m || 'Não foi possível concluir. Verifique a internet e tente de novo.';
  let estagio = '', sis = null, rel = null, hor = null, sema = null, conv = null, pol, ligada = false, erro = '', sit = '', tipo = '', busca = '', vez = 0;

  const abreDlg = html => { h.limpaDlg(); $('dlg').innerHTML = html.replace(/<\/(form|div)>$/, h.X + '$&'); if (!$('dlg').open) $('dlg').showModal(); $('dlg').scrollTop = 0; };
  const acoes = (ok, extra = '') => `<p class="err" id="ferro" role="alert" hidden></p><div class="act">${extra}<button type="button" class="r" data-fecha="1">Cancelar</button><button class="pri" id="ok">${ok}</button></div>`;
  // Liga um formulário do diálogo: trava o botão, mostra o erro e devolve os valores.
  function aoEnviar(fn, durante) {
    const f = $('dlg').querySelector('form');
    f.addEventListener('submit', async e => {
      e.preventDefault(); e.stopPropagation();
      const b = e.submitter || $('ok'), t = b.textContent, bs = [...f.querySelectorAll('.act button')];
      bs.forEach(x => { x.disabled = true; }); b.textContent = durante; $('ferro').hidden = true;
      try { await fn(new FormData(f), b.value); }
      catch (x) { if (f.isConnected) { $('ferro').textContent = falha(x); $('ferro').hidden = false; bs.forEach(y => { y.disabled = false; }); b.textContent = t; } }
    });
  }

  async function abrir(view) {
    sis ||= await conexao.use('sistema').catch(() => null);
    if (!sis) return;
    const n = ++vez; erro = '';
    try {
      if (view === 'convites') { const r = await Promise.all([sis.convites(), sis.politica(), sis.entradaLigada()]); if (n !== vez) return; [conv, pol, ligada] = r; }
      else if (view === 'horas') { const r = await sis.horas(); if (n !== vez) return; hor = r; for (const x of hor.registros) x.atividade = atividade(x.atividade); }
      else if (view === 'agenda') { const i = h.iso(h.inicioDaSemana()), r = await sis.semana(i); if (n !== vez) return; sema = { ...r, i }; estagio = r.tipo; }
      else if (view === 'meus') { const r = await Promise.all([sis.relatorios(), estagio || sis.semana(h.iso(h.inicioDaSemana())).then(s => s.tipo)]); if (n !== vez) return; [rel, estagio] = r; }
      else { const r = await sis.relatorios(); if (n !== vez) return; rel = r; }
    } catch (x) { if (n !== vez) return; erro = falha(x); }
    h.pinta();
  }
  const espera = pronto => erro ? `<p class="err" role="alert">${esc(erro)}</p>` : pronto ? '' : '<p>Carregando…</p>';
  const versoes = r => `<ul class="ver">${r.relatorio_versoes.map(v => `<li><button type="button" class="link" data-abre="${esc(v.id)}">Versão ${+v.numero}</button> <small>${esc(quando(v.criada_em))}, ${esc(tam(v.tamanho))}</small>${v.comentario ? `<p>${esc(v.comentario)}</p>` : ''}</li>`).join('')}</ul>`;
  const selo = s => `<span class="tag s${SITS.indexOf(s)}">${esc(s)}</span>`;

  // ---------- Estagiário ----------
  function meus() {
    return `<div class="bar"><h2>Enviados</h2><button class="pri" data-rel="novo">Enviar relatório</button></div>` + (espera(rel) || (rel.length ? `<div class="lis">${rel.map(r =>
      `<article><div><h3>${esc(r.titulo)}</h3>${selo(r.situacao)}</div><p>${esc([r.tipo, r.periodo, 'enviado em ' + quando(r.enviado_em)].join(' · '))}</p>${r.nota !== null ? `<p><b>Nota ${esc(nota(r.nota))}</b></p>` : ''}${r.colegas ? `<p>Com ${esc(r.colegas)}</p>` : ''}${versoes(r)}${r.tipo === 'Semanal' ? `<button data-colegas="${esc(r.id)}">${r.colegas ? 'Mudar colegas' : 'Informar colegas'}</button> ` : ''}${['Enviado', 'Devolvido'].includes(r.situacao) ? `<button data-rel="${esc(r.id)}">${r.situacao === 'Devolvido' ? 'Enviar versão corrigida' : 'Trocar o arquivo'}</button>` : ''}</article>`).join('')}</div>`
      : '<section class="vazio"><h2>Nenhum relatório enviado</h2><p>Envie em PDF ou Word, com até 10 MB. Depois acompanhe aqui a situação, a nota e os comentários.</p></section>'));
  }
  // Semanas para o relatório semanal: a atual e as sete anteriores.
  const semanas = () => Array.from({ length: 8 }, (_, i) => {
    const a = new Date(); a.setHours(12, 0, 0, 0); a.setDate(a.getDate() - (a.getDay() + 6) % 7 - i * 7);
    const b = new Date(a); b.setDate(b.getDate() + 5);
    return [h.fd(h.iso(a)), `${h.fd(h.iso(a)).slice(0, 5)} a ${h.fd(h.iso(b))}`];
  });
  const campoColegas = v => `<label class="f w" id="lcol">Colegas do grupo <span class="op">(opcional)</span><input name="colegas" maxlength="300" value="${esc(v)}" placeholder="Ex.: Ana Souza e Bruno Lima"><em>Se o relatório foi feito em grupo, um envio basta. Só o Volmir vê estes nomes.</em></label>`;
  function formColegas(id) {
    const r = rel.find(x => x.id === id);
    abreDlg(`<form><h2 id="dt" style="margin-bottom:18px">Colegas do grupo</h2><p>${esc(r.titulo)}</p><fieldset>${campoColegas(r.colegas)}</fieldset>${acoes('Salvar')}</form>`);
    aoEnviar(async f => { await sis.colegas(r.id, f.get('colegas')); h.fecha(); toast('Colegas salvos.'); abrir('meus'); }, 'Salvando…');
  }
  function formEnvio(id) {
    const r = id && rel.find(x => x.id === id), basico = /básico/i.test(estagio || ''), sems = semanas();
    abreDlg(`<form><h2 id="dt" style="margin-bottom:18px">${r ? 'Nova versão de ' + esc(r.titulo) : 'Enviar relatório'}</h2><fieldset>${r ? '' : `<label class="f">Tipo<select name="tipo" required>${basico ? op(TIPOS_BASICO, 'Semanal') : op(TIPOS_ESPECIFICO, 'Relatório')}</select></label>${basico ? `<label class="f" id="lsem">Semana observada<select name="semana">${op(sems)}</select></label>${campoColegas('')}` : ''}<label class="f" id="lper">${basico ? 'Data do seminário' : 'Período'}<input name="periodo" required maxlength="60" placeholder="${basico ? 'Ex.: 12/12/2026' : 'Ex.: dezembro de 2026'}"></label><label class="f w" id="ltit">Título<input name="titulo" required minlength="3" maxlength="120"><em>${SIGLAS}</em></label>`}<label class="f w">Arquivo<input name="arquivo" type="file" required accept=".pdf,.doc,.docx"><em>PDF ou Word, com até 10 MB.</em></label></fieldset><div class="ace"><label><input type="checkbox" name="sem_pacientes" value="sim" required><span>Confirmo que pacientes só são citados quando necessário e, sempre que possível, pelas siglas do nome e do último sobrenome. Ex.: Maria da Silva vira M. S.</span></label></div>${acoes('Enviar')}</form>`);
    const fm = $('dlg').querySelector('form');
    // O semanal dispensa título e período: os dois saem da semana escolhida.
    const veTipo = () => {
      const s = fm.tipo.value === 'Semanal';
      $('lsem').hidden = $('lcol').hidden = !s; $('lper').hidden = $('ltit').hidden = fm.periodo.disabled = fm.titulo.disabled = s;
    };
    if (basico && !r) { fm.tipo.addEventListener('change', veTipo); veTipo(); }
    aoEnviar(async f => {
      const a = f.get('arquivo'), semanal = f.get('tipo') === 'Semanal', colegas = semanal ? f.get('colegas').trim() : '';
      if (semanal) { f.set('titulo', 'Observação da semana de ' + f.get('semana')); f.set('periodo', sems.find(s => s[0] === f.get('semana'))[1]); }
      if (!/\.(pdf|docx?)$/i.test(a.name)) throw { m: 'Envie o arquivo em PDF ou Word.' };
      if (a.size > 10485760) throw { m: 'O arquivo passa de 10 MB.' };
      if (r) f.set('relatorio', r.id);
      await sis.enviar(f); h.fecha();
      let aviso = 'Relatório enviado.';
      // O último enviado é o que acabou de chegar.
      if (colegas) await sis.relatorios().then(l => sis.colegas(l[0].id, colegas)).catch(() => { aviso = 'Relatório enviado, mas os colegas não foram salvos. Use “Informar colegas”.'; });
      toast(aviso); abrir('meus');
    }, 'Enviando…');
  }

  // ---------- Estagiário: agenda, só para consulta ----------
  function agenda() {
    const ini = h.inicioDaSemana(), p = espera(sema?.i === h.iso(ini)); if (p) return h.barraSemana(ini) + p;
    const faz = h.papel(sema), fim = a => { const [x, y] = a.hora.split(':').map(Number), t = (x * 60 + y + (+a.duracao || 0)) % 1440; return [t / 60 | 0, t % 60].map(n => String(n).padStart(2, '0')).join(':'); };
    const evs = [...sema.atendimentos.map(a => ({ ...a, quando: `${a.hora} às ${fim(a)}`, titulo: a.paciente || 'Paciente',
      quem: [`Você ${faz}${a.participa ? ', com ' + a.psicologo : ''}`, a.clinica].filter(Boolean).join(' · ') })),
    ...sema.reunioes.map(r => ({ ...r, titulo: 'Reunião ' + r.tipo.toLowerCase(), quem: r.clinica })),
    ...sups().filter(s => ['Pedida', 'Confirmada'].includes(s.situacao)).map(s => ({ ...s, situacao: '', sup: s.situacao, quando: `${s.hora} às ${fim(s)}`, titulo: 'Supervisão', quem: s.forma === 'On-line' ? 'On-line' : s.clinica }))];
    const n = sema.atendimentos.length, m = sema.reunioes.length, nao = sups().filter(s => s.situacao === 'Recusada' && s.data >= hoje());
    return `${h.barraSemana(ini, `${n} ${n === 1 ? 'atendimento' : 'atendimentos'} e ${m} ${m === 1 ? 'reunião' : 'reuniões'}`)}${nao.map(s => `<div class="cfg"><div><b>Supervisão de ${h.fd(s.data)}, às ${esc(s.hora)}: recusada</b>${s.resposta ? `<p>${esc(s.resposta)}</p>` : ''}</div></div>`).join('')}${h.grade(ini, evs)}<p>Em caso de dúvida sobre os horários, entre em contato com o psicólogo responsável.</p>`;
  }

  // ---------- Estagiário: supervisão ----------
  const sups = () => sema?.supervisoes || [];
  const diaCurto = d => { const [a, m, x] = d.split('-').map(Number); return new Date(a, m - 1, x).toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '').replace(/^./, c => c.toUpperCase()) + ', ' + h.fd(d).slice(0, 5); };
  const acaoAgenda = () => /específico/i.test(sema?.tipo || '') && sema.supervisoes ? '<button class="pri" data-sup="1">Pedir supervisão</button>' : '';
  function formSup() {
    const minhas = sups().filter(s => s.data >= hoje() && ['Pedida', 'Confirmada'].includes(s.situacao));
    abreDlg(`<form class="largo"><h2 id="dt">Supervisão com o Volmir</h2>${minhas.length ? `<h3>Marcadas</h3><ul class="ver">${minhas.map(s => `<li>${diaCurto(s.data)}, às ${esc(s.hora)}, ${s.forma === 'On-line' ? 'on-line' : 'em ' + esc(s.clinica)} ${tag(s.situacao)} <button type="button" data-supcanc="${esc(s.id)}">Cancelar</button>${s.resposta ? `<p>${esc(s.resposta)}</p>` : ''}</li>`).join('')}</ul>` : ''}<h3>Novo pedido</h3><p>Só aparecem os dias e horários livres. O pedido vale depois que o Volmir confirmar.</p><fieldset><div class="f w" role="group" aria-label="Forma">Forma<div class="chk"><label><input type="radio" name="forma" value="Presencial" checked><span>Presencial<span id="supcli"></span></span></label><label><input type="radio" name="forma" value="On-line">On-line</label></div></div><div class="f w" id="supdias" role="group" aria-label="Dia" aria-live="polite"></div><div class="f w" id="suphoras" role="group" aria-label="Horário" aria-live="polite" hidden></div><label class="f w">O que você quer revisar <span class="op">(opcional)</span><textarea name="obs" maxlength="500"></textarea><em>${SIGLAS}</em></label></fieldset>${acoes('Pedir supervisão')}</form>`);
    const f = $('dlg').querySelector('form'), primeiro = hoje(); let de = primeiro, livres = null, pedido = 0;
    const mais = n => { const [a, m, d] = de.split('-').map(Number); return h.iso(new Date(a, m - 1, d + n)); };
    const pintaHoras = () => {
      const d = livres?.dias.find(x => x.data === f.data?.value); $('suphoras').hidden = !d;
      $('suphoras').innerHTML = d ? `Horários livres em ${diaCurto(d.data)}<div class="chk">${d.horas.map(x => `<label><input type="radio" name="hora" value="${esc(x)}" required>${esc(x)}</label>`).join('')}</div><em>Duração de ${+livres.duracao} minutos.</em>` : '';
    };
    const busca = async () => {
      const n = ++pedido; livres = null; $('ok').disabled = true; $('supdias').innerHTML = 'Procurando horários livres…'; $('suphoras').hidden = true;
      try { const r = await sis.supHorarios(de, f.forma.value === 'On-line'); if (n !== pedido || !f.isConnected) return; livres = r; }
      catch (x) { if (n === pedido && f.isConnected) $('supdias').innerHTML = `<p class="err" role="alert">${esc(falha(x))}</p>`; return; }
      $('ok').disabled = false; $('supcli').textContent = ' em ' + livres.clinica;
      const cheios = livres.dias.filter(d => !d.horas.length).length;
      $('supdias').innerHTML = `Dia<div class="chk g3">${livres.dias.map(d => `<label class="${d.horas.length ? '' : 'nao'}"><input type="radio" name="data" value="${esc(d.data)}" required ${d.horas.length ? '' : 'disabled'}><span>${diaCurto(d.data)}<br><small>${d.horas.length ? d.horas.length + (d.horas.length === 1 ? ' horário livre' : ' horários livres') : 'Sem horário livre'}</small></span></label>`).join('')}</div>${cheios === livres.dias.length ? '<em>Nenhum horário livre nestas duas semanas.</em>' : ''}<div class="bar" style="margin:10px 0 0">${de > primeiro ? '<button type="button" data-supmais="-14">Duas semanas antes</button>' : ''}${mais(14) <= maxSup() ? '<button type="button" data-supmais="14">Próximas duas semanas</button>' : ''}</div>`;
    };
    const maxSup = () => { const d = new Date(); d.setDate(d.getDate() + 60); return h.iso(d); };
    f.addEventListener('change', e => { if (e.target.name === 'forma') busca(); else if (e.target.name === 'data') pintaHoras(); });
    f.addEventListener('click', e => { const b = e.target.closest('[data-supmais]'); if (b) { de = mais(+b.dataset.supmais); busca(); } });
    aoEnviar(async d => {
      try { await sis.supPedir(Object.fromEntries(d)); } catch (x) { busca(); throw x; }
      h.fecha(); toast('Pedido enviado. Acompanhe a resposta aqui.'); abrir('agenda');
    }, 'Enviando…');
    busca();
  }

  // ---------- Administrador: horários de supervisão ----------
  // Padrão de quem ainda não mudou nada. O mesmo de privado.supervisao_regra em supabase/18_semanal_supervisao.sql.
  const REGRA = { dias: ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta'], inicio: '08:00', fim: '18:00', duracao: 50 };
  async function formRegra() {
    const r = { ...REGRA, ...await sis.supRegra() };
    abreDlg(`<form><h2 id="dt">Horários de supervisão</h2><p>Os estagiários só veem os horários livres dentro deste período. Atendimentos, reuniões e outras supervisões já saem da lista.</p><fieldset><div class="f w" role="group" aria-label="Dias">Dias<div class="chk">${[...REGRA.dias, 'Sábado'].map(d => `<label><input type="checkbox" name="dias" value="${d}" ${r.dias.includes(d) ? 'checked' : ''}>${d}</label>`).join('')}</div></div><label class="f">Das<input name="inicio" type="time" required value="${esc(r.inicio)}"></label><label class="f">Até<input name="fim" type="time" required value="${esc(r.fim)}"></label><label class="f">Duração em minutos<input name="duracao" type="number" required min="15" max="240" step="5" value="${+r.duracao}"></label></fieldset>${acoes('Salvar')}</form>`);
    aoEnviar(async d => {
      const n = { dias: d.getAll('dias'), inicio: d.get('inicio'), fim: d.get('fim'), duracao: +d.get('duracao') }, min = t => t.slice(0, 2) * 60 + +t.slice(3, 5);
      if (!n.dias.length) throw { m: 'Marque pelo menos um dia.' };
      if (min(n.fim) - min(n.inicio) < n.duracao) throw { m: 'O período precisa caber pelo menos uma supervisão.' };
      await sis.supRegraSalvar(n); h.fecha(); toast('Horários salvos.');
    }, 'Salvando…');
  }

  // ---------- Estagiário: horas ----------
  const hoje = () => { const d = new Date(); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(x => String(x).padStart(2, '0')).join('-'); };
  function horas() {
    const p = espera(hor); if (p) return p;
    const conta = hor.estudo !== false, soma = l => l.reduce((s, r) => s + +r.horas, 0), fora = conta ? 0 : soma(hor.registros.filter(r => r.atividade === ESTUDO)), at = +hor.atendimentos || 0, t = at + soma(hor.registros) - fora, m = +hor.meta || 0;
    return `<section class="cfg"><div style="flex:1"><b>${h.fh(t)} cumpridas${m ? ' de ' + h.fh(m) : ''}</b>${m ? `<div class="tr" style="margin:10px 0 6px;background:var(--line)"><i style="width:${Math.min(100, t / m * 100)}%"></i></div>` : ''}<p>${at ? `Inclui ${h.fh(at)} de atendimentos da agenda, que contam sozinhos.` : 'Os atendimentos da agenda em que você atende ou acompanha contam sozinhos. Não registre de novo aqui.'}</p>${fora ? `<p>Fora do total: ${h.fh(fora)} de estudo e relatórios, que a sua faculdade não aceita como horas de estágio.</p>` : ''}</div></section>
    <div class="bar" style="margin-top:22px"><h2>Registros</h2><button class="pri" data-hora="novo">Registrar horas</button></div>${hor.registros.length ? `<table class="stack"><thead><tr><th>Data</th><th>Horas</th><th>Atividade</th><th>Observações</th></tr></thead><tbody>${hor.registros.map(r => `<tr class="abre">${[['Data', `<button class="link" data-hora="${esc(r.id)}" title="Editar registro">${h.fd(r.data)}</button>`], ['Horas', h.fh(+r.horas)], ['Atividade', esc(r.atividade)], ['Observações', esc(r.obs)]].map(([a, b]) => b === '' ? '<td class="nd"></td>' : `<td data-l="${a}"><div>${b}</div></td>`).join('')}</tr>`).join('')}</tbody></table>` : '<p>Nenhuma hora registrada ainda.</p>'}`;
  }
  function formHoras(id) {
    const r = id && hor.registros.find(x => x.id === id) || {}, tot = Math.round((+r.horas || 0) * 60), mins = Array.from({ length: 12 }, (_, i) => i * 5);
    abreDlg(`<form><h2 id="dt" style="margin-bottom:18px">${r.id ? 'Editar registro' : 'Registrar horas'}</h2><fieldset><label class="f">Data<input name="data" type="date" required min="2020-01-01" max="${hoje()}" value="${esc(r.data || hoje())}"></label><div class="hm"><label class="f">Horas<input name="horas" type="number" min="0" max="24" step="1" inputmode="numeric" placeholder="0" value="${tot ? tot / 60 | 0 : ''}"></label><label class="f">Minutos<select name="minutos">${mins.map(n => `<option ${n === tot % 60 ? 'selected' : ''}>${n}</option>`).join('')}</select></label></div><label class="f w">Atividade<select name="atividade" required>${op(r.atividade && !ATIVIDADES.includes(r.atividade) ? [...ATIVIDADES, r.atividade] : ATIVIDADES, r.atividade, 'Escolher')}</select><em>${hor.estudo === false ? 'Estudo e relatórios podem ser registrados, mas a sua faculdade não os conta no total.' : 'Os atendimentos da agenda já contam sozinhos.'}</em></label><label class="f w">Observações <span class="op">(opcional)</span><textarea name="obs" maxlength="500">${esc(r.obs)}</textarea><em>${SIGLAS}</em></label></fieldset>${acoes('Salvar', r.id ? `<button type="button" class="bad" data-horaexc="${esc(r.id)}">Excluir</button>` : '')}</form>`);
    aoEnviar(async f => {
      const min = f.get('horas') * 60 + +f.get('minutos');
      if (!(min > 0)) throw { m: 'Informe o tempo. Ele precisa ser maior que zero.' };
      if (min > 1440) throw { m: 'O tempo não pode passar de 24 horas.' };
      await sis.horasSalvar({ ...Object.fromEntries(f), id: r.id });
      h.fecha(); toast('Horas salvas.'); abrir('horas');
    }, 'Salvando…');
  }

  // ---------- Administrador: relatórios ----------
  const dono = r => h.D().estagiarios.find(e => e.id === r.estagiario);
  function recebidos() {
    const p = espera(rel); if (p) return p;
    if (!rel.length) return '<section class="vazio"><h2>Nenhum relatório recebido</h2><p>Os relatórios enviados pelos estagiários aparecem aqui para avaliação.</p></section>';
    const q = busca.trim().toLowerCase(), l = rel.filter(r => (!sit || r.situacao === sit) && (!tipo || r.tipo === tipo) && (!h.clin() || dono(r)?.clinica === h.clin()) && (!q || (r.titulo + ' ' + (dono(r)?.nome || '') + ' ' + (r.colegas || '')).toLowerCase().includes(q)));
    const falta = rel.filter(r => ['Enviado', 'Em avaliação'].includes(r.situacao)).length;
    return `<p>${falta ? `<b>${falta}</b> ${falta === 1 ? 'relatório espera' : 'relatórios esperam'} avaliação.` : 'Nenhum relatório espera avaliação.'}</p>${l.length ? `<table class="stack"><thead><tr><th>Relatório</th><th>Estagiário</th><th>Clínica</th><th>Tipo</th><th>Enviado em</th><th>Situação</th><th>Nota</th></tr></thead><tbody>${l.map(r => `<tr class="abre">${[['Relatório', `<button class="link" data-aval="${esc(r.id)}">${esc(r.titulo)}</button>`], ['Estagiário', esc(dono(r)?.nome || 'Ficha excluída')], ['Clínica', dono(r) ? tag(dono(r).clinica) : ''], ['Tipo', esc(r.tipo)], ['Enviado em', esc(quando(r.enviado_em))], ['Situação', selo(r.situacao)], ['Nota', esc(nota(r.nota))]].map(([a, b]) => b === '' ? '<td class="nd"></td>' : `<td data-l="${a}" class="${a === 'Relatório' ? 'tit' : a === 'Situação' ? 'sit' : ''}"><div>${b}</div></td>`).join('')}</tr>`).join('')}</tbody></table>` : '<p>Nenhum resultado para esta busca.</p>'}`;
  }
  const ferrRecebidos = () => `<div class="filt"><input id="rbusca" type="search" placeholder="Buscar" aria-label="Buscar relatório ou estagiário" value="${esc(busca)}">${h.FILTRA}<select id="rsit" aria-label="Situação">${op(SITS, sit, 'Situação: todas')}</select><select id="rtipo" aria-label="Tipo">${op([...new Set([...TIPOS, ...(rel || []).map(r => r.tipo)])], tipo, 'Tipo: todos')}</select></div>`;
  function formAvalia(id) {
    const r = rel.find(x => x.id === id); if (!r) return;
    const rasc = r.situacao === 'Enviado' || r.situacao === 'Em avaliação' ? '' : r.comentario;
    abreDlg(`<form class="largo"><h2 id="dt">${esc(r.titulo)}</h2><p>${esc([dono(r)?.nome || 'Ficha excluída', r.tipo, r.periodo].join(' · '))} ${selo(r.situacao)}</p>${r.colegas ? `<p>Em grupo com ${esc(r.colegas)}</p>` : ''}${versoes(r)}<fieldset><label class="f w">Comentário<textarea name="comentario" maxlength="5000">${esc(rasc)}</textarea><em>Obrigatório para devolver. O estagiário lê este texto.</em></label><label class="f">Nota de 0 a 10 <span class="op">(opcional)</span><input name="nota" type="number" min="0" max="10" step="0.1" value="${r.nota ?? ''}"></label></fieldset><p class="err" id="ferro" role="alert" hidden></p><div class="act"><button type="button" class="bad" data-relexc="${esc(r.id)}">Excluir</button><button type="button" class="r" data-fecha="1">Fechar</button><button value="Devolvido">Devolver</button><button class="pri" id="ok" value="Aprovado">Aprovar</button></div></form>`);
    aoEnviar(async (f, s) => {
      if (s === 'Devolvido' && !f.get('comentario').trim()) throw { m: 'Escreva o que precisa ser corrigido.' };
      await sis.avaliar(r.id, s, f.get('nota') === '' ? null : +f.get('nota'), f.get('comentario'));
      h.fecha(); toast(s === 'Aprovado' ? 'Relatório aprovado.' : 'Relatório devolvido.'); abrir('relatorios');
    }, 'Salvando…');
  }
  async function abreArquivo(b) {
    const v = b.dataset.abre, r = rel.find(x => x.relatorio_versoes.some(y => y.id === v)), nome = r.relatorio_versoes.find(y => y.id === v).nome, pdf = /\.pdf$/i.test(nome);
    const aba = pdf ? window.open('about:blank', '_blank') : null, t = b.textContent;
    if (aba) aba.opener = null;
    b.disabled = true; b.textContent = 'Abrindo…';
    try {
      const u = URL.createObjectURL(await sis.abrir(v));
      if (aba) aba.location.replace(u); else { const a = document.createElement('a'); a.href = u; a.download = nome; a.click(); }
      setTimeout(() => URL.revokeObjectURL(u), 60000);
      if (h.adm() && r.situacao === 'Enviado') { await sis.avaliar(r.id, 'Em avaliação', null, null); r.situacao = 'Em avaliação'; h.pinta(); const s = $('dlg').querySelector('.tag'); if (s) s.outerHTML = selo(r.situacao); }
    } catch (x) { aba?.close(); toast(falha(x)); }
    b.disabled = false; b.textContent = t;
  }

  // ---------- Administrador: convites ----------
  const sitConv = c => c.concluido_em ? 'Concluído' : c.cancelado_em ? 'Cancelado' : new Date(c.expira_em) < new Date() ? 'Vencido' : 'Pendente';
  function convites() {
    const p = espera(conv); if (p) return p;
    const esperando = h.D().estagiarios.filter(e => e.status === 'Aguardando autorização');
    return `<section class="cfg"><div><b>Entrada dos estagiários: ${ligada ? 'ligada' : 'desligada'}</b><p>${ligada ? 'Convidados e estagiários ativos conseguem entrar.' : pol ? 'Nenhum estagiário entra e os convites não funcionam.' : 'Publique a política de uso para poder ligar.'}</p></div><button data-entrada="${ligada ? '' : '1'}" ${pol || ligada ? '' : 'disabled'}>${ligada ? 'Desligar entrada' : 'Ligar entrada'}</button></section>
    <section class="cfg"><div><b>Política de uso: ${pol ? 'versão ' + +pol.versao : 'não publicada'}</b><p>${pol ? 'Publicada em ' + esc(quando(pol.publicada_em)) + '.' : 'Há um rascunho pronto para revisar.'}</p></div><button data-politica="1">${pol ? 'Ver e atualizar' : 'Revisar rascunho'}</button></section>
    ${esperando.length ? `<h2>Aguardando sua autorização</h2><div class="lis">${esperando.map(e => `<article><div><h3>${esc(e.nome)}</h3>${tag(e.clinica)}</div><p>${esc([e.email, e.tipo, h.D().faculdades.find(x => x.id === e.faculdade)?.nome, e.semestre && e.semestre + ' semestre'].filter(Boolean).join(' · '))}</p><div class="bar"><button class="pri" data-autoriza="${esc(e.id)}">Autorizar</button><button data-ver="estagiarios" data-id="${esc(e.id)}">Ver ficha</button><button class="bad" data-recusa="${esc(e.id)}">Recusar</button></div></article>`).join('')}</div>` : ''}
    <div class="bar" style="margin-top:26px"><h2>Convites</h2><button class="pri" data-convite="1" ${pol && h.D().faculdades.length ? '' : 'disabled'}>Convidar estagiário</button></div>${h.D().faculdades.length ? '' : '<p><b>Cadastre as faculdades primeiro.</b> O estagiário escolhe a dele em uma lista. <a href="#faculdades">Abrir Faculdades</a></p>'}${conv.length ? `<table class="stack"><thead><tr><th>Para</th><th>Vale até</th><th>Situação</th><th></th></tr></thead><tbody>${conv.map(c => { const s = sitConv(c); return `<tr>${[['Para', esc(c.email || 'Quem receber o link')], ['Vale até', esc(quando(c.expira_em))], ['Situação', esc(s)], ['Ações', s === 'Pendente' || s === 'Vencido' ? `<button data-refaz="${esc(c.id)}">Gerar novo link</button> ${s === 'Pendente' ? `<button class="bad" data-cancela="${esc(c.id)}">Cancelar</button>` : ''}` : '']].map(([a, b]) => b === '' ? '<td class="nd"></td>' : `<td data-l="${a}"><div>${b}</div></td>`).join('')}</tr>`; }).join('')}</tbody></table>` : '<p>Nenhum convite enviado ainda.</p>'}`;
  }
  function formConvite() {
    abreDlg(`<form><h2 id="dt" style="margin-bottom:18px">Convidar estagiário</h2><fieldset><legend>Como enviar</legend><div class="ace w"><label><input type="radio" name="forma" value="email" checked><span><b>Enviar por e-mail</b><br>Só esta conta Google conclui o cadastro, com acesso imediato.</span></label><label><input type="radio" name="forma" value="link"><span><b>Copiar um link</b><br>Você envia por WhatsApp ou outro meio. O acesso espera sua autorização.</span></label></div><label class="f w" id="cemail">E-mail Google do estagiário<input name="email" type="email" required maxlength="200"></label></fieldset>${ligada ? '' : '<p><b>A entrada está desligada.</b> O link só vai funcionar depois que você ligar.</p>'}${acoes('Criar convite')}</form>`);
    const f = $('dlg').querySelector('form');
    f.addEventListener('change', e => {
      if (e.target.name === 'forma') { const m = f.forma.value === 'email'; $('cemail').hidden = !m; f.email.required = m; }
    });
    aoEnviar(async d => {
      const o = Object.fromEntries(d);
      mostraLink(o.forma === 'email' ? await sis.convidar(o) : await sis.convite(), o.forma === 'email');
      abrir('convites');
    }, 'Criando…');
  }
  function mostraLink(r, email) {
    abreDlg(`<div><h2 id="dt">${email && r.enviado ? 'Convite enviado' : 'Convite criado'}</h2><p>${email ? r.enviado ? 'O e-mail com o link foi enviado.' : 'O e-mail não saiu. Copie o link e envie por outro meio.' : 'Copie o link e envie ao estagiário.'} Vale 7 dias e só pode ser usado uma vez. Por segurança, ele não será mostrado de novo.</p><label class="f">Link<input id="clink" readonly value="${esc(r.link)}"></label><div class="act" style="margin-top:20px"><button class="r" data-fecha="1">Fechar</button><button class="pri" data-copia="1">Copiar link</button></div></div>`);
  }
  function formPolitica() {
    abreDlg(`<form class="largo"><h2 id="dt">Política de uso</h2><p>${pol ? 'Ao publicar uma nova versão, todos os estagiários precisam aceitar de novo.' : 'Revise com apoio jurídico e preencha os trechos entre colchetes antes de publicar.'} Use “# ” para título e “- ” para item de lista.</p><label class="f">Texto<textarea name="texto" required maxlength="40000" style="min-height:46vh">${esc(pol && !pol.texto.startsWith('# TESTE') ? pol.texto : window.RASCUNHO_POLITICA)}</textarea></label>${acoes(pol ? 'Publicar nova versão' : 'Publicar')}</form>`);
    aoEnviar(async d => {
      const t = d.get('texto').trim(), falta = t.match(/\[[^\]\n]*\]/g);
      if (falta) throw { m: 'Preencha antes de publicar: ' + falta.join(', ') };
      if (t === pol?.texto) throw { m: 'O texto não mudou.' };
      await sis.publicar(t); h.fecha(); toast('Política publicada.'); abrir('convites');
    }, 'Publicando…');
  }

  async function clique(b) {
    const d = b.dataset, tenta = async (fn, msg, view) => { b.disabled = true; try { await fn(); if (msg) toast(msg); if (view) abrir(view); } catch (x) { b.disabled = false; toast(falha(x)); } };
    const confirma = txt => { if (d.certeza) return true; d.certeza = 1; b.textContent = txt; return false; };
    if (d.rel) formEnvio(d.rel === 'novo' ? null : d.rel);
    else if (d.colegas) formColegas(d.colegas);
    else if (d.sup) formSup();
    else if (d.suph) tenta(async () => { sis ||= await conexao.use('sistema'); await formRegra(); b.disabled = false; });
    else if (d.supcanc) { if (confirma('Confirmar cancelamento')) tenta(async () => { await sis.supCancelar(d.supcanc); h.fecha(); }, 'Supervisão cancelada.', 'agenda'); }
    else if (d.hora) formHoras(d.hora === 'novo' ? null : d.hora);
    else if (d.horaexc) { if (confirma('Confirmar exclusão')) tenta(async () => { await sis.horasExcluir(d.horaexc); h.fecha(); }, 'Registro excluído.', 'horas'); }
    else if (d.abre) abreArquivo(b);
    else if (d.aval) formAvalia(d.aval);
    else if (d.relexc) { if (confirma('Confirmar exclusão')) tenta(async () => { const r = await sis.excluir(d.relexc); h.fecha(); toast(r.arquivos ? 'Relatório excluído. Os arquivos foram para a lixeira do Drive.' : 'Relatório excluído, mas os arquivos continuam no Drive.'); }, '', 'relatorios'); }
    else if (d.convite) formConvite();
    else if (d.politica) formPolitica();
    else if ('entrada' in d) { if (confirma(d.entrada ? 'Confirmar: ligar' : 'Confirmar: desligar')) tenta(() => sis.entrada(!!d.entrada), d.entrada ? 'Entrada ligada.' : 'Entrada desligada.', 'convites'); }
    else if (d.refaz) { const c = conv.find(x => x.id === d.refaz); if (confirma('Confirmar: o link anterior deixa de valer')) tenta(async () => mostraLink(await (c.email ? sis.convidar({ id: c.id }) : sis.refazer(c.id)), !!c.email), '', 'convites'); }
    else if (d.cancela) { if (confirma('Confirmar cancelamento')) tenta(() => sis.cancelar(d.cancela), 'Convite cancelado.', 'convites'); }
    else if (d.autoriza) { const e = h.D().estagiarios.find(x => x.id === d.autoriza); tenta(() => h.salva('estagiarios', e.id, { ...e, status: 'Ativo' }), 'Estagiário autorizado.'); }
    else if (d.recusa) { if (confirma('Confirmar recusa e excluir a ficha')) tenta(() => h.apaga('estagiarios', d.recusa), 'Cadastro recusado.'); }
    else if (d.copia) { $('clink').select(); try { await navigator.clipboard.writeText($('clink').value); toast('Link copiado.'); } catch (_) { toast('Selecione o link e copie com Ctrl+C.'); } }
    else return false;
    return true;
  }
  document.addEventListener('input', e => { const v = e.target.value; if (e.target.id === 'rbusca') busca = v; else if (e.target.id === 'rsit') sit = v; else if (e.target.id === 'rtipo') tipo = v; else return; h.pinta(); });
  return { abrir, clique, telas: { agenda, meus, horas, relatorios: recebidos, convites }, ferr: { relatorios: ferrRecebidos }, acao: { agenda: acaoAgenda } };
};
