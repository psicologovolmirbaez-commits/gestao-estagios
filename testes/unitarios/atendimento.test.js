// Pedido de supervisão que venceu sem resposta.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pedidoVencido } from '../../regras/atendimento.js';

test('pedido vencido', () => {
  const s = { data: '2020-01-10', hora: '10:00', duracao: 50, situacao: 'Pedida' };
  assert.equal(pedidoVencido(s), true);
  assert.equal(pedidoVencido({ ...s, data: '2090-01-10' }), false);
  for (const situacao of ['Confirmada', 'Recusada', 'Cancelada']) assert.equal(pedidoVencido({ ...s, situacao }), false);
});
