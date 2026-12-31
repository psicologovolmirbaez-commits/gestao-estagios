// Histórico: pesquisa e lista das alterações. Quem procura é o banco (public.historico_buscar), em todo o histórico; aqui fica só a página aberta.
import { CADASTROS, nomeDe, valorDe } from '../base/cadastros.js?v=82';
import { dataBr, hoje, iso } from '../base/datas.js?v=82';
import { $, esc, toast } from '../base/dom.js?v=82';
import { alvo, estado, noPortal } from '../base/estado.js?v=82';
import * as paginas from '../base/paginas.js?v=82';
import { palavras, simples, trechos } from '../regras/busca.js?v=82';
import { CAMPOS_DA_PESSOA } from '../regras/campos.js?v=82';
import { guardaDoPaciente } from '../regras/guarda.js?v=82';
import { FALHA, servico } from '../servicos/gravar.js?v=82';

const COPIA = `<section class="copia"><div><h2>Cópia de segurança</h2><p><span id="ultcopia"></span>Contém dados pessoais: guarde em local seguro. Relatórios, materiais e vídeos não entram, e a restauração traz só os cadastros.</p></div><div class="bar"><button id="copiar">Baixar cópia</button><button id="escolhe">Restaurar</button><input id="arqcopia" type="file" accept="application/json,.json" aria-label="Arquivo da cópia de segurança" hidden></div></section>`;
// Campos que não têm formulário.
const EXTRA = {
  relatorios: [
    ['titulo', 'Título'],
    ['tipo', 'Tipo'],
    ['periodo', 'Período'],
    ['situacao', 'Situação'],
    ['nota', 'Nota'],
    ['comentario', 'Comentário'],
    ['colegas', 'Colegas do grupo'],
  ],
  convites: [
    ['email', 'E-mail'],
    ['concluido_em', 'Cadastro concluído em'],
    ['cancelado_em', 'Cancelado em'],
  ],
  politicas: [],
  pedidos_exclusao: [],
  acessos: [['ate', 'Acesso do aluno até']],
  entrada: [['ligada', 'Entrada ligada']],
  copia: [],
  planilhas: [],
  falhas: [],
};
const ONDE = {
  pessoas: 'Dados pessoais',
  relatorios: 'Relatórios',
  convites: 'Convites',
  pedidos_exclusao: 'Pedido de exclusão do cadastro',
  acessos: 'Acesso depois do estágio',
  politicas: 'Política de uso',
  entrada: 'Convites',
  config: 'Horários de supervisão',
  copia: 'Cópia de segurança',
  planilhas: 'Planilhas',
  falhas: 'Falha do sistema',
};
const ACAO = { incluiu: 'Incluiu', alterou: 'Alterou', excluiu: 'Excluiu', apagou: 'Apagou', baixou: 'Baixou', abriu: 'Abriu o arquivo', falhou: 'Falhou' };
const FALHOU = {
  drive: 'um arquivo não foi enviado, aberto ou excluído',
  email: 'um e-mail não foi enviado',
  servidor: 'uma ação não foi concluída por um erro inesperado',
};
const PERIODOS = [
  ['', 'Todas as datas'],
  ['7', 'Últimos 7 dias'],
  ['30', 'Últimos 30 dias'],
  ['90', 'Últimos 90 dias'],
  ['365', 'Últimos 12 meses'],
];
// No banco, a ficha do estagiário são dois cadastros: a pessoa e o estágio.
const daPessoa = new Set(CAMPOS_DA_PESSOA),
  tela = c => (c === 'pessoas' ? 'estagiarios' : c);
const campos = c =>
  CADASTROS[tela(c)]
    ? [...CADASTROS[tela(c)].f, ...(CADASTROS[tela(c)].so || [])]
        .filter(f => f.k && (tela(c) !== 'estagiarios' || daPessoa.has(f.k) === (c === 'pessoas')))
        .map(f => [f.k, f.l])
    : EXTRA[c] || [];
const TODAS = ['pessoas', ...Object.keys(CADASTROS), ...Object.keys(EXTRA)];
const dic = {
  campos: TODAS.flatMap(c => campos(c).map(([k, l]) => [c + '.' + k, l])),
  colecoes: [...TODAS, 'config'].map(c => [
    c,
    CADASTROS[tela(c)] ? CADASTROS[tela(c)].n + ' ' + CADASTROS[tela(c)].s + (c === 'pessoas' ? ' ' + ONDE[c] : '') : ONDE[c],
  ]),
};
const MUITO = 180; // texto maior que isto aparece cortado, com a opção de ver inteiro

let api = null,
  texto = '',
  per = '',
  pals = [],
  pag = null,
  erro = '',
  lendo = false,
  vez = 0,
  espera,
  ancora = null,
  vista = '';
