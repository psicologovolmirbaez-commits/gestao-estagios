// "Meus dados", do estagiário.
import { dataBr } from '../base/datas.js?v=75';
import { $, toast } from '../base/dom.js?v=75';
import { telasDeEntrada } from './entrada.js?v=75';
import { espera, lido } from './lido.js?v=75';
import { blocoExclusao } from './pedido-exclusao.js?v=75';

// O formulário fica em entrada.js.
export function telaDados() {
  const p = espera(lido.dados);
  if (p) return p;
  const d = lido.dados;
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
