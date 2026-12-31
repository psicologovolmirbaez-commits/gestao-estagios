// Base dos testes de tela: um banco e um servidor local para cada teste, com as telas do site e o Postgres de verdade.
// O Postgres vem de rodar.sh, com a data parada em HOJE. Aqui, o navegador usa a mesma data.
import * as playwright from 'playwright';
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync, mkdirSync } from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { ligaServidor } from './servidor-local.js';

export const HOJE = '2026-12-28T12:00:00-03:00';
const AQUI = import.meta.dirname,
  SITE = process.env.SITE || path.join(AQUI, '../..');
const TIPOS = { '.js': 'text/javascript', '.html': 'text/html', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const MOTOR = process.env.MOTOR || 'chromium'; // ou "firefox", ou "webkit", o motor do Safari
const { isMobile, ...IPHONE } = playwright.devices['iPhone 13'];
const FOTOS = process.env.FOTOS; // pasta para guardar as imagens; sem ela, nenhuma é feita

export const lit = x => (x === null || x === undefined ? 'null' : "'" + (typeof x === 'object' ? JSON.stringify(x) : String(x)).replace(/'/g, "''") + "'");
const TEXTOS = ['p_cancelar', 'p_devolver', 'p_ids', 'p_datas']; // parâmetros que no banco são listas
const parametros = a =>
  Object.entries(a)
    .map(([k, v]) => `${k}=>${TEXTOS.includes(k) && Array.isArray(v) ? lit(`{${v.join(',')}}`) : lit(v)}`)
    .join(',');

// "dados" é um arquivo da pasta dados; "comServidor" liga a função "servidor" de verdade, com Drive e e-mail imitados; com o nome de outra função, liga essa.
export async function iniciar(nome, dados, { comServidor = false } = {}) {
  let servidor = null;
  const banco = 'tela_' + nome.replace(/\W/g, '_') + '_' + process.pid;
  const adm = sql => execFileSync('psql', ['-X', '-q', '-d', 'postgres', '-c', sql], { stdio: ['ignore', 'ignore', 'inherit'] });
  adm(`create database ${banco} template modelo`);
  const psql = sql => {
    const r = spawnSync('psql', ['-X', '-At', '-q', '-v', 'ON_ERROR_STOP=1', '-v', 'VERBOSITY=verbose', '-d', banco], { input: sql, encoding: 'utf8' });
    if (!r.status) return { out: r.stdout.trim() };
    const m = r.stderr.match(/ERROR:\s+(\w{5}): (.*)/);
    return { data: null, status: 400, error: { code: m?.[1], message: m?.[2] || r.stderr } };
  };
  // Quem prepara os dados não pode errar em silêncio.
  const sql = q => {
    const r = psql(q);
    if (r.error) throw new Error(r.error.message + '\n' + q.slice(0, 200));
    return r.out;
  };
  sql(readFileSync(path.join(AQUI, 'dados', dados), 'utf8'));

  const como = (email, s) => {
    const login = email
      ? { sub: '00000000-0000-0000-0000-00000000000' + (email === 'adm@x.com' ? 1 : 2), email, app_metadata: { providers: ['google'] } }
      : { role: 'service_role' };
    const r = psql(
      `begin;select set_config('request.jwt.claims',${lit(login)},true) \\g /dev/null\nset local role ${email ? 'authenticated' : 'service_role'};${s};commit;`,
    );
    return r.error ? r : { data: r.out ? JSON.parse(r.out) : null, error: null, status: 200 };
  };
  const rpc = (email, n, a) => como(email, `select to_json(${n}(${parametros(a)}))`);
  const bd = b => {
    if (b.rpc) return rpc(b.email, b.rpc, b.a);
    const onde =
        Object.entries(b.eq || {})
          .map(([k, v]) => `${k}=${lit(v)}`)
          .join(' and ') || 'true',
      versoes = (b.sel || '').includes('relatorio_versoes');
    const colunas = versoes
      ? 't.*,(select json_agg(v order by numero desc) from (select id,numero,nome,tamanho,comentario,criada_em from relatorio_versoes z where z.relatorio=t.id) v) relatorio_versoes'
      : b.sel && !b.sel.includes('(')
        ? b.sel
        : '*';
    const ordem =
      b.t === 'registros' && /\bid\b/.test(b.sel) ? 'order by id' : versoes ? 'order by enviado_em desc' : b.t === 'politicas' ? 'order by versao desc' : '';
    const r = como(b.email, `select coalesce(json_agg(x),'[]') from (select ${colunas} from ${b.t} t where ${onde} ${ordem}) x`);
    return b.um && !r.error ? { ...r, data: r.data?.[0] } : r;
  };

  const site = http.createServer(async (q, r) => {
    const pedacos = [];
    for await (const x of q) pedacos.push(x);
    const corpo = Buffer.concat(pedacos),
      json = (o, st = 200) => {
        r.writeHead(st, { 'content-type': 'application/json' });
        r.end(JSON.stringify(o));
      };
    let u = q.url.split('?')[0];
    if (u.startsWith('/functions/v1/servidor/')) {
      const x = await fetch(servidor.url + '/servidor/' + u.split('/').pop(), {
        method: 'POST',
        headers: { authorization: q.headers.authorization, 'content-type': q.headers['content-type'] },
        body: corpo,
      });
      r.writeHead(x.status, { 'content-type': x.headers.get('content-type') });
      return r.end(Buffer.from(await x.arrayBuffer()));
    }
    if (u === '/bd') return json(bd(JSON.parse(corpo)));
    if (servidor?.rotas(u, corpo, json, q)) return;
    if (u === '/') u = '/index.html';
    try {
      let f = readFileSync(u.startsWith('/vendor/') ? path.join(AQUI, 'cliente.js') : path.join(SITE, path.normalize(u)));
      // O banco dos testes fica neste endereço, e o WebKit mantém a CSP da página mesmo com "bypassCSP".
      if (u === '/index.html') f = f.toString().replace('connect-src ', "connect-src 'self' ");
      r.writeHead(200, { 'content-type': TIPOS[path.extname(u)] || 'text/plain' });
      r.end(f);
    } catch {
      r.writeHead(404);
      r.end();
    }
  });
  await new Promise(f => site.listen(0, '127.0.0.1', f));
  const url = `http://127.0.0.1:${site.address().port}`;
  if (comServidor) servidor = await ligaServidor(url, rpc, comServidor === true ? 'servidor' : comServidor);
  const b = await playwright[MOTOR].launch(MOTOR === 'chromium' ? { ignoreDefaultArgs: ['--hide-scrollbars'] } : {});

  let falhas = 0,
    feitas = 0;
  const ok = (n, c, x) => {
    feitas++;
    if (!c) falhas++;
    console.log((c ? 'ok  ' : 'FALHOU ') + n + (c || x === undefined ? '' : ' ' + JSON.stringify(x)));
  };
  const erros = [];
  // Espera as conversas com o banco terminarem, com um respiro para a tela se refazer.
  const calma = async (p, n = 250) => {
    const fim = Date.now() + 10000;
    let quieto = Date.now();
    await new Promise(f => setTimeout(f, n));
    await p.evaluate(() => 0).catch(() => {}); // só responde depois que a página termina o que estava fazendo
    while (Date.now() < fim) {
      if (p.indo.size) quieto = Date.now();
      else if (Date.now() - quieto >= 120) {
        // A última resposta chegou, mas a tela pode ainda não ter sido refeita com ela.
        const abrindo = await p
          .evaluate(
            () =>
              new Promise(f => setTimeout(() => f([...document.querySelectorAll('#v p')].some(x => /^Carregando/.test(x.innerText) && x.checkVisibility())))),
          )
          .catch(() => false);
        if (!abrindo && !p.indo.size) return;
      }
      await new Promise(f => setTimeout(f, 30));
    }
    throw new Error('A página não parou de carregar: ' + [...p.indo].map(r => r.url()).join(' '));
  };
  const contexto = async (papel, { w = 1440, h = 1000, cel = false, escala = 1, trava = false } = {}) => {
    const c = await b.newContext({
      ...(cel
        ? { ...IPHONE, defaultBrowserType: undefined, ...(MOTOR !== 'firefox' && { isMobile }) }
        : { viewport: { width: w, height: h }, deviceScaleFactor: escala, hasTouch: w < 901 }),
      locale: 'pt-BR',
      timezoneId: 'America/Sao_Paulo',
      reducedMotion: 'reduce', // a rolagem suave tirava o alvo do lugar no meio do clique
      bypassCSP: !trava,
    });
    await c.addInitScript(x => {
      try {
        window.__papel = localStorage.testePapel || x;
      } catch {
        window.__papel = x;
      }
    }, papel);
    await c.clock.install({ time: new Date(HOJE) });
    // Nada sai desta máquina: só passam as conversas com o servidor local.
    await c.route(
      x => !/^(http:\/\/127\.0\.0\.1|blob|data|about)/.test(x.href),
      r => r.abort(),
    );
    // A função "servidor" também fica neste endereço. A troca é aqui porque o WebKit não entrega os arquivos enviados a quem intercepta o pedido.
    if (servidor)
      await c.addInitScript(() => {
        const vai = window.fetch;
        window.fetch = (u, o) => vai(String(u).replace(/^https:[^?]*(?=\/functions\/v1\/servidor\/)/, ''), o);
      });
    return c;
  };
  const pagina = async c => {
    const p = await c.newPage();
    p.setDefaultTimeout(6000);
    p.indo = new Set();
    p.on('request', r => {
      if (r.url().startsWith(url) || r.url().includes('/functions/')) p.indo.add(r);
    });
    // Ao trocar de página, o que a anterior pedia deixa de contar. Até a troca, ela ainda pede, e o navegador não avisa o fim desses pedidos.
    // Mudar só o #endereço também conta como navegar: por isso, a troca só vale depois da resposta de uma página nova.
    let trocando = false;
    p.on('response', r => {
      if (r.request().isNavigationRequest()) trocando = true;
    });
    p.on('framenavigated', f => {
      if (!trocando || f !== p.mainFrame()) return;
      trocando = false;
      p.indo.clear();
    });
    for (const e of ['requestfinished', 'requestfailed']) p.on(e, r => p.indo.delete(r));
    p.on('pageerror', e => erros.push(e.message));
    return p;
  };
  // Entra como "adm" ou como o estagiário de e-mail papel@x.com, já na tela pedida.
  const abre = async (papel, tela = '', opcoes) => {
    const p = await pagina(await contexto(papel, opcoes));
    await p.goto(url + '/index.html#' + tela);
    await calma(p);
    return p;
  };
  const vai = async (p, tela) => {
    await p.evaluate(h => {
      location.hash = h;
    }, tela);
    await calma(p);
  };
  const recarrega = async p => {
    await p.reload();
    await calma(p);
  };
  const foto = async (p, n, inteira) => {
    if (FOTOS) {
      mkdirSync(FOTOS, { recursive: true });
      await p.screenshot({ path: path.join(FOTOS, `${nome}-${n}.png`), fullPage: !!inteira });
    }
  };
  const texto = (p, q = '#v') => p.evaluate(q => document.querySelector(q)?.innerText || '', q);
  const sobra = p => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  const cadastro = (c, id) => JSON.parse(sql(`select dados from registros where colecao=${lit(c)} and id=${lit(id)}`) || 'null');

  const termina = async () => {
    ok('sem erros na página', !erros.length, erros);
    await b.close();
    servidor?.para();
    site.closeAllConnections();
    site.close();
    adm(`drop database ${banco} with (force)`);
    console.log(falhas ? `${falhas} de ${feitas} falharam` : `tudo certo, ${feitas} verificações`);
    process.exitCode = falhas ? 1 : 0;
  };
  return { url, banco, psql, sql, rpc, bd, ok, erros, calma, contexto, pagina, abre, vai, recarrega, foto, texto, sobra, cadastro, servidor, termina };
}
export const celular = process.argv.includes('celular');