const quando = d => new Date(d).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
const desde = () => {
  if (!per) return null;
  const d = new Date();
  d.setDate(d.getDate() - per);
  return iso(d);
};

// "novo" busca de novo desde o começo, com o que entrou depois. "quieto" é a leitura que ninguém pediu: se falhar, fica a lista que já estava.
async function le(novo, quieto) {
  if (!api) return;
  clearTimeout(espera);
  const eu = ++vez,
    chave = JSON.stringify(['historico', texto.trim(), per, paginas.tamanho()]),
    ps = palavras(texto, dic);
  if (novo) paginas.daChave('');
  const p = paginas.daChave(chave);
  if (p === 1) ancora = null;
  lendo = true;
  erro = '';
  pinta();
  try {
    const r = await api.historico({
      p_palavras: ps.map(({ digitado, ...x }) => x),
      p_de: desde(),
      p_ate: null,
      p_ancora: ancora,
      p_pagina: p,
      p_tamanho: paginas.tamanho(),
    });
    if (eu !== vez) return;
    pag = { ...r, p, tam: paginas.tamanho() };
    estado.antigos = r.nomes || {};
    pals = ps;
    ancora = r.ancora;
    vista = texto.trim();
  } catch (x) {
    if (eu !== vez) return;
    if (!quieto) erro = x?.m || 'Não foi possível abrir o histórico. Verifique a internet e tente de novo.';
  }
  lendo = false;
  pinta();
}

// ---------- Texto com o trecho encontrado em destaque ----------
const marca = (t, ps = pals) => {
  t = String(t ?? '');
  let i = 0,
    r = '';
  for (const [a, b] of trechos(t, ps)) {
    r += esc(t.slice(i, a)) + '<mark>' + esc(t.slice(a, b)) + '</mark>';
    i = b;
  }
  return r + esc(t.slice(i));
};
// O nome do campo só é destacado quando a palavra se refere a ele, do começo da palavra.
const marcaNome = (t, ps) => {
  const s = simples(t);
  let r = [...t];
  for (const p of ps) {
    const raiz = simples(p.digitado).replace(/s$/, ''),
      i = s.search(new RegExp('(^|[^a-z])' + raiz.replace(/[^a-z-]/g, '')));
    if (raiz && i >= 0) {
      const a = i + (/[a-z]/.test(s[i]) ? 0 : 1),
        b = Math.min(t.length, a + raiz.length);
      return esc(t.slice(0, a)) + '<mark>' + esc(t.slice(a, b)) + '</mark>' + esc(t.slice(b));
    }
  }
  return esc(r.join(''));
};
const valor = t => {
  if (!t) return 'vazio';
  if (t.length <= MUITO) return marca(t);
  const [a = 0] = trechos(t, pals)[0] || [],
    de = Math.max(0, a - 60);
  return `${de ? '…' : ''}${marca(t.slice(de, de + MUITO))}${de + MUITO < t.length ? '…' : ''}`;
};
const mostra = (c, k, x) => {
  if (CADASTROS[tela(c)]) return String(valorDe(tela(c), k, x));
  const v = x[k];
  return k === 'nota'
    ? v === null || v === undefined
      ? ''
      : (+v).toLocaleString('pt-BR')
    : /_em$/.test(k)
      ? v
        ? quando(v)
        : ''
      : k === 'ate'
        ? dataBr(v)
        : typeof v === 'boolean'
          ? v
            ? 'Sim'
            : 'Não'
          : String(v ?? '');
};
const igual = (a, b) => JSON.stringify(a ?? '') === JSON.stringify(b ?? '');

