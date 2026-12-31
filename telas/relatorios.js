// Relatórios recebidos: lista, avaliação e arquivo ao lado. Só do administrador.
import { fecha } from '../base/dialogo.js?v=84';
import { $, BOTAO_FILTROS, esc, ico, toast } from '../base/dom.js?v=84';
import { estado, pinta } from '../base/estado.js?v=84';
import { abreDialogo, aoEnviar, opcoesHtml, textoDoErro } from '../base/formulario.js?v=84';
import { contem } from '../regras/busca.js?v=84';
import { abrir } from './abrir.js?v=84';
import { espera, lido } from './lido.js?v=84';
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
} from './pecas-relatorio.js?v=84';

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
    marcaVisto(r).catch(() => trocaVersao(r));
  } catch (x) {
    if (f.isConnected) q.innerHTML = `<p class="err" role="alert">${esc(textoDoErro(x))}</p>`;
  }
}
// O que o psicólogo escreveu e ainda não salvou, por relatório. Fica só na memória da página, porque pode citar pacientes.
const rascunhos = new Map();
// Com a lista ou o relatório já abertos, o aluno pode enviar outra versão e outro administrador pode avaliar. Se foi isso, reabre como está agora e devolve true.
export async function trocaVersao(r) {
  const l = await lido.sistema.relatorios().catch(() => null),
    n = l?.find(x => x.id === r.id),
    de = r.relatorio_versoes[0];
  const avaliou = !!n && n.avaliado_em !== r.avaliado_em && !!n.avaliado_em;
  if (!n || (n.relatorio_versoes[0]?.id === de?.id && !avaliou)) return false;
  lido.relatorios = l;
  pinta();
  if ($('dlg').querySelector(`[data-relexc="${CSS.escape(r.id)}"]`)) formAvalia(r.id, de?.numero, avaliou);
  return true;
}
const avisoVersao = (d, v, antiga, avaliado) => {
  const nova = v && (antiga ?? d?.numero) !== undefined && (antiga ?? d.numero) !== v.numero,
    titulo = nova ? `O aluno enviou a versão ${+v.numero}` : avaliado ? `Outra pessoa já avaliou: ${esc(avaliado)}` : 'Avaliação não terminada';
  if (!d && !nova && !avaliado) return '';
  return `<div class="cfg avr" role="status"><div><b>${titulo}</b><p>${d ? (nova ? `Nada foi salvo ainda. Quer manter o que você escreveu sobre a versão ${+d.numero}?` : avaliado ? 'Nada seu foi salvo ainda. Quer manter o que você escreveu?' : 'Quer manter o que você escreveu?') : nova ? 'Ela já está aberta aqui.' : 'A avaliação dela aparece aqui.'}</p></div>${d ? '<div class="bar" style="margin:0"><button type="button" data-rasc="">Apagar</button><button type="button" class="pri" data-rasc="1">Manter</button></div>' : ''}</div>`;
};
// "antiga" é o número da versão que estava aberta quando chegou outra.
export function formAvalia(id, antiga, avaliou) {
  const r = lido.relatorios.find(x => x.id === id);
  if (!r) return;
  const e = dono(r),
    v = r.relatorio_versoes[0],
    lado = v && ehPdf(v) && cabePdf(),
    salvo = { comentario: (GRUPOS[0][1].includes(r.situacao) ? '' : r.comentario) || '', nota: String(r.nota ?? '') },
    d = rascunhos.get(id),
    { comentario, nota } = d || salvo,
    antes = anteriores(r, 'Seu comentário');
  const campos = `<label class="f">Comentário<textarea name="comentario" maxlength="5000">${esc(comentario)}</textarea><em>Obrigatório para devolver. O estagiário lê este texto.</em></label><label class="f nt">Nota de 0 a 10 <span class="op">(opcional)</span><input name="nota" type="number" min="0" max="10" step="0.1" value="${esc(nota)}"></label>`;
  abreDialogo(
    `<form class="largo relat"${lado ? ' id="compdf"' : ''}><h2 id="dt">${esc(tituloDe(r))}</h2><p>${e ? `<span class="cl ${esc(e.clinica)}"><i class="pt"></i><b>${esc(e.nome)}</b></span>` : 'Ficha excluída'} <span>${esc(r.periodo)}</span> ${selo(r.situacao)}${r.colegas ? `<br>Em grupo com ${esc(r.colegas)}` : ''}</p>${avisoVersao(d, v, antiga, avaliou && r.situacao)}<div class="av2">${lado ? `<div class="pdf"><p role="status">Abrindo o arquivo…</p></div><div><p class="vs"><span>Versão ${+v.numero}, ${esc(dataCurta(v.criada_em))}</span>${abreVersao(v, 'Abrir em outra aba')}</p>${campos}${antes}</div>` : `<div>${v ? arquivo(v) : ''}${antes}</div><div>${campos}</div>`}</div><p class="err" id="ferro" role="alert" hidden></p><div class="act"><button type="button" class="bad" data-relexc="${esc(r.id)}">Excluir</button><button class="r" value="Devolvido">Devolver</button><button class="pri" id="ok" value="Aprovado">Aprovar</button></div></form>`,
  );
  const f = $('dlg').querySelector('form');
  f.addEventListener('input', () => {
    const x = { comentario: f.comentario.value, nota: f.nota.value };
    if (x.comentario === salvo.comentario && x.nota === salvo.nota) rascunhos.delete(id);
    else rascunhos.set(id, { ...x, numero: v?.numero });
  });
  f.querySelectorAll('[data-rasc]').forEach(b =>
    b.addEventListener('click', () => {
      if (b.dataset.rasc) d.numero = v?.numero;
      else {
        rascunhos.delete(id);
        f.comentario.value = salvo.comentario;
        f.nota.value = salvo.nota;
      }
      f.querySelector('.avr').remove();
      f.comentario.focus();
    }),
  );
  f.querySelector('[data-rasc="1"]')?.focus();
  aoEnviar(async (f, s) => {
    if (s === 'Devolvido' && !f.get('comentario').trim()) throw { m: 'Escreva o que precisa ser corrigido.' };
    await marca.catch(() => {});
    try {
      await lido.sistema.avaliar(r.id, v?.id, s, f.get('nota') === '' ? null : +f.get('nota'), f.get('comentario'), r.avaliado_em);
    } catch (x) {
      if (await trocaVersao(r)) return;
      throw x;
    }
    rascunhos.delete(id);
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
