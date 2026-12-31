// Relatórios recebidos: lista, avaliação e arquivo ao lado. Só do administrador.
import { fecha } from '../base/dialogo.js?v=82';
import { $, BOTAO_FILTROS, esc, ico, toast } from '../base/dom.js?v=82';
import { estado, pinta } from '../base/estado.js?v=82';
import { abreDialogo, aoEnviar, opcoesHtml, textoDoErro } from '../base/formulario.js?v=82';
import { contem } from '../regras/busca.js?v=82';
import { abrir } from './abrir.js?v=82';
import { espera, lido } from './lido.js?v=82';
import {
  abreVersao,
  anteriores,
  arquivo,
  baixa,
  dataCurta,
  ehPdf,
  grupo,
  GRUPOS,
  marca,
  marcaVisto,
  passou,
  porPagina,
  secao,
  selo,
  TIPOS,
  tituloDe,
  VAI,
} from './pecas-relatorio.js?v=82';

const RECENTES = 5; // quantos devolvidos e aprovados aparecem com todos os grupos na tela
const dono = r => estado.dados.estagiarios.find(e => e.id === r.estagiario);
const desdeQuando = d => {
  const n = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 864e5);
  return n < 1 ? 'Enviado hoje' : n === 1 ? 'Enviado ontem' : n <= 30 ? `Enviado há ${n} dias` : 'Enviado em ' + dataCurta(d);
};
const NOMES = { avaliar: 'Para avaliar', Devolvido: 'Devolvidos', Aprovado: 'Aprovados' };
// Os filtros da lista.
let sit = '',
  tipo = '',
  ativos = '',
  busca = '';
export function filtraSituacao(s) {
  sit = s;
  pinta();
}
export function recebidos() {
  const p = espera(lido.relatorios);
  if (p) return p;
  if (!lido.relatorios.length)
    return '<section class="vazio"><h2>Nenhum relatório recebido</h2><p>Os relatórios enviados pelos estagiários aparecem aqui para avaliação.</p></section>';
  const q = busca.trim(),
    l = lido.relatorios.filter(
      r =>
        (!tipo || r.tipo === tipo) &&
        (!ativos || (dono(r)?.status === 'Ativo') === (ativos === 'sim')) &&
        (!estado.clinica || dono(r)?.clinica === estado.clinica) &&
        (!q || contem(r.titulo + ' ' + (dono(r)?.nome || '') + ' ' + (r.colegas || ''), q)),
    );
  const linha = r => {
    const e = dono(r),
      n = r.relatorio_versoes.length,
      espera = GRUPOS[0][1].includes(r.situacao);
    return `<article class="rl adm"><span class="${esc(e?.clinica || '')}" title="${esc(e?.clinica || '')}"><i class="pt"></i><span class="vh">${esc(e?.clinica || '')}</span></span><div><button class="link" data-aval="${esc(r.id)}">${esc(e?.nome || 'Ficha excluída')}<span class="vh">: ${esc(tituloDe(r))}</span></button><p>${esc([tituloDe(r), r.colegas && 'em grupo com ' + r.colegas, espera && n > 1 && 'versão ' + n].filter(Boolean).join(', '))}</p></div><div class="dr">${r.situacao === 'Em avaliação' ? selo(r.situacao) : ''}${espera ? `<span>${esc(desdeQuando(r.enviado_em))}</span>` : passou(r)}</div>${ico(VAI)}</article>`;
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
export const ferrRecebidos = () =>
  `<div class="filt"><input id="rbusca" type="search" placeholder="Buscar" aria-label="Buscar relatório ou estagiário" value="${esc(busca)}">${BOTAO_FILTROS}<select id="rativos" aria-label="Estágios">${opcoesHtml(
    [
      ['sim', 'Só estágios ativos'],
      ['nao', 'Só estágios não ativos'],
    ],
    ativos,
    'Estágios: todos',
  )}</select><select id="rtipo" aria-label="Tipo">${opcoesHtml(TIPOS, tipo, 'Tipo: todos')}</select></div>`;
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
    marcaVisto(r).catch(() => {});
  } catch (x) {
    if (f.isConnected) q.innerHTML = `<p class="err" role="alert">${esc(textoDoErro(x))}</p>`;
  }
}
export function formAvalia(id) {
  const r = lido.relatorios.find(x => x.id === id);
  if (!r) return;
  const e = dono(r),
    v = r.relatorio_versoes[0],
    lado = v && ehPdf(v) && cabePdf(),
    rasc = GRUPOS[0][1].includes(r.situacao) ? '' : r.comentario,
    antes = anteriores(r, 'Seu comentário');
  const campos = `<label class="f">Comentário<textarea name="comentario" maxlength="5000">${esc(rasc)}</textarea><em>Obrigatório para devolver. O estagiário lê este texto.</em></label><label class="f nt">Nota de 0 a 10 <span class="op">(opcional)</span><input name="nota" type="number" min="0" max="10" step="0.1" value="${r.nota ?? ''}"></label>`;
  abreDialogo(
    `<form class="largo relat"${lado ? ' id="compdf"' : ''}><h2 id="dt">${esc(tituloDe(r))}</h2><p>${e ? `<span class="cl ${esc(e.clinica)}"><i class="pt"></i><b>${esc(e.nome)}</b></span>` : 'Ficha excluída'} <span>${esc(r.periodo)}</span> ${selo(r.situacao)}${r.colegas ? `<br>Em grupo com ${esc(r.colegas)}` : ''}</p><div class="av2">${lado ? `<div class="pdf"><p role="status">Abrindo o arquivo…</p></div><div><p class="vs"><span>Versão ${+v.numero}, ${esc(dataCurta(v.criada_em))}</span>${abreVersao(v, 'Abrir em outra aba')}</p>${campos}${antes}</div>` : `<div>${v ? arquivo(v) : ''}${antes}</div><div>${campos}</div>`}</div><p class="err" id="ferro" role="alert" hidden></p><div class="act"><button type="button" class="bad" data-relexc="${esc(r.id)}">Excluir</button><button class="r" value="Devolvido">Devolver</button><button class="pri" id="ok" value="Aprovado">Aprovar</button></div></form>`,
  );
  aoEnviar(async (f, s) => {
    if (s === 'Devolvido' && !f.get('comentario').trim()) throw { m: 'Escreva o que precisa ser corrigido.' };
    await marca.catch(() => {});
    await lido.sistema.avaliar(r.id, s, f.get('nota') === '' ? null : +f.get('nota'), f.get('comentario'));
    r.situacao = s;
    fecha();
    toast(s === 'Aprovado' ? 'Relatório aprovado.' : 'Relatório devolvido.');
    abrir('relatorios');
  }, 'Salvando…');
  if (lado) mostraPdf(r, v);
}
document.addEventListener('input', e => {
  const v = e.target.value;
  if (e.target.id === 'rbusca') busca = v;
  else if (e.target.id === 'rativos') ativos = v;
  else if (e.target.id === 'rtipo') tipo = v;
  else return;
  pinta();
});
