// Por quanto tempo os dados ficam guardados.
import { situacao } from './atendimento.js?v=85';

// Cinco anos depois da data, como no banco: 29 de fevereiro vira 28. Vazio quando a data não serve.
export const cincoAnos = d => (/^20\d\d-\d\d-\d\d$/.test(d) ? `${+d.slice(0, 4) + 5}${d.slice(4)}`.replace('-02-29', '-02-28') : '');
// Os do paciente: cinco anos depois do último atendimento realizado ou com falta. Sem nenhum, conta do início do tratamento.
// Mudou aqui, mude também privado.guarda_do_paciente no banco.
export const guardaDoPaciente = (atendimentos, id, inicio) =>
  cincoAnos(
    atendimentos
      .filter(a => a.paciente === id && ['Realizado', 'Faltou'].includes(situacao(a)))
      .map(a => a.data)
      .concat(inicio || '')
      .sort()
      .at(-1),
  );
