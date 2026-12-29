// Toda gravação do administrador passa por aqui: vai para os serviços do banco ou, no exemplo, só muda a memória.
import { branco } from '../base/cadastros.js?v=67';
import { toast } from '../base/dom.js?v=67';
import { bloqueado, estado, pinta } from '../base/estado.js?v=67';
import { situacao } from '../regras/atendimento.js?v=67';

export const gravaNoExemplo = (c, id, b) => {
  estado.dados[c] = [...estado.dados[c].filter(y => y.id !== id), ...(b ? [{ ...branco(c), ...(c === 'estagiarios' && { pessoa: id }), ...b, id }] : [])];
  pinta();
};
export const servico = () => {
  if (bloqueado() || !estado.servicos) throw 0;
  return estado.servicos;
};
export async function salva(c, id, x, versao = null) {
  const { id: _, ...b } = x;
  return estado.demo
    ? gravaNoExemplo(c, id, b)
    : c === 'estagiarios'
      ? servico().salvarEstagiario(
          id,
          b,
          versao,
          estado.dados.estagiarios.some(e => e.id !== id && e.pessoa === b.pessoa),
        )
      : servico().salvar(c, id, b, versao);
}
// Excluir um paciente desmarca o que ele ainda tem pela frente. Realizados e faltas ficam, porque contam nas horas e no histórico.
export const aDesmarcar = id => estado.dados.atendimentos.filter(a => a.paciente === id && situacao(a) === 'Agendado').map(a => ({ ...a }));
// Desfaz uma exclusão e avisa o que não coube mais na agenda.
export async function desfeita(desfaz) {
  try {
    const k = (await desfaz())?.sem_horario;
    if (k)
      toast(
        `Exclusão desfeita. ${k === 1 ? '1 compromisso não voltou, porque o horário foi ocupado' : k + ' compromissos não voltaram, porque os horários foram ocupados'}.`,
      );
  } catch (e) {
    toast(e?.m || FALHA);
  }
}
// Devolve quantos atendimentos foram cancelados e a função que desfaz a exclusão.
export async function exclui(c, id, base, versao, saida) {
  if (!estado.demo) {
    const r = await servico().excluir(c, id, versao, saida);
    return [r.cancelados, () => servico().desfazer(c, id)];
  }
  const desm = c === 'pacientes' ? aDesmarcar(id) : [],
    volta = l => l.forEach(a => gravaNoExemplo('atendimentos', a.id, a));
  volta(desm.map(a => ({ ...a, situacao: 'Cancelado' })));
  gravaNoExemplo(c, id);
  return [
    desm.length,
    async () => {
      gravaNoExemplo(c, id, base);
      volta(desm);
    },
  ];
}
export const FALHA = 'Não foi possível salvar. Verifique a conexão e tente de novo.';
