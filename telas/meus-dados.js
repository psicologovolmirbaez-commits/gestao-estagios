// "Meus dados", do estagiário.
import { dataBr } from '../base/datas.js?v=85';
import { $, esc, toast } from '../base/dom.js?v=85';
import { estado } from '../base/estado.js?v=85';
import { CAMPOS_DA_PESSOA, CAMPOS_FICHA } from '../regras/campos.js?v=85';
import { pontua } from '../regras/numeros.js?v=85';
import { fh } from '../regras/tempo.js?v=85';
import { telasDeEntrada } from './entrada.js?v=85';
import { espera, lido } from './lido.js?v=85';
import { blocoExclusao } from './pedido-exclusao.js?v=85';

const ROTULO = Object.fromEntries(CAMPOS_FICHA.filter(f => f.k).map(f => [f.k, f]));
// Quem já saiu só vê: o cadastro ficou como estava no encerramento.
const soVer = d => {
  const bloco = (t, l) => {
    const h = l
      .filter(x => x[1])
      .map(([a, b]) => `<div><dt>${a}</dt><dd>${esc(b)}</dd></div>`)
      .join('');
    return h ? `<section class="ficha"><h2>${t}</h2><dl>${h}</dl></section>` : '';
  };
  const campos = l => l.map(k => [ROTULO[k].l, ROTULO[k].n ? pontua(ROTULO[k].n, d[k] || '') : ROTULO[k].t === 'date' ? dataBr(d[k]) : d[k]]);
  return `<div class="md">${bloco('Estágio', [
    ...campos(['faculdade', 'semestre', 'modalidade', 'tipo', 'clinica', 'inicio']),
    ['Término', dataBr(d.encerrado)],
    ['Carga horária total', d.meta && fh(+d.meta)],
  ])}${bloco('Dados pessoais', campos(CAMPOS_DA_PESSOA.filter(k => !k.startsWith('urg'))))}${bloco('Contato de emergência', campos(CAMPOS_DA_PESSOA.filter(k => k.startsWith('urg'))))}</div>`;
};
// Se o administrador corrigiu algo com a página aberta, nada é gravado: o que o aluno não tinha mexido recebe a correção, e o que ele digitou continua.
async function salvaContato(d, f) {
  try {
    d.versao = await lido.sistema.meusDadosSalvar(f, d.versao);
  } catch (x) {
    const n = await lido.sistema.meusDados().catch(() => null);
    if (!n || n.versao === d.versao) throw x;
    const mudou = Object.keys(f).filter(k => (n[k] || '') !== (d[k] || '')),
      novos = Object.fromEntries(mudou.filter(k => f[k] === (d[k] || '')).map(k => [k, n[k]]));
    d.versao = n.versao;
    for (const k of mudou) d[k] = n[k];
    if (!mudou.length) return salvaContato(d, f);
    throw {
      m: `${estado.responsavel} mudou ${mudou.map(k => ROTULO[k].l.toLowerCase()).join(', ')} enquanto esta página estava aberta. Nada foi salvo ainda. Confira e salve de novo.`,
      novos,
    };
  }
}
// O formulário fica em entrada.js.
export function telaDados() {
  const p = espera(lido.dados);
  if (p) return p;
  const d = lido.dados;
  if (estado.acesso) return soVer(d);
  // O formulário só pode ser montado depois que a página recebe a caixa dele.
  queueMicrotask(() => {
    const cx = $('md');
    if (cx && !cx.firstChild)
      telasDeEntrada.meusDados(
        cx,
        d,
        [
          ['Nome', d.nome],
          ['E-mail de acesso', d.email],
          ['Data de nascimento', dataBr(d.nascimento)],
          ['Instituição de ensino', d.faculdade],
          ['Semestre', d.semestre],
          ['Modalidade do curso', d.modalidade],
          ['Tipo de estágio', d.tipo],
          ['Clínica', d.clinica],
        ],
        async f => {
          await salvaContato(d, f);
          Object.assign(d, f);
          toast('Dados salvos.');
        },
        async t => {
          const r = await lido.sistema.meuTempoSalvar(t);
          toast('Datas e horas salvas.');
          return r;
        },
        async p => {
          await lido.sistema.minhaPreferenciaSalvar(p);
          Object.assign(d, p);
          toast('Preferência salva.');
        },
        lido.cumpridas,
      );
    if (cx && !$('mexc')) cx.firstElementChild.insertAdjacentHTML('beforeend', blocoExclusao(d.pediuExclusao));
  });
  return '<div id="md"></div>';
}
