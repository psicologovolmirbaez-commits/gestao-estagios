// O que espera uma ação do administrador, em uma linha no calendário. Cada item leva à tela em que se resolve.
import { daClinica } from '../base/cadastros.js?v=86';
import { estado } from '../base/estado.js?v=86';
import { lembreteDaCopia } from '../regras/copia.js?v=86';
import { fichasPorConferir, pedidosDeExclusao } from './ficha-tempo.js?v=86';
import { lido } from './lido.js?v=86';
import { grupo } from './pecas-relatorio.js?v=86';
import { pedidos } from './supervisao.js?v=86';

export function paraResolver() {
  const naClinica = new Set(daClinica('estagiarios').map(e => e.id)),
    // Um relatório de ficha excluída não tem clínica: aparece só com as duas.
    relatorios = estado.demo ? [] : grupo(lido.relatorios || [], 'avaliar').filter(r => !estado.clinica || naClinica.has(r.estagiario));
  const itens = [
    ['supervisoes', pedidos().length, n => (n === 1 ? '1 supervisão' : n + ' supervisões')],
    ['relatorios', relatorios.length, n => (n === 1 ? '1 relatório' : n + ' relatórios')],
    ['estagiarios', fichasPorConferir().length, n => `Horas de ${n === 1 ? '1 estagiário' : n + ' estagiários'}`],
    ['convites', daClinica('estagiarios').filter(e => e.status === 'Aguardando autorização').length, n => (n === 1 ? '1 cadastro' : n + ' cadastros')],
    ['estagiarios', pedidosDeExclusao().length, n => (n === 1 ? '1 pedido de exclusão' : n + ' pedidos de exclusão')],
    ['historico', estado.demo ? '' : lembreteDaCopia(estado.ultimaCopia), t => t],
  ].filter(i => i[1]);
  return itens.length
    ? `<div class="cfg pend" role="group" aria-label="Para resolver"><b>Para resolver</b>${itens.map(([tela, n, texto]) => `<button class="link" data-ir="${tela}">${texto(n)}</button>`).join('')}</div>`
    : '';
}
