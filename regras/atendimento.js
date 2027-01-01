// Situação do atendimento e da supervisão.
import { EXCECOES } from './opcoes.js?v=86';

// O atendimento vira "Realizado" sozinho quando o horário termina, no fuso de São Paulo. Só as exceções são marcadas à mão.
// Mudou aqui, mude também privado.situacao_atendimento no banco.
const passou = (a, minutos) => {
  const f = new Date(a.data + 'T' + a.hora + 'Z').getTime() + minutos * 6e4;
  return !!f && new Date(f).toISOString().slice(0, 16).replace('T', ' ') <= new Date().toLocaleString('sv-SE', { timeZone: 'America/Sao_Paulo' }).slice(0, 16);
};
export const situacao = a => (EXCECOES.includes(a.situacao) ? a.situacao : passou(a, +a.duracao || 0) ? 'Realizado' : 'Agendado');
// "Faltou" só a partir da hora marcada. Mudou aqui, mude também privado.conferir_falta no banco.
export const opcoesDeSituacao = a => [situacao({ ...a, situacao: '' }), ...EXCECOES.filter(s => s !== 'Faltou' || passou(a, 0))];
export const supervisaoVale = s => ['Pedida', 'Confirmada'].includes(s.situacao);
// O pedido que ficou sem resposta até o horário passar.
export const pedidoVencido = s => s.situacao === 'Pedida' && situacao({ ...s, situacao: '' }) === 'Realizado';
// A supervisão pedida pelo estagiário se recusa ou se cancela, nunca se exclui. O código dela começa com "s"; o que esta tela cria começa com "i".
// Mudou aqui, mude também privado.pedida_pelo_estagiario no banco.
export const pedidaPeloAluno = id => /^s[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id);
