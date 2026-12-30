// Única porta entre o site e o Google Drive do Volmir.
// Confere o login e a permissão no banco e só então fala com o script do Google.
// Segredos (painel do Supabase > Edge Functions > Secrets): SCRIPT_URL e SCRIPT_CHAVE. Nunca neste arquivo.
import { createClient } from 'npm:@supabase/supabase-js@2.120.0';
import { decodeBase64, encodeBase64 } from 'jsr:@std/encoding@1/base64';

const SITE = 'https://psicologovolmirbaez-commits.github.io';
const LIMITE = 10 * 1024 * 1024;
const CORS = {
  'Access-Control-Allow-Origin': SITE,
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Vary': 'Origin',
};
class Aviso extends Error {
  constructor(msg: string, public status = 400) { super(msg); }
}
const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
const chaveDe = (novas: string, antiga: string) => {
  try { const v = JSON.parse(Deno.env.get(novas) ?? '')?.default; if (v) return v as string; } catch { /* usa a antiga */ }
  return Deno.env.get(antiga) ?? '';
};
const url = Deno.env.get('SUPABASE_URL')!;
const semSessao = { auth: { persistSession: false, autoRefreshToken: false } };
const servico = createClient(url, chaveDe('SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY'), semSessao);

// Falha que ninguém resolve na tela: fica no Histórico e vira e-mail, só com o tipo e a hora. Se nem isso der, resta o registro do Supabase.
const falhou = async (tipo: 'drive' | 'email' | 'servidor') => {
  const { error } = await servico.rpc('falha_registrar', { p_tipo: tipo });
  if (error) console.error('falha_registrar', error.message);
};

async function script(pedido: Record<string, unknown>) {
  const endereco = Deno.env.get('SCRIPT_URL'), chave = Deno.env.get('SCRIPT_CHAVE');
  if (!endereco || !chave) throw new Aviso('O Google Drive ainda não foi ligado ao sistema.', 503);
  const r = await fetch(endereco, { method: 'POST', body: JSON.stringify({ ...pedido, chave }), signal: AbortSignal.timeout(100_000) }).catch((e) => { console.error(e); return null; });
  const d = await r?.json().catch(() => null);
  if (!d?.ok) { console.error('script', pedido.acao, r?.status, d?.erro); await falhou(pedido.acao === 'email' ? 'email' : 'drive'); throw new Aviso('O Google Drive não respondeu. Tente de novo em alguns minutos.', 502); }
  return d;
}

// Lê o envio aos poucos e para assim que passar do limite, mesmo que o tamanho informado seja falso ou não venha.
async function formulario(req: Request) {
  const partes: Uint8Array<ArrayBuffer>[] = [];
  let total = 0;
  try {
    for await (const p of req.body ?? []) {
      total += p.length;
      if (total > LIMITE + 100_000) throw new Aviso('O arquivo passa de 10 MB.', 413);
      partes.push(p);
    }
  } catch (e) { throw e instanceof Aviso ? e : new Aviso('O envio foi interrompido. Tente de novo.'); }
  return await new Response(new Blob(partes), { headers: { 'Content-Type': req.headers.get('Content-Type') ?? '' } }).formData()
    .catch(() => { throw new Aviso('Pedido inválido.'); });
}

