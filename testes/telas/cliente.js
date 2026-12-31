// Fica no lugar da biblioteca do Supabase nos testes de tela: cada chamada vai ao Postgres local, com o papel e o login certos.
(() => {
  const P = window.__papel,
    email = P === 'adm' ? 'adm@x.com' : P + '@x.com';
  const ir = b => fetch('/bd', { method: 'POST', body: JSON.stringify({ email, ...b }) }).then(r => r.json());
  const consulta = t => {
    const o = {},
      p = { t };
    for (const m of ['order', 'range', 'limit', 'lt']) o[m] = () => o;
    o.select = c => {
      p.sel = c;
      return o;
    };
    o.eq = (c, v) => {
      (p.eq ||= {})[c] = v;
      return o;
    };
    o.single = () => {
      p.um = 1;
      return o;
    };
    o.then = (f, g) => ir(p).then(f, g);
    return o;
  };
  const saiu = () => {
    try {
      return localStorage.testeSaiu;
    } catch {
      return false;
    }
  };
  // "testeSaiu" faz as vezes do login apagado depois de desconectar.
  window.supabase = {
    createClient: () => ({
      auth: {
        getSession: async () => ({ data: { session: saiu() ? null : { user: { id: 'u' + P, email }, access_token: 'a.' + P + '.c' } } }),
        signOut: async () => {
          localStorage.testeSaiu = 1;
        },
        signInWithOAuth: async () => ({}),
      },
      rpc: (n, a) => ir({ rpc: n, a: a || {} }),
      from: consulta,
      // Os arquivos dos materiais: só anota o que foi enviado e apagado.
      storage: {
        from: () => ({
          upload: async id => {
            await window.__chegou?.(id); // o banco confere se o arquivo chegou: o teste registra lá
            (window.__enviados ??= []).push(id);
            return { data: {}, error: null };
          },
          remove: async ids => ((window.__apagados ??= []).push(...ids), { data: [], error: null }),
        }),
      },
    }),
  };
})();
