// Uma função do Supabase ("servidor" ou "avisos") de verdade, rodando no Deno, com o Google Drive e o e-mail imitados na memória.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';

const AQUI = import.meta.dirname;
const DENO = process.env.DENO || [path.join(AQUI, '../node_modules/.bin/deno')].find(existsSync) || 'deno';
export const CHAVE = 'z'.repeat(64);
const portaLivre = () =>
  new Promise(f => {
    const s = net.createServer().listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => f(port));
    });
  });

export async function ligaServidor(site, rpc, funcao = 'servidor') {
  const porta = await portaLivre(),
    pasta = mkdtempSync(path.join(os.tmpdir(), 'servidor-')),
    arquivo = path.join(pasta, 'servidor.ts');
  const codigo = readFileSync(path.join(AQUI, '../../supabase/functions', funcao, 'index.ts'), 'utf8');
  writeFileSync(arquivo, codigo.replace('Deno.serve(async', `Deno.serve({ port: ${porta}, hostname: '127.0.0.1' }, async`));
  const env = {
    ...process.env,
    SUPABASE_URL: site,
    SUPABASE_ANON_KEY: 'x',
    SUPABASE_SERVICE_ROLE_KEY: 'y',
    SCRIPT_URL: site + '/script',
    SCRIPT_CHAVE: CHAVE,
    NO_PROXY: '127.0.0.1',
    no_proxy: '127.0.0.1',
    DENO_NO_UPDATE_CHECK: '1',
  };
  const filho = spawn(DENO, ['run', '-A', arquivo], { env, stdio: ['ignore', 'pipe', 'pipe'] });
  let saida = '';
  for (const x of [filho.stdout, filho.stderr]) x.on('data', d => (saida += d));
  filho.on('error', e => (saida += e.message));
  const local = {
    url: `http://127.0.0.1:${porta}`,
    drive: {},
    emails: [],
    fora: false, // o Google fora do ar
    // O que a função pede ao script do Google e ao banco. O login vem no meio do token: a.<papel>.c
    rotas(u, corpo, json, q) {
      if (u === '/script') {
        const a = JSON.parse(corpo);
        if (local.fora) return (json({ ok: false, erro: 'fora' }), true);
        if (a.acao === 'guardar') {
          const id = 'drive_' + (Object.keys(local.drive).length + 1000000);
          local.drive[id] = a.dados;
          return (json({ ok: true, id }), true);
        }
        if (a.acao === 'ler') return (json({ ok: true, dados: local.drive[a.id] }), true);
        if (a.acao === 'email') local.emails.push(a);
        if (a.acao === 'lixeira') a.ids.forEach(i => delete local.drive[i]);
        return (json({ ok: true }), true);
      }
      if (!u.startsWith('/rest/v1/rpc/')) return false;
      const papel = (q.headers.authorization || '').replace('Bearer ', '').split('.')[1];
      const r = rpc(papel ? papel + '@x.com' : null, u.split('/').pop(), JSON.parse(corpo.toString() || '{}'));
      if (r.error) json(r.error, r.error.code === '42501' ? 403 : 400);
      else json(r.data);
      return true;
    },
    para() {
      filho.kill();
      rmSync(pasta, { recursive: true, force: true });
    },
  };
  const fim = Date.now() + 60000;
  while (
    !(await fetch(local.url).then(
      () => 1,
      () => 0,
    ))
  ) {
    if (filho.exitCode !== null || Date.now() > fim) throw new Error('A função "' + funcao + '" não ligou: ' + saida);
    await new Promise(f => setTimeout(f, 200));
  }
  return local;
}
