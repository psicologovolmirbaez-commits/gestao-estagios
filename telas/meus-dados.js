// "Meus dados", do estagiário.
import { dataBr } from '../base/datas.js?v=76';
import { $, esc, toast } from '../base/dom.js?v=76';
import { estado } from '../base/estado.js?v=76';
import { CAMPOS_DA_PESSOA, CAMPOS_FICHA } from '../regras/campos.js?v=76';
import { pontua } from '../regras/numeros.js?v=76';
import { fh } from '../regras/tempo.js?v=76';
import { telasDeEntrada } from './entrada.js?v=76';
import { espera, lido } from './lido.js?v=76';
import { blocoExclusao } from './pedido-exclusao.js?v=76';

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
          await lido.sistema.meusDadosSalvar(f);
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
