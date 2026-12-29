// Organização do código: quem pode usar quem, e comentários que citam funções do banco.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

const RAIZ = path.join(import.meta.dirname, '../..');
const PASTAS = ['regras', 'base', 'servicos', 'telas'];
const arquivos = ['app.js', ...PASTAS.flatMap(p => readdirSync(path.join(RAIZ, p), { recursive: true }).map(f => path.join(p, f)))].filter(f =>
  f.endsWith('.js'),
);
const le = f => readFileSync(path.join(RAIZ, f), 'utf8');
const usa = Object.fromEntries(arquivos.map(f => [f, [...le(f).matchAll(/from '(\.[^'?]+)/g)].map(m => path.join(path.dirname(f), m[1]))]));

test('regras não conhecem a tela nem o servidor', () => {
  for (const f of arquivos.filter(f => f.startsWith('regras'))) {
    for (const d of usa[f]) assert.ok(d.startsWith('regras'), `${f} usa ${d}`);
    assert.doesNotMatch(le(f).replace(/\/\/.*$/gm, ''), /\b(document|window|localStorage|fetch)\b/, f);
  }
});
test('base não usa servicos nem telas, e ninguém usa o app.js', () => {
  for (const f of arquivos)
    for (const d of usa[f]) {
      if (f.startsWith('base')) assert.ok(/^(base|regras)/.test(d), `${f} usa ${d}`);
      if (f.startsWith('servicos')) assert.ok(!d.startsWith('telas'), `${f} usa ${d}`);
      assert.notEqual(d, 'app.js', f);
    }
});
test('nenhuma volta entre os arquivos', () => {
  const visto = new Set();
  const segue = (f, caminho) => {
    assert.ok(!caminho.includes(f), [...caminho, f].join(' > '));
    if (visto.has(f)) return;
    for (const d of usa[f]) segue(d, [...caminho, f]);
    visto.add(f);
  };
  arquivos.forEach(f => segue(f, []));
});
test('o nome do psicólogo não fica escrito no código', () => {
  const pasta = path.join(RAIZ, 'supabase');
  const textos = [
    ...arquivos.filter(f => f !== path.join('base', 'politica.js')).map(f => [f, le(f)]), // a política é um texto assinado, com versão própria
    ...readdirSync(pasta)
      .filter(f => f.endsWith('.sql'))
      .map(f => [f, readFileSync(path.join(pasta, f), 'utf8')]),
  ];
  for (const [f, t] of textos) assert.doesNotMatch(t, /\bvolmir\b/i, f);
});
test('as funções do banco citadas no código existem', () => {
  const pasta = path.join(RAIZ, 'supabase'),
    sql = readdirSync(pasta, { recursive: true })
      .filter(f => f.endsWith('.sql'))
      .map(f => readFileSync(path.join(pasta, f), 'utf8'))
      .join('\n');
  const existe = new Set([...sql.matchAll(/create (?:or replace )?(?:function|view)\s+((?:public|privado)\.\w+)/gi)].map(m => m[1].toLowerCase()));
  for (const f of arquivos) for (const [, n] of le(f).matchAll(/\b((?:public|privado)\.[a-z_]\w+)/g)) assert.ok(existe.has(n), `${f} cita ${n}`);
});