// O conteúdo manda, não a extensão nem o tipo que o navegador informou.
function reconhecer(b: Uint8Array, nome: string): [string, string] {
  const comeca = (...x: number[]) => x.every((v, i) => b[i] === v);
  const ext = nome.toLowerCase().split('.').pop();
  if (ext === 'pdf' && comeca(0x25, 0x50, 0x44, 0x46, 0x2d)) return ['pdf', 'application/pdf'];
  if (ext === 'doc') throw new Aviso('O formato .doc é antigo e não é aceito. Salve como .docx ou PDF e envie de novo.');
  if ((ext === 'docx' || ext === 'odt') && comeca(0x50, 0x4b, 0x03, 0x04)) {
    // Os dois são ZIP, e o nome de cada parte fica legível. O .odt começa pelo próprio tipo, sem compactar.
    const t = new TextDecoder('latin1').decode(b), odt = 'application/vnd.oasis.opendocument.text';
    const certo = ext === 'docx' ? t.includes('word/document.xml') : t.startsWith('mimetype' + odt, 30) && t.includes('content.xml');
    if (certo && /vbaProject\.bin|(Basic|Scripts)\/[^/]+\/./.test(t)) throw new Aviso('O arquivo tem macros. Salve como PDF e envie de novo.');
    if (certo) return ext === 'odt' ? ['odt', odt] : ['docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'];
  }
  throw new Aviso('O arquivo não é um PDF, .docx ou .odt válido.');
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  try {
    if (req.method !== 'POST') throw new Aviso('Pedido inválido.', 405);
    const login = req.headers.get('Authorization') ?? '';
    if (!/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/.test(login)) throw new Aviso('Entre de novo no sistema.', 401);
    if (Number(req.headers.get('Content-Length') ?? 0) > LIMITE + 100_000) throw new Aviso('O arquivo passa de 10 MB.', 413);
    // Toda permissão é decidida pelo banco, com o login de quem pediu.
    const pessoa = createClient(url, chaveDe('SUPABASE_PUBLISHABLE_KEYS', 'SUPABASE_ANON_KEY'), { ...semSessao, global: { headers: { Authorization: login } } });
    const chamar = async (funcao: string, dados: Record<string, unknown>) => {
      const { data, error, status } = await pessoa.rpc(funcao, dados);
      if (error) {
        if (error.code === 'P0001') throw new Aviso(error.message);
        if (status === 429) throw new Aviso('Muitas ações em pouco tempo. Aguarde um minuto e tente de novo.', 429);
        if (status === 401) throw new Aviso('Entre de novo no sistema.', 401);
        console.error(funcao, error.code, error.message);
        // Dado fora do formato e falta de permissão são recusas, não falhas.
        if (status !== 403 && !/^(22|23)/.test(error.code ?? '')) await falhou('servidor');
        throw new Aviso('Não foi possível concluir. Confira os dados e tente de novo.', status === 403 ? 403 : 400);
      }
      if (data?.erro) throw new Aviso(data.erro, 429);
      return data;
    };
    const interno = async (funcao: string, dados: Record<string, unknown>) => {
      const { data, error } = await servico.rpc(funcao, dados);
      if (error) throw error;
      return data;
    };
    const soAdm = async () => {
      if (await chamar('meu_papel', {}) !== 'adm') throw new Aviso('Só o administrador pode fazer isso.', 403);
    };
    const acao = new URL(req.url).pathname.split('/').pop();

    if (acao === 'enviar') {
      // A permissão vem antes do arquivo: sem ela, nada é recebido. O banco confere tudo de novo ao reservar o envio.
      if (await chamar('meu_papel', {}) !== 'estagiario') throw new Aviso('Só estagiários com acesso liberado podem enviar relatórios.', 403);
      const f = await formulario(req), arq = f.get('arquivo');
      if (!(arq instanceof File) || !arq.size) throw new Aviso('Escolha um arquivo.');
      if (arq.size > LIMITE) throw new Aviso('O arquivo passa de 10 MB.', 413);
      const bytes = new Uint8Array(await arq.arrayBuffer()), [ext, mime] = reconhecer(bytes, arq.name);
      const t = (k: string) => String(f.get(k) ?? '');
      const lugar = await chamar('relatorio_reservar', {
        p_relatorio: t('relatorio') || null, p_tipo: t('tipo'), p_titulo: t('titulo'), p_periodo: t('periodo'),
        p_sem_pacientes: t('sem_pacientes') === 'sim', p_ext: ext, p_mime: mime, p_tamanho: arq.size,
      });
      let drive = '';
      try {
        drive = (await script({ acao: 'guardar', caminho: lugar.caminho, nome: lugar.nome, mime, dados: encodeBase64(bytes) })).id;
        if (!await interno('relatorio_confirmar', { p_versao: lugar.versao, p_drive: drive })) throw new Aviso('Este relatório não aceita uma nova versão agora.');
      } catch (e) {
        await interno('relatorio_desistir', { p_versao: lugar.versao }).catch(() => {});
        if (drive) await script({ acao: 'lixeira', ids: [drive] }).catch(() => {});
        throw e;
      }
      return json({ ok: true });
    }

    const corpo = await req.json().catch(() => null) ?? {};
    if (acao === 'abrir') {
      if (!/^[0-9a-f-]{36}$/.test(corpo.versao ?? '')) throw new Aviso('Arquivo não disponível.', 404);
      await chamar('arquivo_autorizar', { p_versao: corpo.versao });
      const a = await interno('arquivo_local', { p_versao: corpo.versao });
      if (!a) throw new Aviso('Arquivo não disponível.', 404);
      const d = await script({ acao: 'ler', id: a.drive });
      return new Response(decodeBase64(d.dados), { headers: { ...CORS, 'Content-Type': a.mime, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
    }
    if (acao === 'convidar') { // cria (ou refaz) o convite e manda o link por e-mail
      const c = corpo.id ? await chamar('convite_reenviar', { p_id: corpo.id })
        : await chamar('convite_criar', { p_email: corpo.email });
      if (!c.email) throw new Aviso('Informe o e-mail do estagiário.');
      const link = `${SITE}/gestao-estagios/#convite=${c.token}`;
      try { await script({ acao: 'email', para: c.email, link }); }
      catch (e) { console.error(e); return json({ ok: true, enviado: false, link }); }
      return json({ ok: true, enviado: true, link });
    }
    if (acao === 'excluir') {
      await soAdm();
      const { data: { user } } = await servico.auth.getUser(login.slice(7));
      if (!user?.email) throw new Aviso('Entre de novo no sistema.', 401);
      const ids = await interno('relatorio_apagar', { p_id: corpo.id, p_quem: user.email });
      let arquivos = true;
      if (ids.length) await script({ acao: 'lixeira', ids }).catch(() => { arquivos = false; });
      return json({ ok: true, arquivos });
    }
    if (acao === 'situacao') { await soAdm(); await script({ acao: 'situacao' }); return json({ ok: true }); }
    throw new Aviso('Pedido inválido.', 404);
  } catch (e) {
    if (e instanceof Aviso) return json({ erro: e.message }, e.status);
    console.error(e);
    await falhou('servidor');
    return json({ erro: 'Não foi possível concluir. Tente de novo em alguns minutos.' }, 500);
  }
});
