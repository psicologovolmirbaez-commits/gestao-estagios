// Versão dos arquivos do site. O navegador guarda os arquivos por alguns minutos: com o mesmo número em todos, ele nunca mistura os de versões diferentes.
// node testes/versao.mjs 65   põe o número novo em index.html e em cada import, e refaz a lista de módulos do index.html
// node testes/versao.mjs      só confere
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const RAIZ = path.join(import.meta.dirname, '..'),
  novo = process.argv[2];
const arquivos = [
  'app.js',
  ...['base', 'regras', 'servicos', 'telas'].flatMap(p =>
    readdirSync(path.join(RAIZ, p), { recursive: true })
      .filter(f => f.endsWith('.js'))
      .map(f => path.join(p, f)),
  ),
].sort();
const le = f => readFileSync(path.join(RAIZ, f), 'utf8');
const atual = le('index.html').match(/src="app\.js\?v=(\d+)"/)[1],
  v = novo || atual;
if (!/^\d+$/.test(v)) throw new Error('Use um número: node testes/versao.mjs 65');

const IMPORT = /(from|import) '(\.[^'?]*)(\?v=\d+)?'/g;
const certo = {};
// Só entram na lista os módulos a que o app.js chega.
const usados = new Set();
const segue = f => {
  if (usados.has(f)) return;
  usados.add(f);
  for (const m of le(f).matchAll(IMPORT)) segue(path.join(path.dirname(f), m[2]));
};
segue('app.js');
for (const f of arquivos) certo[f] = le(f).replace(IMPORT, (_, a, b) => `${a} '${b}?v=${v}'`);
certo['index.html'] = le('index.html')
  .replace(/((?:src|href)="[^"]+\.js)\?v=\d+"/g, `$1?v=${v}"`)
  .replace(
    /(<!-- módulos: [^>]*-->)[\s\S]*?(<!-- fim dos módulos -->)/,
    (_, a, b) =>
      `${a}\n${[...usados]
        .sort()
        .map(f => `<link rel="modulepreload" href="${f}?v=${v}">\n`)
        .join('')}${b}`,
  );

const erros = [];
for (const [f, t] of Object.entries(certo)) {
  if (t === le(f)) continue;
  if (novo) writeFileSync(path.join(RAIZ, f), t);
  else erros.push(f + ' está com outra versão ou falta na lista de módulos');
}
for (const f of arquivos) if (!usados.has(f) && f !== path.join('base', 'inicio.js')) erros.push(f + ' não é usado por nenhum arquivo');
if (erros.length) {
  console.log(erros.join('\n'), '\nPara acertar: node testes/versao.mjs ' + v);
  process.exitCode = 1;
} else console.log(`Versão ${v} em ${usados.size} módulos`);
