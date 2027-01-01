// O que as telas que falam com o servidor já leram. Nas outras, os dados chegam sozinhos e ficam em estado.dados.
import { esc } from '../base/dom.js?v=86';

export const lido = {
  sistema: null, // os serviços do servidor
  relatorios: null,
  horas: null, // os registros do próprio estagiário
  dados: null, // "Meus dados"
  cumpridas: undefined,
  semana: null, // a semana aberta na agenda do estagiário
  tipo: '', // o tipo de estágio dele
  convites: null,
  politica: undefined,
  ligada: false, // a entrada dos estagiários
  erro: '',
};
// O que aparece enquanto a tela não tem o que mostrar.
export const espera = pronto => (lido.erro ? `<p class="err" role="alert">${esc(lido.erro)}</p>` : pronto ? '' : '<p>Carregando…</p>');
