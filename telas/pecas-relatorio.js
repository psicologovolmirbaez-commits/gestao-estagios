// Peças comuns às telas de relatórios do administrador e do estagiário: linhas, versões e o arquivo.
import { $, esc, ico, toast } from '../base/dom.js?v=86';
import { estado, pinta } from '../base/estado.js?v=86';
import { textoDoErro } from '../base/formulario.js?v=86';
import { fatiaDaTela } from '../base/paginas.js?v=86';
import { lido } from './lido.js?v=86';

// Mudou aqui, mude também public.relatorio_reservar no banco.
export const TIPOS_BASICO = ['Semanal', 'Seminário'],
  TIPOS_ESPECIFICO = ['Relatório'],
  TIPOS = [...TIPOS_BASICO, ...TIPOS_ESPECIFICO],
  SITS = ['Enviado', 'Em avaliação', 'Devolvido', 'Aprovado'];
export const dataHora = d => (d ? new Date(d).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '');
const tamanhoDoArquivo = n =>
  n < 1048576 ? Math.max(1, Math.round(n / 1024)) + ' KB' : (n / 1048576).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' MB';
export const nota = n => (n === null || n === undefined ? '' : (+n).toLocaleString('pt-BR'));
export const SETA = 'M8 16L17 7M9 7h8v8',
  VAI = 'M9 6l6 6-6 6';
export const dataCurta = d =>
  d
    ? new Date(d).toLocaleDateString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        ...(new Date(d).getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }),
      })
    : '';
export const ehPdf = v => /\.pdf$/i.test(v.nome);
export const abreVersao = (v, t) => `<button type="button" class="link lk" data-abre="${esc(v.id)}">${t}${ico(SETA)}</button>`;
export const recado = (t, c) => (c ? `<div class="rec"><small>${esc(t)}</small>${esc(c)}</div>` : '');
export const arquivo = v =>
  `<div class="arq"><span class="mi">${ico('M6 3h9l4 4v14H6zM15 3v4h4M9 13h6M9 17h4')}</span><div><b>Versão ${+v.numero}</b><small>${esc([ehPdf(v) ? 'PDF' : /\.odt$/i.test(v.nome) ? 'ODT' : 'Word', tamanhoDoArquivo(v.tamanho), 'enviada em ' + dataHora(v.criada_em)].join(', '))}</small></div>${abreVersao(v, ehPdf(v) ? 'Abrir' : 'Baixar')}</div>`;
export const anteriores = (r, t) => {
  const l = r.relatorio_versoes.slice(1);
  return l.length
    ? `<h3>${l.length === 1 ? 'Versão anterior' : 'Versões anteriores'}</h3>${l.map(v => `<p>${abreVersao(v, 'Versão ' + +v.numero)} <small>enviada em ${esc(dataCurta(v.criada_em))}</small></p>${recado(t, v.comentario)}`).join('')}`
    : '';
};
// Os três grupos das listas. Em cada um, o mais recente fica no topo.
export const GRUPOS = [
  ['avaliar', ['Enviado', 'Em avaliação']],
  ['Devolvido', ['Devolvido']],
  ['Aprovado', ['Aprovado']],
];
export const data = r => (['Devolvido', 'Aprovado'].includes(r.situacao) && r.avaliado_em) || r.enviado_em;
export const grupo = (l, g) => l.filter(r => GRUPOS.find(x => x[0] === g)[1].includes(r.situacao)).sort((a, b) => new Date(data(b)) - new Date(data(a)));
export const secao = (t, l, linha) =>
  l.itens?.length || l.length
    ? `<section><h2 class="as">${t} <small>${l.total ?? l.length}</small></h2>${(l.itens || l).map(linha).join('')}${l.rodape || ''}</section>`
    : '';
export const porPagina = (k, l) => ({ ...fatiaDaTela(k, l), total: l.length });
// O semanal já diz o que é no título. Nos outros, o tipo entra na frente quando falta.
export const tituloDe = r => (r.tipo === 'Semanal' || r.titulo.toLowerCase().startsWith(r.tipo.toLowerCase()) ? r.titulo : r.tipo + ': ' + r.titulo);
export const passou = r =>
  (r.nota === null ? '' : `<b>Nota ${esc(nota(r.nota))}</b>`) +
  `<span>${r.situacao === 'Aprovado' ? 'Aprovado' : r.situacao === 'Devolvido' ? 'Devolvido' : 'Enviado'} em ${esc(dataCurta(data(r)))}</span>`;
export const selo = s => `<span class="tag s${SITS.indexOf(s)}">${esc(s)}</span>`;
// O último arquivo aberto fica na memória, para não ser baixado duas vezes.
export let ultimo = null,
  marca = Promise.resolve();
export const baixa = async v => {
  if (ultimo?.v !== v) ultimo = { v, blob: await lido.sistema.abrir(v) };
  return ultimo.blob;
};
// Ver o arquivo muda "Enviado" para "Em avaliação". Quem aprova ou devolve espera esta gravação terminar.
export const marcaVisto = r => {
  if (estado.adm && r.situacao === 'Enviado')
    marca = lido.sistema.avaliar(r.id, r.relatorio_versoes[0]?.id, 'Em avaliação', null, null, null).then(agora => {
      if (!['Enviado', 'Em avaliação'].includes(agora)) throw { m: 'Outra pessoa já avaliou este relatório.' };
      if (r.situacao !== 'Enviado') return;
      r.situacao = 'Em avaliação';
      pinta();
      const s = $('dlg').querySelector('.tag');
      if (s) s.outerHTML = selo(r.situacao);
    });
  return marca;
};
// "trocou" é de quem avalia: se a recusa foi porque o aluno enviou outra versão, reabre com ela.
export async function abreArquivo(b, trocou) {
  const v = b.dataset.abre,
    r = lido.relatorios.find(x => x.relatorio_versoes.some(y => y.id === v)),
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
    // O arquivo já abriu: se a lista estava antiga, só ela se atualiza.
    await marcaVisto(r).catch(async x => {
      if (!(await trocou?.(r))) toast(textoDoErro(x));
    });
  } catch (x) {
    aba?.close();
    if (!(await trocou?.(r))) toast(textoDoErro(x));
  }
  b.disabled = false;
  b.innerHTML = t;
}
