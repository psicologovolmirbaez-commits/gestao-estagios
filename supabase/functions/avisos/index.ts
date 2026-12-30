// Fila dos avisos por e-mail. Quem pede é o script do Google, com a chave secreta que ele já usa para falar com o servidor.
// O script não tem login, por isso esta função é publicada com "Verify JWT" desligado: sem a chave certa, nada é entregue.
// Segredo (painel do Supabase > Edge Functions > Secrets): SCRIPT_CHAVE. Nunca neste arquivo.
const chaveDe = (novas: string, antiga: string) => {
  try { const v = JSON.parse(Deno.env.get(novas) ?? '')?.default; if (v) return v as string; } catch { /* usa a antiga */ }
  return Deno.env.get(antiga) ?? '';
};
const servico = chaveDe('SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY');
const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

// Compara resumos, para o tempo de resposta não dar pistas da chave.
async function confere(dada: string) {
  const certa = Deno.env.get('SCRIPT_CHAVE') ?? '';
  if (certa.length < 32) return false;
  const r = async (s: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
  const [a, b] = await Promise.all([r(dada), r(certa)]);
  return a.reduce((d, x, i) => d | (x ^ b[i]), 0) === 0;
}
async function banco(funcao: string, dados: Record<string, unknown>) {
  const r = await fetch(Deno.env.get('SUPABASE_URL') + '/rest/v1/rpc/' + funcao, {
    method: 'POST', body: JSON.stringify(dados), headers: { apikey: servico, Authorization: 'Bearer ' + servico, 'Content-Type': 'application/json' },
  });
  if (!r.ok) throw new Error(funcao + ' ' + r.status);
  return r;
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') return json({ erro: 'Pedido inválido.' }, 405);
  if (!await confere(req.headers.get('X-Script-Chave') ?? '')) return json({ erro: 'Pedido recusado.' }, 403);
  const { enviados } = await req.json().catch(() => null) ?? {};
  try {
    // Com "enviados", tira esses avisos da fila. Sem, entrega os que estão esperando.
    if (enviados === undefined) return json(await (await banco('avisos_pegar', {})).json());
    if (!Array.isArray(enviados) || enviados.length > 1000 || !enviados.every(Number.isSafeInteger)) return json({ erro: 'Pedido inválido.' }, 400);
    await banco('avisos_enviados', { p_ids: enviados });
    return json({ ok: true });
  } catch (e) {
    console.error(e);
    await banco('falha_registrar', { p_tipo: 'email' }).catch(console.error); // fica no Histórico
    return json({ erro: 'Não foi possível ler os avisos.' }, 502);
  }
});
