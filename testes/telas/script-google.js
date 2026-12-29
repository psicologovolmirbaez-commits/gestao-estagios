// Roda o google-script/Avisos.gs de verdade, com os serviços do Google imitados, e escreve em JSON o que ele enviou.
// Uso: node script-google.js '{"url":"...","chave":"...","quota":100,"cache":{},"falhaEnvio":"email","falhaBaixa":true}'
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const o = JSON.parse(process.argv[2]),
  emails = [],
  avisos = [],
  cache = o.cache || {};
let quota = o.quota ?? 100;
const google = {
  console: { error: x => avisos.push(String(x)) },
  LockService: { getScriptLock: () => ({ tryLock: () => !o.ocupado, releaseLock() {} }) },
  CacheService: { getScriptCache: () => ({ get: k => cache[k] ?? null, put: (k, v) => (cache[k] = v) }) },
  PropertiesService: { getScriptProperties: () => ({ getProperty: () => o.chave }) },
  MailApp: {
    getRemainingDailyQuota: () => quota,
    sendEmail(m) {
      if (m.to === o.falhaEnvio) throw new Error('recusado');
      quota--;
      emails.push(m);
    },
  },
  UrlFetchApp: {
    fetch(_, p) {
      if (o.falhaBaixa && p.payload !== '{}') return { getResponseCode: () => 502, getContentText: () => '' };
      const cab = Object.entries({ 'Content-Type': p.contentType, ...p.headers }).flatMap(([k, v]) => ['-H', `${k}: ${v}`]);
      const r = execFileSync('curl', ['-s', '--noproxy', '127.0.0.1', '-X', 'POST', '-w', '\n%{http_code}', ...cab, '--data-binary', p.payload, o.url], {
        encoding: 'utf8',
      });
      const i = r.lastIndexOf('\n');
      return { getResponseCode: () => +r.slice(i + 1), getContentText: () => r.slice(0, i) };
    },
  },
};
let erro = '';
try {
  vm.runInNewContext(readFileSync(path.join(import.meta.dirname, '../../google-script/Avisos.gs'), 'utf8') + '\nenviarAvisos();', google);
} catch (e) {
  erro = e.message;
}
console.log(JSON.stringify({ emails, avisos, cache, erro }));
