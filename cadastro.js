'use strict';
// Telas de quem ainda não entrou: cadastro por convite e aceite da política de uso.
window.telasDeEntrada = (() => {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  // Texto simples: "# " vira título e "- " vira item. Nada do texto é interpretado como código.
  const politicaHtml = texto => {
    let h = '', lista = false;
    for (const l of String(texto).split('\n').map(x => x.trim()).filter(Boolean)) {
      if (lista !== l.startsWith('- ')) { h += lista ? '</ul>' : '<ul>'; lista = !lista; }
      h += lista ? `<li>${esc(l.slice(2))}</li>` : l.startsWith('# ') ? `<h3>${esc(l.slice(2))}</h3>` : `<p>${esc(l)}</p>`;
    }
    return h + (lista ? '</ul>' : '');
  };
  const confirmacoes = `<div class="ace"><label><input type="checkbox" name="confirma" required><span>Confirmo o envio dos meus dados à plataforma, para a gestão do meu estágio, como explica a política de uso.</span></label>
    <label><input type="checkbox" name="aceita" required><span>Li e aceito a política de uso, incluindo as regras de sigilo sobre os pacientes.</span></label></div>`;
  const quadro = p => `<h2>Política de uso</h2><div class="pol" tabindex="0" role="region" aria-label="Política de uso">${politicaHtml(p.texto)}</div>`;
  function montar(caixa, titulo, texto, miolo, rotulo, enviar, sair, email) {
    caixa.classList.add('cad');
    caixa.innerHTML = `<h1>${esc(titulo)}</h1><p>${esc(texto)}</p><form autocomplete="on">${miolo}<p class="err" role="alert" hidden></p><div class="act"><button type="button" class="r">Sair</button><button class="pri">${rotulo}</button></div><small>Conta: ${esc(email)}</small></form>`;
    const f = caixa.querySelector('form'), b = f.querySelector('.pri'), er = f.querySelector('.err');
    f.querySelector('.r').onclick = sair;
    f.onsubmit = async e => {
      e.preventDefault(); b.disabled = true; er.hidden = true;
      try { await enviar(Object.fromEntries(new FormData(f))); }
      catch (x) { er.textContent = x?.m || 'Não foi possível salvar. Verifique a internet e tente de novo.'; er.hidden = false; b.disabled = false; }
    };
  }
  // ---------- Cadastro por convite, em etapas ----------
  const DIAS = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
  const rotulo = f => f.l + (f.op ? ` <span class="op">(${f.op})</span>` : '');
  // Aceita o número com ou sem parênteses, espaço, hífen e +55. Devolve "(51) 99999-9999", ou vazio se não valer.
  function telefone(v) {
    let n = /^[\d\s()+.-]*$/.test(v) ? v.replace(/\D/g, '') : '';
    if (n.length === 13 && n.startsWith('55')) n = n.slice(2);
    return /^[1-9]{2}9\d{8}$/.test(n) ? `(${n.slice(0, 2)}) ${n.slice(2, 7)}-${n.slice(7)}` : '';
  }
  function campo(f) {
    const dica = f.hc ? `<em>${f.hc}</em>` : '', at = `name="${f.k}" ${f.op ? '' : 'required'}`, w = f.w ? ' w' : '';
    if (f.t === 'dias') return `<div class="f${w}" role="group" aria-label="${f.l}">${rotulo(f)}<div class="chk" ${f.op ? '' : 'data-um="1"'}>${(f.o || DIAS).map(o => `<label><input type="checkbox" name="${f.k}" value="${o}">${o}</label>`).join('')}</div></div>`;
    if (f.t === 'sel' || f.t === 'ref') return `<label class="f${w}">${rotulo(f)}<select ${at}><option value="">Escolher</option>${(f.o || []).map(o => `<option value="${esc(o.id || o)}">${esc(o.nome || o)}</option>`).join('')}</select>${dica}</label>`;
    if (f.t === 'area') return `<label class="f${w}">${rotulo(f)}<textarea ${at} maxlength="1000"></textarea>${dica}</label>`;
    const num = f.t === 'number' ? 'min="0.5" max="5000" step="0.5" inputmode="decimal"' : f.t === 'date' ? 'min="1920-01-01" max="2100-12-31"' : 'maxlength="200"';
    return `<label class="f${w}">${rotulo(f)}<input ${at} type="${f.t}" ${num} ${f.ac ? `autocomplete="${f.ac}"` : ''}>${dica}</label>`;
  }

  function cadastro(caixa, c, email, enviar, sair) {
    const passos = [];
    for (const f of CAMPOS_FICHA) {
      if (f.adm) continue;
      if (f.passo) passos.push({ n: f.passo, h: '' });
      const p = passos.at(-1);
      if (f.g) p.h += `${p.h ? '</fieldset>' : ''}<fieldset><legend>${f.g}</legend>${f.vinculo ? `<p class="w">Clínica de ${esc(c.clinica)}${c.grupo ? ', ' + esc(c.grupo) : ''}. Definido no convite.</p>` : ''}`;
      else p.h += campo(f.t === 'ref' ? { ...f, o: c[f.r] } : f);
    }
    passos.forEach(p => { p.h += '</fieldset>'; });
    passos.at(-1).h += `<fieldset><legend>Política de uso</legend><p class="w">Explica quais dados são guardados, quem vê e as regras de sigilo. <button type="button" class="lerpol">Ler a política de uso</button></p></fieldset>${confirmacoes}`;
    caixa.classList.add('cad');
    caixa.innerHTML = `<div class="telaform"><h1>Cadastro de estagiário</h1><p>O convite só é usado quando você concluir.</p><form novalidate autocomplete="on"><p class="etapa" tabindex="-1"></p><div class="barra" aria-hidden="true">${passos.map(() => '<i></i>').join('')}</div>${passos.map(p => `<section>${p.h}</section>`).join('')}<p class="err" role="alert" hidden></p><div class="act"><button type="button" class="volta">Voltar</button><button class="pri"></button></div><small>Conta: ${esc(email)} <button type="button" class="link sairc">Sair</button></small></form></div>
      <div class="pagpol" hidden><h1 tabindex="-1">Política de uso</h1><article>${politicaHtml(c.politica.texto)}<div class="act"><button type="button" class="pri">Voltar ao cadastro</button></div></article></div>`;
    const q = x => caixa.querySelector(x), form = q('form'), secs = [...form.querySelectorAll('section')], er = q('.err'), ok = form.querySelector('.pri'), pg = q('.pagpol'), tela = q('.telaform');
    let atual = 0, y = 0;
    // As etapas e a política entram no histórico do navegador: o botão voltar funciona e nada digitado se perde.
    function mostra(foco) {
      const e = history.state || {}, lendo = !!e.politica;
      atual = Math.min(e.passo || 0, secs.length - 1);
      tela.hidden = lendo; pg.hidden = !lendo;
      secs.forEach((x, n) => { x.hidden = n !== atual; });
      q('.etapa').innerHTML = `Etapa ${atual + 1} de ${secs.length}: <b>${passos[atual].n}</b>`;
      form.querySelectorAll('.barra i').forEach((x, n) => { x.className = n <= atual ? 'on' : ''; });
      q('.volta').hidden = !atual; ok.textContent = atual === secs.length - 1 ? 'Concluir cadastro' : 'Continuar'; er.hidden = true;
      if (!foco) return;
      scrollTo(0, foco === 'pol' && !lendo ? y : 0);
      (lendo ? pg.querySelector('h1') : foco === 'pol' ? q('.lerpol') : q('.etapa')).focus({ preventScroll: true });
    }
    const vai = (passo, politica) => { history.pushState({ passo, politica }, ''); mostra(politica ? 'pol' : 'passo'); };
    history.replaceState(null, ''); mostra();
    addEventListener('popstate', () => { if (caixa.contains(form)) mostra(pg.hidden ? 'passo' : 'pol'); });
    q('.lerpol').onclick = () => { y = scrollY; vai(atual, true); };
    pg.querySelector('.pri').onclick = () => history.back();
    q('.volta').onclick = () => history.back();
    q('.sairc').onclick = sair;

    const e = form.elements;
    e.tipo.value = c.tipo;
    const limite = new Date(); limite.setFullYear(limite.getFullYear() - 18);
    const adulto = [limite.getFullYear(), limite.getMonth() + 1, limite.getDate()].map(x => String(x).padStart(2, '0')).join('-');
    const tels = [e.telefone, e.urgTel];
    tels.forEach(x => x.addEventListener('change', () => { x.value = telefone(x.value) || x.value; }));
    function confere(n) {
      secs[n].querySelectorAll('[data-um]').forEach(g => g.querySelector('input').setCustomValidity(g.querySelector(':checked') ? '' : 'Escolha pelo menos uma opção.'));
      e.fim.setCustomValidity(e.fim.value && e.inicio.value && e.fim.value < e.inicio.value ? 'O término precisa ser depois do início.' : '');
      e.nascimento.setCustomValidity(e.nascimento.value > adulto ? 'É preciso ter 18 anos ou mais.' : '');
      tels.forEach(x => { const t = telefone(x.value); if (t) x.value = t; x.setCustomValidity(x.value && !t ? 'Informe o DDD e os 9 dígitos, como (51) 99999-9999.' : ''); });
      e.supDia2.setCustomValidity(e.supDia2.value && e.supDia2.value === e.supDia.value ? 'Escolha um dia diferente do primeiro.' : !e.supDia2.value && e.supHora2.value ? 'Escolha o dia deste horário.' : '');
      e.supHora2.setCustomValidity(e.supDia2.value && !e.supHora2.value ? 'Informe o horário do segundo dia.' : '');
      return [...secs[n].querySelectorAll('input,select,textarea')].find(x => {
        if (x.required && x.type !== 'checkbox' && x.type !== 'number' && x.type !== 'date') x.value = x.value.trimStart();
        return !x.checkValidity();
      });
    }
    form.addEventListener('input', ev => {
      form.querySelectorAll('[data-um] input').forEach(x => x.setCustomValidity(''));
      // "Nenhum até agora" não combina com outro documento marcado.
      if (ev.target.name === 'docs' && ev.target.checked) e.docs.forEach(x => { if (x !== ev.target && (x.value.startsWith('Nenhum') || ev.target.value.startsWith('Nenhum'))) x.checked = false; });
    });
    form.onsubmit = async ev => {
      ev.preventDefault(); er.hidden = true;
      if (atual < secs.length - 1) { const x = confere(atual); return x ? x.reportValidity() : vai(atual + 1); }
      for (let n = 0; n < secs.length; n++) { const x = confere(n); if (x) { if (n !== atual) vai(n); return x.reportValidity(); } }
      const d = {}, fd = new FormData(form);
      for (const f of CAMPOS_FICHA) {
        if (!f.k || f.adm) continue;
        d[f.k] = f.t === 'dias' ? fd.getAll(f.k) : f.t === 'number' && fd.get(f.k) !== '' ? +fd.get(f.k) : fd.get(f.k).trim();
      }
      ok.disabled = true; ok.textContent = 'Enviando…';
      try { await enviar({ ...d, confirma: e.confirma.checked, aceita: e.aceita.checked }); }
      catch (x) { er.textContent = x?.m || 'Não foi possível salvar. Verifique a internet e tente de novo.'; er.hidden = false; ok.disabled = false; ok.textContent = 'Concluir cadastro'; }
    };
  }
  return {
    politicaHtml, cadastro,
    aceite: (caixa, p, email, enviar, sair) => montar(caixa, 'Política de uso', 'Leia e aceite a versão atual para continuar.', quadro(p) + confirmacoes, 'Aceitar e continuar', enviar, sair, email),
  };
})();
