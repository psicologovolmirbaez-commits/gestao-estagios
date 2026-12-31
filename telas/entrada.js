// Telas de quem ainda não entrou: cadastro por convite e aceite da política de uso.
import { CIDADES_RS } from '../regras/cidades.js?v=85';
import { ligaNumero, mostraErro } from '../base/campo.js?v=85';
import { estado } from '../base/estado.js?v=85';
import { MANUAL } from '../base/manual.js?v=85';
import { CAMPOS_FICHA } from '../regras/campos.js?v=85';
import { limpaNumero, pontua } from '../regras/numeros.js?v=85';
import { conferePreferencia, PREFERENCIA, temPreferencia } from '../regras/preferencia.js?v=85';
import { avisoTempo, confereTempo, limiteDe } from '../regras/tempo.js?v=85';

export const telasDeEntrada = (() => {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  // Texto simples: "# " vira título e "- " vira item. Nada do texto é interpretado como código.
  const politicaHtml = texto => {
    let h = '',
      lista = false;
    for (const l of String(texto)
      .split('\n')
      .map(x => x.trim())
      .filter(Boolean)) {
      if (lista !== l.startsWith('- ')) {
        h += lista ? '</ul>' : '<ul>';
        lista = !lista;
      }
      h += lista ? `<li>${esc(l.slice(2))}</li>` : l.startsWith('# ') ? `<h3>${esc(l.slice(2))}</h3>` : `<p>${esc(l)}</p>`;
    }
    return h + (lista ? '</ul>' : '');
  };
  const caixaDe = (nome, texto) => `<label><input type="checkbox" name="${nome}" required><span>${esc(texto)}</span></label>`;
  const aceitePolitica = caixaDe(
    'aceita',
    'Confirmo o envio dos meus dados à plataforma e aceito a política de uso, incluindo as regras de sigilo sobre os pacientes.',
  );
  const quadro = p => `<h2>Política de uso</h2><div class="pol" tabindex="0" role="region" aria-label="Política de uso">${politicaHtml(p.texto)}</div>`;
  function montar(caixa, titulo, texto, miolo, rotulo, enviar, sair, email) {
    caixa.classList.add('cad');
    caixa.innerHTML = `<h1>${esc(titulo)}</h1><p>${esc(texto)}</p><form autocomplete="on">${miolo}<p class="err" role="alert" hidden></p><div class="act"><button type="button" class="r">Sair</button><button class="pri">${rotulo}</button></div><small>Conta: ${esc(email)}</small></form>`;
    const f = caixa.querySelector('form'),
      b = f.querySelector('.pri'),
      er = f.querySelector('.err');
    f.querySelector('.r').onclick = sair;
    f.onsubmit = async e => {
      e.preventDefault();
      b.disabled = true;
      er.hidden = true;
      try {
        await enviar(Object.fromEntries(new FormData(f)));
      } catch (x) {
        mostraErro(er, x?.m || 'Não foi possível salvar. Verifique a internet e tente de novo.');
        b.disabled = false;
      }
    };
  }
  // ---------- Cadastro por convite, em etapas ----------
  const DIAS = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
  const rotulo = f => (f.lc || f.l) + (typeof f.op === 'string' ? ` <span class="op">(${f.op})</span>` : '');
  // Compara nomes sem acento, espaço, hífen nem apóstrofo.
  const chave = s =>
    s
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z]/g, '');
  const naLista = (lista, v) => lista.find(x => chave(x) === chave(v)) || '';
  // Campo de texto livre com sugestões que se filtram enquanto a pessoa digita. Aceita valor fora da lista.
  function combo(inp, lista) {
    const ul = inp.nextElementSibling;
    let itens = [],
      sel = -1;
    const fecha = () => {
      ul.hidden = true;
      sel = -1;
      inp.setAttribute('aria-expanded', 'false');
      inp.removeAttribute('aria-activedescendant');
    };
    const marca = n => {
      sel = n;
      [...ul.children].forEach((li, i) => li.setAttribute('aria-selected', i === n));
      if (n < 0) return inp.removeAttribute('aria-activedescendant');
      inp.setAttribute('aria-activedescendant', ul.children[n].id);
      ul.children[n].scrollIntoView({ block: 'nearest' });
    };
    const abre = tudo => {
      const v = tudo ? '' : chave(inp.value);
      itens = lista.filter(x => chave(x).includes(v)).sort((a, b) => chave(b).startsWith(v) - chave(a).startsWith(v));
      ul.innerHTML =
        itens.map((x, i) => `<li id="${ul.id}_${i}" role="option" aria-selected="false">${esc(x)}</li>`).join('') ||
        '<li class="nada">Sem sugestão. Pode usar o nome digitado.</li>';
      ul.hidden = false;
      ul.scrollTop = 0;
      inp.setAttribute('aria-expanded', 'true');
      marca(-1);
    };
    const escolhe = x => {
      inp.value = x;
      inp.setCustomValidity('');
      fecha();
      inp.dispatchEvent(new Event('change', { bubbles: true }));
    };
    inp.addEventListener('focus', () => abre(!!naLista(lista, inp.value)));
    inp.addEventListener('click', () => {
      if (ul.hidden) abre(!!naLista(lista, inp.value));
    });
    inp.addEventListener('input', () => {
      inp.setCustomValidity('');
      abre();
    });
    inp.addEventListener('blur', () => {
      inp.value = naLista(lista, inp.value) || inp.value.trim();
      fecha();
    });
    inp.addEventListener('keydown', ev => {
      if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
        ev.preventDefault();
        if (ul.hidden) return abre(true);
        if (itens.length) marca((sel + (ev.key === 'ArrowDown' ? 1 : sel < 0 ? 0 : -1) + itens.length) % itens.length);
      } else if (ev.key === 'Enter' && !ul.hidden) {
        ev.preventDefault();
        escolhe(sel >= 0 ? itens[sel] : naLista(lista, inp.value) || inp.value.trim());
      } else if (ev.key === 'Escape') fecha();
    });
    ul.addEventListener('mousedown', ev => ev.preventDefault());
    ul.addEventListener('click', ev => {
      const n = [...ul.children].indexOf(ev.target.closest('[role=option]'));
      if (n >= 0) escolhe(itens[n]);
    });
  }
  // O CEP busca rua, bairro e cidade no ViaCEP. Só o número do CEP sai daqui; se falhar, a pessoa preenche à mão.
  function buscaCep(e) {
    const dica = e.cep.parentElement.querySelector('em'),
      padrao = dica.textContent;
    let ultimo = '';
    dica.setAttribute('role', 'status');
    e.cep.addEventListener('input', async () => {
      const n = e.cep.value.replace(/\D/g, '');
      if (n.length !== 8) {
        ultimo = '';
        dica.textContent = padrao;
        return;
      }
      if (n === ultimo) return;
      ultimo = n;
      dica.textContent = 'Buscando o endereço…';
      let r = null;
      try {
        r = await (
          await fetch(`https://viacep.com.br/ws/${n}/json/`, { signal: AbortSignal.timeout(6000), referrerPolicy: 'no-referrer', credentials: 'omit' })
        ).json();
      } catch (_) {}
      if (n !== ultimo) return;
      if (!r) {
        dica.textContent = 'Não foi possível buscar agora. Preencha o endereço.';
        return;
      }
      if (r.erro) {
        dica.textContent = 'CEP não encontrado. Confira o número.';
        return;
      }
      const cidade = r.uf === 'RS' ? naLista(CIDADES_RS, r.localidade || '') || r.localidade : r.localidade && `${r.localidade} - ${r.uf}`;
      for (const [campo, v] of [
        [e.endereco, r.logradouro],
        [e.bairro, r.bairro],
        [e.cidade, cidade],
      ])
        if (v) {
          campo.value = v;
          campo.setCustomValidity('');
        }
      e.cep.dispatchEvent(new Event('change', { bubbles: true }));
      dica.textContent = r.logradouro ? 'Endereço preenchido. Confira os dados.' : 'Cidade preenchida. Complete a rua e o bairro.';
      if (document.activeElement === e.cep) (r.logradouro ? e.numero : e.endereco).focus();
    });
  }
  // Data em um campo só: digita-se dia, mês e ano em sequência, ou abre-se o calendário do navegador pelo ícone.
  // O campo do calendário guarda aaaa-mm-dd, ou vazio enquanto a data não valer.
  const campoData = (f, rot, dica, w) =>
    `<div class="f${w}" role="group" aria-label="${f.l}">${rot}<div class="data">${[
      ['Dia', 'dd', 2, 'day'],
      ['Mês', 'mm', 2, 'month'],
      ['Ano', 'aaaa', 4, 'year'],
    ]
      .map(
        ([l, p, n, a]) =>
          `<input type="text" inputmode="numeric" data-n="${n}" maxlength="${n}" placeholder="${p}" aria-label="${l}" autocomplete="${f.ac ? f.ac + '-' + a : 'off'}">`,
      )
      .join(
        '<span aria-hidden="true">/</span>',
      )}<span class="cal" title="Abrir calendário"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4"/></svg><input type="date" name="${f.k}" tabindex="-1" aria-label="Abrir calendário"></span></div>${dica}</div>`;
  function datas(form) {
    form.querySelectorAll('.data').forEach(g => {
      const c = [...g.querySelectorAll('[data-n]')],
        iso = g.querySelector('[type=date]');
      const calendario = () => {
        try {
          iso.showPicker();
        } catch (_) {}
      };
      const junta = () => {
        const [d, m, a] = c.map(x => +x.value),
          t = new Date(Date.UTC(a, m - 1, d));
        const vale = a >= 1920 && a <= 2100 && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
        iso.value = vale ? t.toISOString().slice(0, 10) : '';
        c.forEach(x => x.setCustomValidity(''));
      };
      iso.addEventListener('click', calendario);
      iso.addEventListener('input', () => {
        const [a, m, d] = iso.value.split('-');
        [d, m, a].forEach((v, n) => {
          c[n].value = v || '';
        });
        junta();
      });
      // Clicar em qualquer vão do campo leva à primeira parte ainda vazia.
      g.addEventListener('click', ev => {
        if (ev.target === g || ev.target.matches('.data>span:not(.cal)')) (c.find(x => !x.value) || c[0]).focus();
      });
      c.forEach((x, i) => {
        x.addEventListener('focus', () => x.select());
        x.addEventListener('input', ev => {
          const barra = /\D$/.test(x.value);
          x.value = x.value.replace(/\D/g, '');
          junta();
          // Só avança quando a pessoa digita: ao apagar ou no preenchimento automático o foco fica onde está.
          if (ev.inputType === 'insertText' && c[i + 1] && x.value && (barra || x.value.length === +x.dataset.n)) c[i + 1].focus();
        });
        x.addEventListener('blur', () => {
          if (i < 2 && x.value.length === 1 && x.value !== '0') x.value = '0' + x.value;
        });
        x.addEventListener('keydown', ev => {
          const ini = x.selectionStart,
            fim = x.selectionEnd,
            tudo = ini === 0 && fim === x.value.length;
          const vai =
            (ev.key === 'ArrowLeft' && (tudo || !fim)) || (ev.key === 'Backspace' && !x.value)
              ? c[i - 1]
              : ev.key === 'ArrowRight' && (tudo || ini === x.value.length)
                ? c[i + 1]
                : null;
          if (ev.altKey && ev.key === 'ArrowDown') {
            ev.preventDefault();
            calendario();
          } else if (vai) {
            ev.preventDefault();
            vai.focus();
          }
        });
        x.addEventListener('paste', ev => {
          const v = ev.clipboardData.getData('text').trim(),
            b = v.match(/^(\d{1,2})\D(\d{1,2})\D(\d{4})$/) || v.match(/^(\d\d)(\d\d)(\d{4})$/);
          if (!b) return;
          ev.preventDefault();
          c.forEach((y, n) => {
            y.value = b[n + 1].padStart(+y.dataset.n, '0');
          });
          junta();
          c[2].focus();
        });
      });
      // Aviso da data: vai para o primeiro campo vazio ou, com tudo preenchido, para o dia.
      iso.avisa = m => {
        c.forEach(x => x.setCustomValidity(''));
        const vazio = c.find(x => !x.value);
        if (vazio) vazio.setCustomValidity('Preencha dia, mês e ano.');
        else if (!iso.value || m) c[0].setCustomValidity(iso.value ? m : 'Esta data não existe. Confira dia, mês e ano com 4 números.');
      };
    });
  }
  const dicaSemanal = ampliada => `Em horas, até ${limiteDe(ampliada).semana} e sem passar da total`;
  function campo(f) {
    const hc = typeof f.hc === 'function' ? f.hc(esc(estado.responsavel)) : f.hc,
      dica = hc ? `<em>${hc}</em>` : '',
      at = `name="${f.k}" ${f.op ? '' : 'required'}`,
      w = f.w ? ' w' : '';
    if (f.sug)
      return `<div class="f combo${w}"><label for="cb_${f.k}">${rotulo(f)}</label><input id="cb_${f.k}" ${at} type="text" role="combobox" aria-expanded="false" aria-autocomplete="list" aria-controls="li_${f.k}" autocomplete="off" maxlength="60"><ul id="li_${f.k}" role="listbox" aria-label="${f.l}" hidden></ul>${dica}</div>`;
    if (f.t === 'dias')
      return `<div class="f${w}" role="group" aria-label="${f.l}">${rotulo(f)}<div class="chk g${f.o ? 2 : 3}" ${f.op ? '' : 'data-um="1"'}>${(f.o || DIAS).map(o => `<label><input type="checkbox" name="${f.k}" value="${o}">${o}</label>`).join('')}</div></div>`;
    if (f.t === 'sel' || f.t === 'ref')
      return `<label class="f${w}">${rotulo(f)}<select ${at}><option value="">Escolher</option>${(f.o || []).map(o => `<option value="${esc(o.id || o)}">${esc(o.nome || o)}</option>`).join('')}</select>${dica}</label>`;
    if (f.t === 'area') return `<label class="f${w}">${rotulo(f)}<textarea ${at} maxlength="1000"></textarea>${dica}</label>`;
    if (f.t === 'date') return campoData(f, rotulo(f), dica, w);
    const num = f.t === 'number' ? 'min="0.5" max="5000" step="0.5" inputmode="decimal"' : 'maxlength="200"';
    return `<label class="f${w}">${rotulo(f)}<input ${at} type="${f.t}" ${num} ${f.ac ? `autocomplete="${f.ac}"` : ''}>${dica}</label>`;
  }

  // Telefones, CEP e cidade: ajuda ao digitar e devolve a função que confere os quatro campos.
  function ligaContato(form) {
    const e = form.elements,
      numeros = CAMPOS_FICHA.filter(f => f.n).map(f => ligaNumero(e[f.k], f.n));
    combo(e.cidade, CIDADES_RS);
    buscaCep(e);
    return () => {
      numeros.forEach(confere => confere());
      e.cidade.value = naLista(CIDADES_RS, e.cidade.value) || e.cidade.value.trim();
      e.cidade.setCustomValidity(e.cidade.value && !/\p{L}{2}/u.test(e.cidade.value) ? 'Escreva o nome da cidade.' : '');
    };
  }
  const invalido = area =>
    [...area.querySelectorAll('input,select,textarea')].find(x => {
      if (x.required && x.type !== 'checkbox' && x.type !== 'number') x.value = x.value.trimStart();
      return !x.checkValidity();
    });
  // Preenche com o que já existe. A data avisa o próprio grupo, que mostra dia, mês e ano.
  function preenche(form, ficha) {
    for (const [k, v] of Object.entries(ficha)) {
      const x = form.elements[k];
      if (!x || v === '' || v === null || Array.isArray(v)) continue;
      const f = CAMPOS_FICHA.find(f => f.k === k);
      x.value = f?.n ? pontua(f.n, v) : v;
      if (x.type === 'date') x.dispatchEvent(new Event('input'));
    }
  }

  function avisaPreferencia(form) {
    const e = form.elements,
      x = conferePreferencia(Object.fromEntries(PREFERENCIA.map(k => [k, e[k].value])));
    for (const k of PREFERENCIA) e[k].setCustomValidity(x?.k === k ? x.m : '');
  }

  // ---------- Datas e horas: resumo que a pessoa confirma antes de salvar ----------
  const TEMPO = ['inicio', 'fim', 'meta', 'semanal', 'dias'],
    ROT = { inicio: 'Início', fim: 'Término previsto', meta: 'Carga horária total', semanal: 'Carga horária semanal', dias: 'Dias' };
  const horasTxt = v => (v === '' || v == null ? '' : (+v).toLocaleString('pt-BR') + (+v === 1 ? ' hora' : ' horas'));
  const dataTxt = (v, longa) =>
    v
      ? new Date(v + 'T12:00')
          .toLocaleDateString('pt-BR', longa ? { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' } : {})
          .replace('-feira', '')
      : '';
  const tempoTxt = (k, t, longa) =>
    (k === 'dias' ? (t.dias || []).join(', ') : k === 'meta' || k === 'semanal' ? horasTxt(t[k]) : dataTxt(t[k], longa)) || 'Não informado';
  const mudaram = (a, b) => TEMPO.filter(k => tempoTxt(k, a) !== tempoTxt(k, b));
  function leTempo(form) {
    const f = new FormData(form),
      n = k => (f.get(k) === '' ? '' : +f.get(k));
    return { inicio: f.get('inicio'), fim: f.get('fim'), meta: n('meta'), semanal: n('semanal'), dias: f.getAll('dias') };
  }
  function confereDatas(form, ampliada) {
    const e = form.elements,
      tempo = confereTempo({ ...leTempo(form), ampliada });
    e.semanal.setCustomValidity(tempo?.k === 'semanal' ? tempo.m : '');
    e.inicio.avisa('');
    e.fim.avisa(tempo?.k === 'fim' ? tempo.m : '');
  }
  // Com "antes", mostra só o que mudou, lado a lado. "feitas" são as horas cumpridas, para o aviso. Devolve se a pessoa confirmou.
  function confirmaTempo(t, antes, nota, feitas) {
    return new Promise(fim => {
      const d = document.createElement('dialog'),
        aviso = avisoTempo(t, feitas);
      const linhas = antes
        ? mudaram(antes, t).map(k => `<tr><td>${ROT[k]}</td><td>${esc(tempoTxt(k, antes))}</td><td><b>${esc(tempoTxt(k, t))}</b></td></tr>`)
        : TEMPO.map(k => `<tr><td>${ROT[k]}</td><td><b>${esc(tempoTxt(k, t, true))}</b></td></tr>`);
      d.setAttribute('aria-labelledby', 'dtempo');
      d.innerHTML = `<form method="dialog" class="saida"><h2 id="dtempo">${antes ? 'Confirmar a mudança' : 'Confira datas e horas'}</h2><p>Compare com o termo de compromisso ou com o que a faculdade pede.</p><table class="cmp">${antes ? '<thead><tr><th></th><th>Antes</th><th>Depois</th></tr></thead>' : ''}<tbody>${linhas.join('')}</tbody></table>${aviso ? `<p class="guarda av"><b>Confira a carga horária.</b> ${esc(aviso)}</p>` : ''}${nota ? `<p class="guarda">${esc(nota)}</p>` : ''}<div class="act"><button class="r" value="">Corrigir</button><button class="pri" value="sim">${antes ? 'Confirmar mudança' : 'Está certo'}</button></div></form>`;
      d.addEventListener('close', () => {
        d.remove();
        fim(d.returnValue === 'sim');
      });
      document.body.append(d);
      d.showModal();
      d.querySelector('h2').tabIndex = -1;
      d.querySelector('h2').focus();
    });
  }

  // Com "c.ficha", é o novo estágio de quem já fez outro: vem preenchido, e tipo e clínica são do administrador.
  const TRAVADOS = ['tipo', 'clinica'];
  // Com "rasc" (rascunho.js), o que foi digitado fica neste navegador até concluir ou sair. Os aceites nunca ficam.
  function cadastro(caixa, c, email, enviar, sair, rasc) {
    const passos = [],
      fim = c.ficha ? 'Confirmar e entrar' : 'Concluir cadastro';
    for (const f of CAMPOS_FICHA) {
      if (f.adm) continue;
      if (f.passo) passos.push({ n: f.passo, basico: f.passoBasico, h: '' });
      const p = passos.at(-1);
      if (f.g)
        p.h += `${p.h ? '</fieldset>' : ''}<fieldset ${f.esp ? 'data-esp' : ''}><legend>${f.gc || f.g}</legend>${f.nota ? `<p class="w nota">${f.nota}</p>` : ''}`;
      else p.h += campo(f.t === 'ref' ? { ...f, o: c[f.r] } : f.k === 'semanal' ? { ...f, hc: dicaSemanal(c.ficha?.ampliada) } : f);
    }
    passos.forEach(p => {
      p.h += '</fieldset>';
    });
    passos.at(-1).h +=
      `<fieldset><legend>Leitura e confirmação</legend><p class="w">Leia os dois textos antes de confirmar. O que você preencheu fica guardado enquanto lê.</p><div class="w ler"><button type="button" data-ler="politica">Ler a política de uso</button><button type="button" data-ler="manual">Ler o manual do estagiário</button></div></fieldset><div class="ace">${aceitePolitica}${caixaDe('manual', MANUAL.declaracao)}</div>`;
    caixa.classList.add('cad');
    caixa.innerHTML = `<div class="telaform">${c.ficha ? '<h1>Seu novo estágio</h1><p>Os dados vieram do estágio anterior. Confira e altere o que mudou.</p>' : '<h1>Cadastro de estagiário</h1><p>O convite só é usado quando você concluir.</p>'}${rasc ? `<p class="rasc" role="status">${rasc.guardado ? '<b>Recuperamos o que você já tinha preenchido.</b> ' : ''}O que você preencher fica guardado neste navegador por até 7 dias. Para continuar depois, abra novamente o link do convite. O botão Sair apaga o preenchimento.</p>` : ''}<form novalidate autocomplete="on"><p class="etapa" tabindex="-1"></p><div class="barra" aria-hidden="true">${passos.map(() => '<i></i>').join('')}</div>${passos.map(p => `<section>${p.h}</section>`).join('')}<p class="err" role="alert" hidden></p><div class="act"><button type="button" class="volta">Voltar</button><button class="pri"></button></div><small>Conta: ${esc(email)} <button type="button" class="link sairc">Sair</button></small></form></div>
      ${[
        ['politica', 'Política de uso', '', c.politica.texto],
        ['manual', MANUAL.titulo, MANUAL.local, MANUAL.texto],
      ]
        .map(
          ([k, t, sub, x]) =>
            `<div class="pagpol" data-doc="${k}" hidden><h1 tabindex="-1">${esc(t)}</h1><article>${sub ? `<p><b>${esc(sub)}</b></p>` : ''}${politicaHtml(x)}<div class="act"><button type="button" class="pri">Voltar ao cadastro</button></div></article></div>`,
        )
        .join('')}`;
    const q = x => caixa.querySelector(x),
      form = q('form'),
      secs = [...form.querySelectorAll('section')],
      er = q('.err'),
      ok = form.querySelector('.pri'),
      docs = [...caixa.querySelectorAll('.pagpol')],
      tela = q('.telaform');
    let atual = 0,
      y = 0,
      lido = '';
    // As etapas, a política e o manual entram no histórico do navegador: o botão voltar funciona e nada digitado se perde.
    function mostra(foco) {
      const e = history.state || {},
        lendo = docs.find(d => d.dataset.doc === e.doc);
      atual = Math.min(e.passo || 0, secs.length - 1);
      tela.hidden = !!lendo;
      docs.forEach(d => {
        d.hidden = d !== lendo;
      });
      secs.forEach((x, n) => {
        x.hidden = n !== atual;
      });
      // A preferência de supervisão é só do estágio específico. Desligado, o bloco não é conferido nem enviado.
      const esp = temPreferencia(form.elements.tipo.value),
        bloco = q('[data-esp]');
      bloco.hidden = bloco.disabled = !esp;
      q('.etapa').innerHTML = `Etapa ${atual + 1} de ${secs.length}: <b>${(!esp && passos[atual].basico) || passos[atual].n}</b>`;
      form.querySelectorAll('.barra i').forEach((x, n) => {
        x.className = n <= atual ? 'on' : '';
      });
      q('.volta').hidden = !atual;
      ok.textContent = atual === secs.length - 1 ? fim : 'Continuar';
      er.hidden = true;
      guarda();
      if (!foco) return;
      const volta = !lendo && lido;
      lido = lendo ? e.doc : '';
      scrollTo(0, volta ? y : 0);
      (lendo ? lendo.querySelector('h1') : volta ? q(`[data-ler=${volta}]`) : q('.etapa')).focus({ preventScroll: true });
    }
    const vai = (passo, doc) => {
      history.pushState({ passo, doc }, '');
      mostra(true);
    };
    addEventListener('popstate', () => {
      if (caixa.contains(form)) mostra(true);
    });
    form.querySelectorAll('[data-ler]').forEach(b => {
      b.onclick = () => {
        y = scrollY;
        vai(atual, b.dataset.ler);
      };
    });
    docs.forEach(d => {
      d.querySelector('.pri').onclick = () => history.back();
    });
    q('.volta').onclick = () => history.back();
    q('.sairc').onclick = () => {
      rasc?.apaga();
      return sair();
    };

    const e = form.elements;
    const confereContato = ligaContato(form);
    datas(form);
    if (c.ficha) {
      preenche(form, c.ficha);
      for (const k of TRAVADOS) {
        e[k].disabled = true;
        e[k].insertAdjacentHTML('afterend', `<em>Definido por ${esc(estado.responsavel)}</em>`);
      }
    }
    // ----- Rascunho -----
    const CAMPOS = CAMPOS_FICHA.filter(f => f.k && !f.adm && !e[f.k].disabled);
    let mexeu = !!rasc?.guardado;
    function guarda() {
      if (!rasc || !mexeu) return;
      const fd = new FormData(form);
      rasc.guarda({ passo: atual, campos: Object.fromEntries(CAMPOS.map(f => [f.k, f.t === 'dias' ? fd.getAll(f.k) : fd.get(f.k)])) }, deu => {
        form.toggleAttribute('data-guardado', deu);
      });
    }
    function recupera({ passo, campos }) {
      for (const f of CAMPOS) {
        const v = campos[f.k];
        if (v === undefined || v === null) continue;
        if (f.t === 'dias')
          form.querySelectorAll(`[name=${f.k}]`).forEach(x => {
            x.checked = v.includes(x.value);
          });
        else {
          e[f.k].value = v;
          if (f.t === 'date') e[f.k].dispatchEvent(new Event('input'));
        }
      }
      // Refaz as etapas no histórico, para o botão voltar funcionar. Quem só recarregou ainda tem as suas.
      if ((history.state?.passo || 0) === passo) return;
      history.replaceState(null, '');
      for (let n = 1; n <= passo; n++) history.pushState({ passo: n }, '');
    }
    if (rasc?.guardado) recupera(rasc.guardado);
    else history.replaceState(null, '');
    mostra();
    // "focusout" pega o que o navegador ou as sugestões mudam sem avisar que houve digitação.
    for (const t of ['input', 'change', 'focusout'])
      form.addEventListener(t, ev => {
        if (t !== 'focusout') mexeu = true;
        guarda();
      });
    const limite = new Date();
    limite.setFullYear(limite.getFullYear() - 18);
    const adulto = [limite.getFullYear(), limite.getMonth() + 1, limite.getDate()].map(x => String(x).padStart(2, '0')).join('-');
    function confere(n) {
      secs[n]
        .querySelectorAll('[data-um]')
        .forEach(g => g.querySelector('input').setCustomValidity(g.querySelector(':checked') ? '' : 'Escolha pelo menos uma opção.'));
      confereDatas(form, c.ficha?.ampliada);
      e.nascimento.avisa(e.nascimento.value > adulto ? 'É preciso ter 18 anos ou mais.' : '');
      confereContato();
      avisaPreferencia(form);
      return invalido(secs[n]);
    }
    form.addEventListener('input', ev => {
      form.querySelectorAll('[data-um] input').forEach(x => x.setCustomValidity(''));
      // "Nenhum até agora" não combina com outro documento marcado.
      if (ev.target.name === 'docs' && ev.target.checked)
        e.docs.forEach(x => {
          if (x !== ev.target && (x.value.startsWith('Nenhum') || ev.target.value.startsWith('Nenhum'))) x.checked = false;
        });
    });
    // O resumo aparece ao sair da etapa das datas, e de novo só se algo mudar.
    let visto = '';
    const tempoVisto = async () => {
      const t = leTempo(form),
        c = JSON.stringify(t);
      if (c !== visto && (await confirmaTempo(t))) visto = c;
      return c === visto;
    };
    form.onsubmit = async ev => {
      ev.preventDefault();
      er.hidden = true;
      if (atual < secs.length - 1) {
        const x = confere(atual);
        return x ? x.reportValidity() : secs[atual].contains(e.meta) && !(await tempoVisto()) ? null : vai(atual + 1);
      }
      for (let n = 0; n < secs.length; n++) {
        const x = confere(n);
        if (x) {
          if (n !== atual) vai(n);
          return x.reportValidity();
        }
      }
      if (!(await tempoVisto())) return;
      const d = {},
        fd = new FormData(form);
      for (const f of CAMPOS_FICHA) {
        if (!f.k || f.adm || e[f.k].matches?.(':disabled')) continue;
        d[f.k] =
          f.t === 'dias' ? fd.getAll(f.k) : f.t === 'number' && fd.get(f.k) !== '' ? +fd.get(f.k) : f.n ? limpaNumero(f.n, fd.get(f.k)) : fd.get(f.k).trim();
      }
      ok.disabled = true;
      ok.textContent = 'Enviando…';
      try {
        await enviar({ ...d, aceita: e.aceita.checked, manual: e.manual.checked });
      } catch (x) {
        mostraErro(er, x?.m || 'Não foi possível salvar. Verifique a internet e tente de novo.');
        ok.disabled = false;
        ok.textContent = fim;
      }
    };
  }
  // ---------- "Meus dados": o estagiário muda o contato e informa datas e horas, que o administrador confere ----------
  const CONTATO = ['telefone', 'cep', 'cidade', 'bairro', 'endereco', 'numero', 'complemento'],
    URGENCIA = ['urgNome', 'urgPar', 'urgTel'];
  function meusDados(caixa, d, itens, enviar, enviarTempo, enviarPreferencia, feitas) {
    const lim = limiteDe(d.ampliada);
    const campos = l =>
      l
        .map(k =>
          campo({
            ...CAMPOS_FICHA.find(f => f.k === k),
            ...(k === 'bairro' && { w: 0 }),
            ...(k === 'semanal' && { hc: dicaSemanal(d.ampliada) }),
            ...(['supDia', 'supHora', 'supForma'].includes(k) && { op: true }),
          }),
        )
        .join('');
    caixa.innerHTML = `<div class="md"><form novalidate autocomplete="on"><fieldset><legend>Contato</legend>${campos(CONTATO)}</fieldset><fieldset><legend>Contato de emergência</legend>${campos(URGENCIA)}</fieldset><p class="err" role="alert" hidden></p><div class="bar"><button class="pri">Salvar contato</button></div></form><form novalidate id="ftempo"><fieldset><legend>Datas e horas do estágio</legend><p class="w sit" role="status"></p><p class="w limite"><b>Seu limite: até ${lim.dia} h por dia e ${lim.semana} h por semana.</b> ${d.ampliada ? `${esc(estado.responsavel)} liberou a exceção da lei para o seu curso.` : `É o que a lei permite. Se o seu curso prevê 40 h em período sem aulas, fale com ${esc(estado.responsavel)}.`}</p>${campos(TEMPO)}</fieldset><p class="err" role="alert" hidden></p><div class="bar"><button class="pri">Salvar datas e horas</button></div></form>${temPreferencia(d.tipo) ? `<form novalidate id="fpref"><fieldset><legend>Preferência de supervisão</legend><p class="w nota">${esc(estado.responsavel)} vê esta preferência ao marcar uma supervisão. Ela não reserva o horário.</p>${campos(PREFERENCIA)}</fieldset><p class="err" role="alert" hidden></p><div class="bar"><button class="pri">Salvar preferência</button></div></form>` : ''}<section class="ficha"><h2>Dados do estágio</h2><p>Se algo aqui estiver errado, fale com ${esc(estado.responsavel)}.</p><dl>${itens
      .filter(x => x[1])
      .map(([l, v]) => `<div><dt>${l}</dt><dd>${esc(v)}</dd></div>`)
      .join('')}</dl></section></div>`;
    const form = caixa.querySelector('form'),
      er = form.querySelector('.err'),
      ok = form.querySelector('.pri'),
      confere = ligaContato(form);
    preenche(form, d);
    form.onsubmit = async ev => {
      ev.preventDefault();
      er.hidden = true;
      confere();
      const x = invalido(form);
      if (x) return x.reportValidity();
      ok.disabled = true;
      ok.textContent = 'Salvando…';
      try {
        await enviar(
          Object.fromEntries(
            [...CONTATO, ...URGENCIA].map(k => {
              const n = CAMPOS_FICHA.find(f => f.k === k).n,
                v = form.elements[k].value;
              return [k, n ? limpaNumero(n, v) : v.trim()];
            }),
          ),
        );
      } catch (y) {
        if (y?.novos) {
          for (const k in y.novos) form.elements[k].value = ''; // preenche() pula o que ficou vazio
          preenche(form, y.novos);
        }
        mostraErro(er, y?.m || 'Não foi possível salvar. Verifique a internet e tente de novo.');
      }
      ok.disabled = false;
      ok.textContent = 'Salvar contato';
    };
    // ----- Datas e horas. O formulário mostra o que o aluno informou por último; "vale" é o que está em uso. -----
    const ft = caixa.querySelector('#ftempo'),
      et = ft.querySelector('.err'),
      ot = ft.querySelector('.pri'),
      br = v => (v ? dataTxt(v) : '');
    const vale = () => Object.fromEntries(TEMPO.map(k => [k, d[k] ?? (k === 'dias' ? [] : '')]));
    const informado = () =>
      d.novoInicio ? { inicio: d.novoInicio, fim: d.novoFim, meta: d.novoMeta, semanal: d.novoSemanal, dias: d.novoDias || [] } : vale();
    const emUso = () =>
      mudaram(vale(), informado())
        .map(k => `${ROT[k].toLowerCase()}: ${tempoTxt(k, vale()).replace('Não', 'não')}`)
        .join('; ');
    const situacao = () => {
      ft.querySelector('.sit').innerHTML = d.novoInicio
        ? `<span class="tag t-av">Aguardando conferência</span> Você mudou em ${br(d.mudou)}. Até ${esc(estado.responsavel)} conferir, vale o que já estava conferido (${esc(emUso())}).`
        : d.conferido
          ? `<span class="tag t-ok">Conferido</span> ${esc(estado.responsavel)} conferiu em ${br(d.conferido)}.`
          : `<span class="tag t-av">A conferir</span> Você pode corrigir estes dados livremente até ${esc(estado.responsavel)} conferir. Depois disso, cada mudança precisa de uma nova conferência.`;
    };
    datas(ft);
    preenche(ft, informado());
    ft.querySelectorAll('[name=dias]').forEach(x => {
      x.checked = informado().dias.includes(x.value);
    });
    situacao();
    ft.onsubmit = async ev => {
      ev.preventDefault();
      et.hidden = true;
      confereDatas(ft, d.ampliada);
      const x = invalido(ft),
        t = leTempo(ft);
      if (x) return x.reportValidity();
      if (!mudaram(informado(), t).length) {
        mostraErro(et, 'Nada mudou em datas e horas.');
        return;
      }
      const volta = d.conferido && !mudaram(vale(), t).length;
      if (
        !(await confirmaTempo(
          t,
          informado(),
          !d.conferido
            ? `Ao confirmar, os novos dados já passam a valer. ${estado.responsavel} vai conferi-los depois.`
            : volta
              ? 'Você volta aos números já conferidos, e o pedido de mudança é retirado.'
              : `A mudança só passa a valer depois que ${estado.responsavel} conferir.`,
          feitas,
        ))
      )
        return;
      ot.disabled = true;
      ot.textContent = 'Salvando…';
      try {
        Object.assign(d, await enviarTempo(t));
        situacao();
      } catch (y) {
        mostraErro(et, y?.m || 'Não foi possível salvar. Verifique a internet e tente de novo.');
      }
      ot.disabled = false;
      ot.textContent = 'Salvar datas e horas';
    };
    // ----- Preferência de supervisão. Vale na hora, sem conferência. -----
    const fp = caixa.querySelector('#fpref');
    if (!fp) return;
    const ep = fp.querySelector('.err'),
      op = fp.querySelector('.pri');
    preenche(fp, Object.fromEntries(PREFERENCIA.map(k => [k, d[k] ?? ''])));
    fp.onsubmit = async ev => {
      ev.preventDefault();
      ep.hidden = true;
      avisaPreferencia(fp);
      const x = invalido(fp);
      if (x) return x.reportValidity();
      op.disabled = true;
      op.textContent = 'Salvando…';
      try {
        await enviarPreferencia(Object.fromEntries(PREFERENCIA.map(k => [k, fp.elements[k].value])));
      } catch (y) {
        mostraErro(ep, y?.m || 'Não foi possível salvar. Verifique a internet e tente de novo.');
      }
      op.disabled = false;
      op.textContent = 'Salvar preferência';
    };
  }
  return {
    politicaHtml,
    cadastro,
    meusDados,
    aceite: (caixa, p, email, enviar, sair) =>
      montar(
        caixa,
        'Política de uso',
        'Leia e aceite a versão atual para continuar.',
        quadro(p) + `<div class="ace">${aceitePolitica}</div>`,
        'Aceitar e continuar',
        enviar,
        sair,
        email,
      ),
  };
})();
