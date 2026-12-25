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
  const campo = (k, l, extra = '', op) => `<label class="f">${l}${op ? ' <span class="op">(opcional)</span>' : ''}<input name="${k}" maxlength="200" ${op ? '' : 'required'} ${extra}></label>`;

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
  // A política abre em página própria. O formulário só fica escondido, então nada do que foi digitado se perde.
  function paginaDaPolitica(caixa, p) {
    const abre = caixa.querySelector('.lerpol'), partes = [...caixa.children], pg = document.createElement('div');
    pg.hidden = true; pg.className = 'pagpol';
    pg.innerHTML = `<h1 tabindex="-1">Política de uso</h1><article>${politicaHtml(p.texto)}<div class="act"><button type="button" class="pri">Voltar ao cadastro</button></div></article>`;
    caixa.append(pg);
    let y = 0;
    const mostra = v => {
      partes.forEach(x => { x.hidden = v; }); pg.hidden = !v;
      if (v) { scrollTo(0, 0); pg.querySelector('h1').focus(); } else { scrollTo(0, y); abre.focus({ preventScroll: true }); }
    };
    abre.onclick = () => { y = scrollY; history.pushState({ politica: 1 }, ''); mostra(true); };
    pg.querySelector('.pri').onclick = () => history.back();
    addEventListener('popstate', () => { if (caixa.contains(pg)) { const v = !!history.state?.politica; if (v === pg.hidden) mostra(v); } });
  }
  return {
    politicaHtml,
    cadastro: (caixa, c, email, enviar, sair) => {
      montar(caixa, 'Cadastro de estagiário',
      `${c.tipo} na clínica de ${c.clinica}${c.grupo ? ', ' + c.grupo : ''}. O convite só é usado quando você concluir.`,
      `<fieldset><legend>Seus dados</legend>${campo('nome', 'Nome completo', 'autocomplete="name"')}${campo('telefone', 'Telefone', 'type="tel" autocomplete="tel"')}${campo('faculdade', 'Faculdade')}<label class="f">Semestre<select name="semestre" required><option value="">Escolher</option>${Array.from({ length: 12 }, (_, i) => `<option>${i + 1}º</option>`).join('')}</select></label><div class="w">${campo('endereco', 'Endereço residencial', 'autocomplete="street-address"', true)}</div></fieldset>
       <fieldset><legend>Contato de urgência</legend>${campo('urgNome', 'Nome do contato')}${campo('urgTel', 'Telefone do contato', 'type="tel"')}${campo('urgPar', 'Parentesco')}</fieldset><fieldset><legend>Política de uso</legend><p class="w">Explica quais dados são guardados, quem vê e as regras de sigilo. <button type="button" class="lerpol">Ler a política de uso</button></p></fieldset>${confirmacoes}`,
      'Concluir cadastro', enviar, sair, email);
      paginaDaPolitica(caixa, c.politica);
    },
    aceite: (caixa, p, email, enviar, sair) => montar(caixa, 'Política de uso', 'Leia e aceite a versão atual para continuar.', quadro(p) + confirmacoes, 'Aceitar e continuar', enviar, sair, email),
  };
})();