const nome = r => {
  const x = r.depois || r.antes || {},
    c = r.colecao;
  if (c === 'pessoas') return x.nome;
  if (r.acao === 'apagou') return 'Cadastro apagado';
  if (['estagiarios', 'pedidos_exclusao', 'acessos'].includes(c))
    return estado.dados.estagiarios.find(e => e.id === r.registro)?.nome || pag.nomes[r.registro] || r.registro;
  if (c === 'relatorios') return x.titulo;
  if (c === 'convites') return x.email || 'Convite por link';
  if (c === 'politicas') return 'Versão ' + x.versao;
  if (c === 'entrada') return 'Entrada dos estagiários ' + (x.ligada ? 'ligada' : 'desligada');
  if (c === 'config') return 'Horários de supervisão';
  if (c === 'copia') return 'Cópia de segurança';
  if (c === 'planilhas') return 'Planilha de ' + CADASTROS[r.registro].n;
  try {
    return CADASTROS[c].nome(x) || r.registro;
  } catch {
    return x.nome || r.registro;
  }
};
function mudou(r) {
  const c = r.colecao,
    a = r.antes || {},
    d = r.depois || {},
    tem = (k, l, ...vs) => pals.some(p => p.campos.includes(c + '.' + k)) || vs.some(v => trechos(v, pals).length);
  const linhas = campos(c)
    .filter(([k]) => !igual(a[k], d[k]))
    .map(([k, l]) => ({ k, l, a: mostra(c, k, a), d: mostra(c, k, d) }))
    .filter(x => x.a !== x.d);
  const dl = l =>
    `<dl>${l
      .map(x => {
        const longo = x.a.length > MUITO || x.d.length > MUITO,
          ps = pals.filter(p => p.campos.includes(c + '.' + x.k));
        return `<div><dt>${marcaNome(x.l, ps)}</dt><dd>${r.acao === 'alterou' ? `${valor(x.a)} <span class="none">passou para</span> ${valor(x.d)}` : valor(x.a || x.d)}${longo ? `<details><summary>Ver texto inteiro</summary>${r.acao === 'alterou' ? `<p><b>Antes:</b> ${marca(x.a || 'vazio')}</p><p><b>Depois:</b> ${marca(x.d || 'vazio')}</p>` : `<p>${marca(x.a || x.d)}</p>`}</details>` : ''}</dd></div>`;
      })
      .join('')}</dl>`;
  const acao = pals.some(p => p.acoes.includes(r.acao)) ? `<mark>${ACAO[r.acao]}</mark>` : ACAO[r.acao];
  if (r.acao === 'apagou')
    return `<p>${acao} ${{ pessoas: 'os dados pessoais', pacientes: 'os dados, depois do prazo de cinco anos' }[c] || 'de vez, a pedido da pessoa'}</p>`;
  if (r.acao === 'falhou') return `<p>${acao}: ${FALHOU[r.registro]}</p>`;
  // Na inclusão e na exclusão, só aparece o campo que explica por que a linha foi encontrada.
  if (r.acao !== 'alterou') {
    const n = nome(r),
      l = pals.length ? linhas.filter(x => trechos(x.a || x.d, pals).length && !String(n).includes(x.a || x.d)) : [];
    return `<p>${acao}</p>${l.length ? dl(l.slice(0, 3)) : ''}`;
  }
  if (!linhas.length) return `<p>${acao}</p>`;
  const l = linhas.sort((x, y) => tem(y.k, y.l, y.a, y.d) - tem(x.k, x.l, x.a, x.d)),
    resto = l.slice(3);
  return (
    dl(l.slice(0, 3)) +
    (resto.length
      ? `<details><summary>${resto.length === 1 ? 'Mais 1 campo alterado' : `Mais ${resto.length} campos alterados`}</summary>${dl(resto)}</details>`
      : '')
  );
}
// Só na linha do encerramento, e enquanto o estágio continua encerrado.
const SAIU = ['Concluído', 'Afastado'],
  encerrou = r =>
    r.colecao === 'estagiarios' &&
    r.acao === 'alterou' &&
    r.antes?.status === 'Ativo' &&
    SAIU.includes(r.depois?.status) &&
    estado.dados.estagiarios.some(e => e.id === r.registro && SAIU.includes(e.status));
