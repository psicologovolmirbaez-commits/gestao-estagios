// Portal de estudos.
import { dataBr, iso } from '../base/datas.js?v=85';
import { esc, ico, toast } from '../base/dom.js?v=85';
import { estado } from '../base/estado.js?v=85';
import { contem } from '../regras/busca.js?v=85';
import { ASSUNTOS } from '../regras/opcoes.js?v=85';
import { FALHA, salva } from '../servicos/gravar.js?v=85';

export const SUGESTOES = [
  ['Terapia Cognitivo-Comportamental: Teoria e Prática', 'Judith S. Beck', 'TCC'],
  ['Prevenção de Recaída', 'G. Alan Marlatt e Dennis M. Donovan', 'Prevenção de recaída'],
  ['Entrevista Motivacional', 'William R. Miller e Stephen Rollnick', 'Entrevista motivacional'],
  ['Terapia Familiar: Conceitos e Métodos', 'Michael P. Nichols', 'Sistêmica'],
  ['Famílias: Funcionamento e Tratamento', 'Salvador Minuchin', 'Sistêmica'],
];
export const assuntoDaSugestao = a => (a === 'TCC' ? ASSUNTOS[1] : a === 'Sistêmica' ? ASSUNTOS[2] : ASSUNTOS[0]);
// Portal de estudos: uma linha por material. O que tem link ou arquivo abre ao tocar na linha; o resto é só referência.
const FORMATOS = {
  pdf: ['Abrir PDF', 'M6 3h9l4 4v14H6zM15 3v4h4M9 13h6M9 17h4'],
  video: ['Ver vídeo', 'M4 5h16v14H4zM10 9l5 3-5 3z'],
  link: ['Abrir página', 'M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1'],
  ref: ['Referência', 'M6 3h12v18H7a2 2 0 0 1-2-2V4a1 1 0 0 1 1-1M5 19a2 2 0 0 1 2-2h11'],
};
// Dentro do assunto: primeiro o que tem prazo a vencer, pela data; depois os links, os arquivos e as referências, cada grupo por tipo e em ordem alfabética.
const TIPOMAT = ['Livro', 'Artigo', 'Vídeo', 'Tema'],
  aVencer = x => (x.prazo && x.prazo >= iso(new Date()) ? x.prazo : '9999');
const temLink = x => /^https:\/\//.test(x.link || ''),
  grupoMat = x => (temLink(x) ? 0 : x.arquivo ? 1 : 2);
const ordemMat = (a, b) =>
  aVencer(a).localeCompare(aVencer(b)) ||
  grupoMat(a) - grupoMat(b) ||
  TIPOMAT.indexOf(a.formato) - TIPOMAT.indexOf(b.formato) ||
  a.titulo.localeCompare(b.titulo, 'pt-BR');
function material(x) {
  const f = x.arquivo,
    ls = [];
  if (f && /^[\w-]+$/.test(f.id || '')) ls.push([/^video/.test(f.tipo) ? 'video' : 'pdf', `href="#" data-arq="${esc(f.id)}"`]);
  if (temLink(x)) ls.push([/\.pdf([?#]|$)/i.test(x.link) ? 'pdf' : x.formato === 'Vídeo' ? 'video' : 'link', `href="${esc(x.link)}"`]);
  const k = ls[0]?.[0] || 'ref',
    vence = aVencer(x) !== '9999',
    meta = [x.formato, x.autor, x.para && x.para !== 'Todos' ? x.para : ''].filter(Boolean).join(', ');
  return `<article class="mat ${k === 'ref' ? 'ref' : ''}"><span class="mi">${ico(FORMATOS[k][1])}</span><div><b>${esc(x.titulo)}</b><p>${esc(meta + (x.obs ? '. ' + x.obs : ''))}</p></div>${x.prazo ? `<span class="tag ${vence ? 't-av' : ''}">${vence ? 'Até' : 'Prazo:'} ${dataBr(x.prazo)}</span>` : ''}<div class="ac">${ls.map(([t, h]) => `<a target="_blank" rel="noopener" ${t === 'video' ? 'data-video ' : ''}${h}><span>${FORMATOS[t][0]}</span><span class="vh">: ${esc(x.titulo)}</span>${ico('M8 16L17 7M9 7h8v8')}</a>`).join('') || `<span>${FORMATOS.ref[0]}</span>`}</div></article>`;
}
export function portal() {
  const de = x => (ASSUNTOS.includes(x.assunto) ? x.assunto : 'Outro'),
    tem = ASSUNTOS.filter(a => estado.dados.estudos.some(x => de(x) === a)),
    q = estado.busca.trim();
  if (!tem.includes(estado.assunto)) estado.assunto = '';
  const r = estado.dados.estudos
    .filter(
      x =>
        (!estado.assunto || de(x) === estado.assunto) &&
        (!estado.filtro || x.abordagem === estado.filtro) &&
        (!q || contem([x.titulo, x.autor, x.obs, x.assunto, x.abordagem, x.formato].join(' '), q)),
    )
    .sort(ordemMat);
  const chips =
    tem.length > 1
      ? `<div class="chips" role="group" aria-label="Assunto">${['', ...tem].map(a => `<button data-assu="${a}" aria-pressed="${a === estado.assunto}">${a || 'Todos'}</button>`).join('')}</div>`
      : '';
  if (!r.length)
    return `${chips}<section class="vazio"><h2>${estado.dados.estudos.length ? 'Nenhum material encontrado' : 'Os materiais vão aparecer aqui'}</h2><p>${estado.dados.estudos.length ? 'Tente outro assunto ou outra palavra.' : 'Quando o responsável publicar livros, vídeos e links, eles ficam nesta página.'}</p></section>`;
  return (
    chips +
    tem
      .map(a => {
        const l = r.filter(x => de(x) === a);
        return l.length ? `<section><h2 class="as">${a} <small>${l.length}</small></h2>${l.map(material).join('')}</section>` : '';
      })
      .join('')
  );
}
export async function incluiSugestoes(b) {
  b.disabled = true;
  try {
    for (const [titulo, autor, abordagem] of SUGESTOES)
      await salva('estudos', 'i' + crypto.randomUUID(), {
        titulo,
        autor,
        abordagem,
        assunto: assuntoDaSugestao(abordagem),
        formato: 'Livro',
        para: 'Todos',
        prazo: '',
        link: '',
        obs: '',
      });
    toast('Sugestões adicionadas.');
  } catch (e) {
    toast(e?.m || FALHA);
  }
}
