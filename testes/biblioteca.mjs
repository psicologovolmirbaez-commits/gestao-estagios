// Biblioteca do Supabase: a versão de testes/package.json vale também para a cópia em vendor/, que o site usa, e para a função do servidor.
// O Dependabot só muda o package.json. Precisa de "npm ci" na pasta testes.
// node testes/biblioteca.mjs atualizar   copia a versão nova e acerta index.html e a função; depois, trocar o número com versao.mjs
// node testes/biblioteca.mjs             só confere
import { readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const RAIZ = path.join(import.meta.dirname, '..'),
  PACOTE = path.join(import.meta.dirname, 'node_modules/@supabase/supabase-js'),
  FUNCAO = 'supabase/functions/servidor/index.ts';
const le = f => readFileSync(path.join(RAIZ, f), 'utf8');
const pedida = JSON.parse(le('testes/package.json')).devDependencies['@supabase/supabase-js'],
  { version } = JSON.parse(readFileSync(path.join(PACOTE, 'package.json'), 'utf8'));
if (pedida !== version) throw new Error(`Instalada a ${version}, pedida a ${pedida}: rode "npm ci" na pasta testes`);

const copia = `vendor/supabase-${version}.js`,
  original = readFileSync(path.join(PACOTE, 'dist/umd/supabase.js'), 'utf8');
const certo = {
  'index.html': le('index.html').replace(/vendor\/supabase-[\d.]+\.js/g, copia),
  [FUNCAO]: le(FUNCAO).replace(/npm:@supabase\/supabase-js@[\d.]+/g, `npm:@supabase/supabase-js@${version}`),
};
const arquivos = () => readdirSync(path.join(RAIZ, 'vendor')).filter(f => f.startsWith('supabase-'));

if (process.argv[2] === 'atualizar') {
  for (const f of arquivos()) renameSync(path.join(RAIZ, 'vendor', f), path.join(RAIZ, copia));
  writeFileSync(path.join(RAIZ, copia), original);
  for (const [f, t] of Object.entries(certo)) writeFileSync(path.join(RAIZ, f), t);
}
const erros = [];
if (arquivos().join() !== path.basename(copia) || le(copia) !== original) erros.push(`vendor/ não tem só a cópia da versão ${version}`);
for (const [f, t] of Object.entries(certo)) if (le(f) !== t || !t.includes(version)) erros.push(f + ' usa outra versão');
if (erros.length) {
  console.log(erros.join('\n'), '\nPara acertar: node testes/biblioteca.mjs atualizar');
  process.exitCode = 1;
} else console.log(`Biblioteca do Supabase ${version} no site e na função do servidor`);
