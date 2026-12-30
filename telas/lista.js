// Tabelas dos cadastros: busca, filtro, períodos e colunas.
import { CADASTROS, celula, daClinica, horas, nomeDe, ordem, tituloDaColuna, valorDe } from '../base/cadastros.js?v=81';
import { iso } from '../base/datas.js?v=81';
import { esc, tag, toast } from '../base/dom.js?v=81';
import { estado } from '../base/estado.js?v=81';
import { horasPorAtividade, ordemDe } from '../regras/estagio.js?v=81';
import { planilha } from '../regras/planilha.js?v=81';
import { fh } from '../regras/tempo.js?v=81';

// Telas com data abrem no que ainda vem pela frente, do mais próximo ao mais distante. As outras fases ficam com o mais recente no topo.
export const DATADAS = ['atendimentos', 'supervisoes', 'reunioes'],
  FASES = {
    hoje: ['A partir de hoje', x => x.data >= iso(new Date())],
    antes: ['Passados', x => x.data < iso(new Date())],
    mes: ['Este mês', x => (x.data || '').startsWith(iso(new Date()).slice(0, 7))],
    '': ['Todos', () => true],
  };
const nomeFase = k => (estado.tela === 'atendimentos' ? FASES[k][0] : FASES[k][0].replace('Passados', 'Passadas').replace('Todos', 'Todas'));
export const chipsFase = l =>
  `<div class="chips" role="group" aria-label="Período">${Object.keys(FASES)
    .map(
      k =>
        `<button data-fase="${k}" aria-pressed="${k === estado.fase}">${nomeFase(k)} <small>${l.filter(FASES[k][1]).length.toLocaleString('pt-BR')}</small></button>`,
    )
    .join('')}</div>`;
export const daFase = l => {
  if (!DATADAS.includes(estado.tela)) return l;
  const r = l.filter(FASES[estado.fase][1]);
  return estado.fase === 'hoje' ? r.reverse() : r;
};
// Os cadastros da tela. Vindo de uma ficha, só os dela, nas duas clínicas: quem mudou de clínica tem atendimentos nas duas.
export const daTela = () => {
  const { de, tela } = estado;
  return de ? estado.dados[tela].filter(a => a[de.c === 'pacientes' ? 'paciente' : 'estagiario'] === de.id) : daClinica(tela);
};
export function faixaDaFicha() {
  const { de } = estado;
  if (!de) return '';
  const x = estado.dados[de.c].find(y => y.id === de.id),
    n = x && de.c === 'estagiarios' ? ordemDe(estado.dados.estagiarios, x) : '';
  return `<div class="cfg"><b>Atendimentos de ${esc(nomeDe(de.c, de.id))}${n ? ', ' + n : ''}</b><div class="bar" style="margin:0">${x ? `<button data-aficha="${de.c}" data-id="${esc(de.id)}">Voltar à ficha</button>` : ''}<button data-ir="atendimentos">Mostrar de todos</button></div></div>`;
}
export function linhas() {
  const s = CADASTROS[estado.tela],
    q = estado.busca.trim().toLowerCase(),
    nq = /^[\d\s()+.-]{3,}$/.test(q) ? q.replace(/\D/g, '') : '';
  return ordem(estado.tela, daTela()).filter(
    x =>
      (!estado.filtro || x[s.flt] === estado.filtro) &&
      (!q ||
        s.f.some(
          f =>
            f.k &&
            (String(valorDe(estado.tela, f.k, x))
              .toLowerCase()
              .includes(q) ||
              (f.n && nq && (x[f.k] || '').includes(nq))),
        )),
  );
}
export function tabela(c, r) {
  return `<table class="stack cad-${c}"><thead><tr>${CADASTROS[c].c.map(k => `<th>${tituloDaColuna(c, k)}</th>`).join('')}</tr></thead><tbody>${r
    .map(
      x =>
        `<tr class="abre">${CADASTROS[c].c
          .map((k, i) => {
            const v = celula(c, k, x);
            const tit = c === 'atendimentos' ? k === 'paciente' : c === 'supervisoes' ? k === 'estagiario' : i === 0,
              sit = ['status', 'situacao'].includes(k);
            let h = tit
              ? `<button class="link" data-ver="${c}" data-id="${esc(x.id)}">${esc(v)}</button>${c === 'estagiarios' && ordemDe(estado.dados.estagiarios, x) ? `<small class="oe">${ordemDe(estado.dados.estagiarios, x)}</small>` : ''}`
              : k === 'clinica' || sit
                ? tag(v)
                : k === 'portal' && /^https:\/\//.test(v)
                  ? `<a href="${esc(v)}" target="_blank" rel="noopener" style="color:inherit">Abrir portal</a>`
                  : Array.isArray(k) && k[2]
                    ? `${k[2](x)}<span>${esc(v)}</span>`
                    : `<span>${esc(v)}</span>`;
            return v === '' && i
              ? '<td class="nd"></td>'
              : `<td data-l="${tituloDaColuna(c, k)}" class="${tit ? 'tit' : sit ? 'sit' : Array.isArray(k) ? '' : 'k-' + k}"><div>${h}</div></td>`;
          })
          .join('')}</tr>`,
    )
    .join('')}</tbody></table>`;
}
export async function baixaPlanilha() {
  const fs = CADASTROS[estado.tela].f.filter(f => f.k);
  // As horas saem separadas, para copiar uma a uma no portal da faculdade.
  const hs = x => {
    const l = horasPorAtividade(estado.dados, x.id);
    return [['Horas cumpridas', fh(horas(x.id))], ...l.map(([a, n, conta]) => [a, fh(n) + (n && !conta ? ' (fora do total)' : '')])];
  };
  const mais = estado.tela === 'estagiarios' ? hs : () => [],
    l = daFase(linhas());
  const t = planilha([
    [...fs.map(f => f.l), ...mais({}).map(h => h[0])],
    ...l.map(x => [...fs.map(f => valorDe(estado.tela, f.k, x)), ...mais(x).map(h => h[1])]),
  ]);
  const nome = estado.tela;
  try {
    if (!estado.demo) await estado.seguranca.baixou(nome, l.length);
    await estado.downloads.save({ filename: nome + '.csv', data: t });
    if (DATADAS.includes(estado.tela) && estado.fase) toast(`A planilha traz só “${nomeFase(estado.fase)}”. Para baixar tudo, escolha “${nomeFase('')}”.`);
  } catch (_) {
    toast('Não foi possível gerar a planilha. Tente de novo.');
  }
}