const linha = r => {
  const x = r.depois || r.antes || {},
    c = r.colecao,
    q = ['atendimentos', 'relatorios'].includes(c) && x.estagiario ? (c === 'relatorios' ? ', de ' : ', com ') + nomeDe('estagiarios', x.estagiario) : '';
  const baixados = x.linhas === 1 ? 'Com 1 cadastro' : `Com ${(+x.linhas).toLocaleString('pt-BR')} cadastros`,
    cad = r.acao === 'baixou' ? baixados : CADASTROS[c]?.n || ONDE[c] || c,
    ps = pals.filter(p => p.colecoes.includes(c)),
    dia = quando(r.quando);
  return `<tr><td><span class="hq">${dia}</span><small class="hj">${dia}, por ${marca(r.quem)}</small></td><td class="hq">${marca(r.quem)}</td><td><b>${marca(nome(r))}</b><br><small>${marcaNome(cad, ps)}${marca(q)}</small></td><td>${mudou(r)}${r.acao === 'excluiu' && CADASTROS[c] && !estado.dados[c].some(y => y.id === r.registro) ? `<button data-recupera="${+r.id}">Recuperar</button>${c === 'estagiarios' ? ` <button class="bad" data-apagavez="${esc(r.registro)}" data-nome="${esc(nome(r))}">Apagar de vez</button>` : ''}${c === 'pacientes' && guardaDoPaciente(estado.dados.atendimentos, r.registro, x.inicio) < hoje() ? ` <button class="bad" data-apagapac="${esc(r.registro)}" data-nome="${esc(x.nome)}" data-inicio="${esc(x.inicio)}">Apagar dados</button>` : ''}` : ''}${encerrou(r) ? `<button data-reabre="${esc(r.registro)}">Reabrir estágio</button>` : ''}</td></tr>`;
};
const lista = () => {
  if (erro) return `<p class="err" role="alert">${esc(erro)}</p><p><button data-hist="de-novo">Tentar de novo</button></p>`;
  if (!pag) return '<p>Carregando o histórico…</p>';
  const n = pag.total,
    filtrou = vista || per;
  const topo = filtrou
    ? `<p class="hres"><span role="status">${n === 0 ? 'Nenhuma alteração encontrada' : n === 1 ? '1 alteração encontrada' : n.toLocaleString('pt-BR') + ' alterações encontradas'} ${per ? 'neste período' : 'em todo o histórico'}</span><button data-hist="limpar">Limpar busca</button></p>`
    : '<p class="hres">Busque por nome, campo, valor ou ação. Exemplos: larissa telefone, excluiu paciente.</p>';
  return (
    topo +
    (n
      ? `<table class="stack htab"><thead><tr><th>Quando</th><th>Quem</th><th>Cadastro</th><th>O que mudou</th></tr></thead><tbody>${pag.itens.map(linha).join('')}</tbody></table>${paginas.rodape(n, pag.p, pag.tam)}`
      : filtrou
        ? ''
        : '<p>Nenhuma alteração registrada ainda.</p>')
  );
};
// O campo de busca é desenhado uma vez só: refazê-lo tiraria o cursor de quem está digitando.
const aberto = () => estado.tela === 'historico' && !estado.demo && !noPortal() && !estado.erro && estado.pronto.size >= alvo().length;
function pinta() {
  if (!aberto()) return;
  if (!$('hlista'))
    $('v').innerHTML =
      COPIA +
      `<h2 class="halt">Alterações</h2><div class="filt hfilt"><input id="hbusca" type="search" maxlength="200" placeholder="Buscar" aria-label="Buscar no histórico" value="${esc(texto)}"><select id="hper" aria-label="Período">${PERIODOS.map(([v, t]) => `<option value="${v}" ${v === per ? 'selected' : ''}>${t}</option>`).join('')}</select></div><div id="hlista"></div>`;
  $('ultcopia').textContent = estado.ultimaCopia ? `Última cópia em ${dataBr(iso(new Date(estado.ultimaCopia)))}. ` : '';
  const f = document.activeElement?.dataset?.f,
    abertos = [...$('hlista').querySelectorAll('details')].map(d => d.open);
  $('hlista').innerHTML = lista();
  $('hlista').setAttribute('aria-busy', lendo);
  // Os dados podem chegar com a mesma página na tela: o que estava aberto continua aberto.
  if (!lendo && abertos.length) {
    const d = [...$('hlista').querySelectorAll('details')];
    if (d.length === abertos.length)
      d.forEach((x, i) => {
        x.open = abertos[i];
      });
  }
  if (f) $('hlista').querySelector(`[data-f="${f}"]`)?.focus({ preventScroll: true });
}
document.addEventListener('input', e => {
  if (e.target.id !== 'hbusca') return;
  texto = e.target.value;
  clearTimeout(espera);
  espera = setTimeout(le, 400);
});
document.addEventListener('change', e => {
  if (e.target.id === 'hper') {
    per = e.target.value;
    le();
  }
});
document.addEventListener('click', e => {
  const b = e.target.closest('[data-hist]');
  if (!b) return;
  if (b.dataset.hist === 'limpar') {
    texto = per = '';
    $('hbusca').value = $('hper').value = '';
    $('hbusca').focus();
  }
  le();
});
async function recupera(id, b) {
  if (!historico.item(id)) return;
  b.disabled = true;
  try {
    const r = await servico().recuperar(id);
    toast(r.sem_arquivo ? 'Cadastro recuperado, sem o arquivo anexado.' : 'Cadastro recuperado.');
    le(true);
  } catch (e) {
    b.disabled = false;
    toast(e?.m || FALHA);
  }
}
export const historico = {
  recupera,
  pinta,
  le,
  // Não troca a lista de quem está lendo um texto aberto ou digitando a busca.
  atualiza: () => {
    if (!lendo && document.activeElement?.id !== 'hbusca' && !$('hlista')?.querySelector('details[open]')) le(false, true);
  },
  lendo: () => lendo,
  liga: s => {
    api = s;
  },
  limpa: () => {
    texto = per = '';
    pag = null;
    estado.antigos = {};
    paginas.daChave('');
  },
  item: id => pag?.itens.find(x => x.id === id),
};
