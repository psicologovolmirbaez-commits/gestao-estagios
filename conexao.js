if (window.top !== window.self) throw new Error('Este site não abre dentro de outra página.');
// Login com Google e acesso aos dados no Supabase.
// A chave abaixo é pública por natureza: quem protege os dados são as regras em supabase/estrutura.sql.
(() => {
  const URL_BD = 'https://tjcirvjfzwlqaqbmzobw.supabase.co';
  const CHAVE = 'sb_publishable_l0R_edmeEVGAjha0tbGl9Q_0wj5lK8Y';
  const sb = window.supabase.createClient(URL_BD, CHAVE, { auth: { flowType: 'pkce' } });
  const G = '<svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.7 1.200 9.200 3.600l6.900-6.900C35.900 2.400 30.500 0 24 0 14.600 0 6.500 5.400 2.600 13.200l8 6.200C12.400 13.700 17.700 9.5 24 9.5z"/><path fill="#4285F4" d="M47 24.600c0-1.600-.2-3.100-.4-4.600H24v9h12.900c-.6 3-2.200 5.500-4.800 7.200l7.700 6C44.400 38 47 31.900 47 24.600z"/><path fill="#FBBC05" d="M10.500 28.600a14.500 14.500 0 0 1 0-9.200l-8-6.200a24 24 0 0 0 0 21.600z"/><path fill="#34A853" d="M24 48c6.500 0 11.900-2.100 15.900-5.800l-7.700-6c-2.200 1.500-4.900 2.300-8.200 2.300-6.300 0-11.600-4.200-13.500-9.900l-8 6.200C6.500 42.600 14.600 48 24 48z"/></svg>';
  // O convite chega depois do # e some do endereço na hora. Só o servidor diz se ele vale.
  const convite = location.hash.match(/^#convite=([0-9a-f]{64})$/)?.[1];
  if (convite) { try { sessionStorage.convite = convite; } catch (_) {} history.replaceState(null, '', location.pathname + location.search); }
  const token = () => { try { return convite || sessionStorage.convite || ''; } catch (_) { return convite || ''; } };
  const esquecer = () => { try { delete sessionStorage.convite; } catch (_) {} };
  let papel = null, liberar;
  window.entrada = new Promise(r => { liberar = r; });

  function porta(titulo, texto, botoes) {
    let p = document.getElementById('porta');
    if (!p) {
      p = document.createElement('section');
      p.id = 'porta';
      const cena = document.getElementById('cena').cloneNode(true);
      cena.removeAttribute('id'); cena.removeAttribute('hidden');
      cena.innerHTML = cena.innerHTML.replace(/id="g([ab])"/g, 'id="p$1"').replace(/url\(["']?#g([ab])["']?\)/g, 'url(#p$1)');
      p.append(cena, document.createElement('div'));
      document.body.append(p);
      document.getElementById('app').hidden = true;
    }
    const cx = p.lastElementChild; cx.className = '';
    cx.replaceChildren();
    const h = document.createElement('h1'), t = document.createElement('p');
    h.textContent = titulo; t.textContent = texto;
    cx.append(document.querySelector('.marca svg').cloneNode(true), h, t);
    for (const [rotulo, acao, google] of botoes) {
      const b = document.createElement('button');
      b.type = 'button';
      if (google) b.innerHTML = G;
      b.append(rotulo);
      b.onclick = async () => { b.disabled = true; await acao(); b.disabled = false; };
      cx.append(b);
    }
  }
  const entrar = async () => {
    sessao.limpa();
    const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname, queryParams: { prompt: 'select_account' } } });
    if (error) telaEntrar('Não foi possível abrir o login do Google. Tente de novo.');
  };
  // Sem internet, ou se o servidor demorar, a sessão sai deste navegador do mesmo jeito.
  const sair = async () => {
    await Promise.race([sb.auth.signOut({ scope: 'local' }).catch(() => {}), new Promise(r => setTimeout(r, 4000))]);
    try { delete localStorage['sb-' + new URL(URL_BD).hostname.split('.')[0] + '-auth-token']; } catch (_) {}
    sessao.limpa();
    location.replace(location.pathname);
  };
  const PAROU = 'Você ficou 1 hora sem usar o sistema e foi desconectado por segurança. Entre de novo para continuar.';
  const sairParado = async () => {
    porta('Desconectando…', 'O sistema ficou 1 hora sem uso.', []);
    for (const d of document.querySelectorAll('dialog[open]')) d.close();
    try { sessionStorage.parou = 1; } catch (_) {}
    await sair();
  };
  const parou = () => { try { const p = sessionStorage.parou; delete sessionStorage.parou; return p && PAROU; } catch (_) { return ''; } };
  const telaEntrar = msg => porta('Gestão de Estágios', msg || (token() ? 'Você recebeu um convite. Entre com a sua conta Google para fazer o cadastro.' : 'Entre com a conta Google autorizada.'), [['Entrar com Google', entrar, true]]);

  // Chamadas ao banco e ao servidor. O texto do erro só aparece quando foi escrito para a pessoa.
  const PADRAO = 'Não foi possível concluir. Verifique a internet e tente de novo.';
  async function rpc(nome, dados) {
    const { data, error, status } = await sb.rpc(nome, dados);
    if (error) throw { m: error.code === 'P0001' || status === 429 ? error.message : PADRAO };
    if (data?.erro) throw { m: data.erro };
    return data;
  }
  async function servidor(acao, corpo) {
    const { data: { session } } = await sb.auth.getSession();
    if (!session) throw { m: 'Sua sessão terminou. Entre de novo.' };
    const form = corpo instanceof FormData;
    const r = await fetch(URL_BD + '/functions/v1/servidor/' + acao, {
      method: 'POST', body: form ? corpo : JSON.stringify(corpo),
      headers: { Authorization: 'Bearer ' + session.access_token, apikey: CHAVE, ...(form ? {} : { 'Content-Type': 'application/json' }) },
    }).catch(() => { throw { m: PADRAO }; });
    if (!r.ok) throw { m: (await r.json().catch(() => null))?.erro || PADRAO };
    return acao === 'abrir' ? r.blob() : r.json();
  }
  const ler = async q => { const { data, error } = await q; if (error) throw { m: PADRAO }; return data; };
  const linkDe = c => ({ link: location.origin + location.pathname + '#convite=' + c.token });
  const sistema = {
    relatorios: () => ler(sb.from('relatorios').select('*,relatorio_versoes(id,numero,nome,tamanho,comentario,criada_em)').order('enviado_em', { ascending: false }).order('numero', { referencedTable: 'relatorio_versoes', ascending: false })),
    enviar: f => servidor('enviar', f),
    abrir: versao => servidor('abrir', { versao }),
    avaliar: (p_id, p_situacao, p_nota, p_comentario) => rpc('relatorio_avaliar', { p_id, p_situacao, p_nota, p_comentario }),
    excluir: id => servidor('excluir', { id }),
    convites: () => ler(sb.from('convites').select('id,email,criado_em,expira_em,concluido_em,cancelado_em').order('criado_em', { ascending: false }).limit(200)),
    convite: async () => linkDe(await rpc('convite_criar', { p_email: null })),
    refazer: async id => linkDe(await rpc('convite_reenviar', { p_id: id })),
    convidar: o => servidor('convidar', o),
    cancelar: id => rpc('convite_cancelar', { p_id: id }),
    politica: async () => (await ler(sb.from('politicas').select('versao,texto,publicada_em').order('versao', { ascending: false }).limit(1)))[0] || null,
    publicar: p_texto => rpc('politica_publicar', { p_texto }),
    colegas: (p_id, p_colegas) => rpc('relatorio_colegas', { p_id, p_colegas }),
    supHorarios: (p_de, p_online) => rpc('supervisao_horarios', { p_de, p_online }),
    supPedir: o => rpc('supervisao_pedir', { p_data: o.data, p_hora: o.hora, p_online: o.forma === 'On-line', p_obs: o.obs }),
    supCancelar: p_id => rpc('supervisao_cancelar', { p_id }),
    supRegra: async () => (await ler(sb.from('registros').select('dados').eq('colecao', 'config').eq('id', 'supervisao')))[0]?.dados,
    supRegraSalvar: dados => ler(sb.from('registros').upsert({ colecao: 'config', id: 'supervisao', dados, atualizado_em: new Date().toISOString() })),
    semana: p_inicio => rpc('minha_semana', { p_inicio }),
    horas: () => rpc('minhas_horas', {}),
    horasSalvar: o => rpc('horas_salvar', { p_id: o.id || null, p_data: o.data, p_minutos: o.horas * 60 + +o.minutos, p_atividade: o.atividade, p_obs: o.obs }),
    horasExcluir: id => rpc('horas_excluir', { p_id: id }),
    entradaLigada: () => rpc('entrada_ligada', {}),
    entrada: p_ligada => rpc('entrada_mudar', { p_ligada }),
  };

  async function comecar() {
    const falhou = new URLSearchParams(location.search).has('error');
    if (sessao.vencida()) return sairParado();
    const { data: { session } } = await sb.auth.getSession();
    if (/[?&](code|error)=/.test(location.search)) history.replaceState(null, '', location.pathname + location.hash);
    if (!session) return telaEntrar(falhou ? 'O login não foi concluído. Confira se escolheu a conta autorizada e tente de novo.' : parou());
    sessao.vigia(session.user.id, parado => parado ? sairParado() : location.replace(location.pathname));
    const { data, error } = await sb.rpc('meu_papel');
    if (error) return porta('Sem conexão', 'Não foi possível conferir seu acesso. Verifique a internet.', [['Tentar de novo', () => location.reload()], ['Sair', sair]]);
    const email = session.user.email, caixa = () => { porta('', '', []); return document.getElementById('porta').lastElementChild; };
    if (data === 'aguardando') { esquecer(); return porta('Cadastro recebido', 'Agora é só esperar a autorização de Volmir Baez. Depois dela, entre de novo com a conta ' + email + '.', [['Conferir de novo', () => location.reload()], ['Sair', sair]]); }
    if (data === 'aceite') {
      const { data: p } = await sb.from('politicas').select('versao,texto').order('versao', { ascending: false }).limit(1).single();
      if (!p) return porta('Sem conexão', 'Não foi possível abrir a política de uso.', [['Tentar de novo', () => location.reload()], ['Sair', sair]]);
      return telasDeEntrada.aceite(caixa(), p, email, async f => { await rpc('politica_aceitar', { p_versao: p.versao, p_confirma: !!f.aceita, p_aceita: !!f.aceita }); location.reload(); }, sair);
    }
    if (!data && token()) {
      const t = token();
      let c;
      try { c = await rpc('convite_ver', { p_token: t }); }
      catch (x) { return porta('Convite não aceito', x.m, [['Usar outra conta', sair], ['Tentar de novo', () => location.reload()]]); }
      if (!c.faculdades?.length) return porta('Cadastro ainda não disponível', 'Volmir Baez precisa cadastrar as faculdades antes. Seu convite continua valendo.', [['Tentar de novo', () => location.reload()], ['Sair', sair]]);
      return telasDeEntrada.cadastro(caixa(), c, email, async f => {
        const { aceita, manual, ...dados } = f;
        await rpc('convite_concluir', { p_token: t, p_dados: dados, p_versao: c.politica.versao, p_confirma: !!aceita, p_aceita: !!aceita, p_manual: manual ? MANUAL.versao : null });
        esquecer(); location.reload();
      }, sair);
    }
    if (data) esquecer();
    if (!data) return porta('Acesso não liberado', 'A conta ' + session.user.email + ' não tem acesso a este sistema.', [['Usar outra conta', sair]]);
    papel = data;
    document.getElementById('porta')?.remove();
    document.getElementById('app').hidden = false;
    const b = document.createElement('button');
    b.id = 'sairConta'; b.title = 'Desconectar ' + session.user.email; b.onclick = sair;
    b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 4H5v16h5M9.5 12H20M16 8l4 4-4 4"/></svg><span>Desconectar</span>';
    document.getElementById('pe').append(b);
    liberar();
  }

  // Dados: cada cadastro é uma linha (coleção, id, dados).
  const cache = {}, versoes = {}, ouvintes = {}; // versoes: o "atualizado_em" de cada linha, para o banco notar que ela mudou em outro aparelho
  const foto = (id, dados) => ({ id, exists: dados !== undefined, data: () => dados });
  const avisar = c => (ouvintes[c] || []).forEach(o => o());
  async function carregar(c) {
    const linhas = {}, vs = {};
    for (let de = 0; ; de += 1000) {
      const { data, error } = await sb.from('registros').select('id,dados,atualizado_em').eq('colecao', c).order('id').range(de, de + 999);
      if (error) throw error;
      for (const l of data) { linhas[l.id] = l.dados; vs[l.id] = l.atualizado_em; }
      if (data.length < 1000) break;
    }
    cache[c] = linhas; versoes[c] = vs; avisar(c);
  }
  function ouvir(c, fn, erro) { (ouvintes[c] ||= []).push(fn); carregar(c).catch(e => erro?.(e)); }
  const ok = ({ error }) => { if (error) throw /registros_email_unico/.test(error.message) ? { m: 'Já existe uma ficha com este e-mail.' } : error; };
  const db = {
    collection: c => ({ onSnapshot: (fn, erro) => ouvir(c, () => fn({ docs: Object.entries(cache[c]).map(([i, d]) => foto(i, d)), metadata: { fromCache: false } }), erro) }),
    doc: caminho => {
      const [c, id] = caminho.split('/');
      return {
        onSnapshot: (fn, erro) => ouvir(c, () => fn(foto(id, cache[c][id])), erro),
        set: async dados => {
          ok(await sb.from('registros').upsert({ colecao: c, id, dados, atualizado_em: new Date().toISOString() }));
          if (cache[c]) { cache[c][id] = dados; avisar(c); }
        },
        delete: async () => {
          ok(await sb.from('registros').delete().eq('colecao', c).eq('id', id));
          if (cache[c]) { delete cache[c][id]; delete versoes[c][id]; avisar(c); }
        },
      };
    },
  };
  // Serviços da agenda: a tela manda os dados e o banco decide, conferindo as regras de novo (supabase/21_servicos_agenda.sql).
  // Quando ele recusa, a lista é buscada de novo, porque a recusa costuma ser sinal de tela desatualizada.
  async function servico(c, id, nome, dados) {
    try {
      const r = await rpc(nome, { p_id: id, ...dados });
      if (cache[c]) { cache[c][id] = r.dados; versoes[c][id] = r.versao; avisar(c); }
    } catch (e) { if (cache[c]) carregar(c).catch(() => {}); throw e; }
  }
  const agenda = {
    versao: (c, id) => versoes[c]?.[id] || null,
    atendimentos: (id, p_dados, p_versao) => servico('atendimentos', id, 'atendimento_salvar', { p_dados, p_versao }),
    supervisoes: (id, p_dados, p_versao) => servico('supervisoes', id, 'supervisao_salvar', { p_dados, p_versao }),
    situacao: (id, p_situacao) => servico('atendimentos', id, 'atendimento_situacao', { p_situacao }),
    responder: (id, p_situacao, p_resposta) => servico('supervisoes', id, 'supervisao_responder', { p_situacao, p_resposta }),
  };
  // Histórico de alterações e cópia de segurança (só o administrador passa pelas regras do banco).
  const seguranca = {
    historico: async antesDe => {
      let q = sb.from('historico').select('id,quando,quem,acao,colecao,registro,antes,depois').order('id', { ascending: false }).limit(50);
      if (antesDe) q = q.lt('id', antesDe);
      const { data, error } = await q;
      if (error) throw error;
      return data;
    },
    copia: async () => {
      const todos = [];
      for (let de = 0; ; de += 1000) {
        const { data, error } = await sb.from('registros').select('colecao,id,dados').order('colecao').order('id').range(de, de + 999);
        if (error) throw error;
        todos.push(...data);
        if (data.length < 1000) return todos;
      }
    },
    // O que fica fora de "registros", só para consulta. Não inclui os códigos dos convites nem os endereços no Drive, que o banco não entrega ao site.
    complemento: async () => {
      const tudo = async (tabela, colunas, ordem = 'id') => {
        const l = [];
        for (let de = 0; ; de += 1000) {
          const { data, error } = await sb.from(tabela).select(colunas).order(ordem).range(de, de + 999);
          if (error) throw error;
          l.push(...data);
          if (data.length < 1000) return l;
        }
      };
      const [relatorios, convites, aceites, politicas, historico] = await Promise.all([
        tudo('relatorios', '*,relatorio_versoes(id,numero,nome,mime,tamanho,comentario,criada_em)'),
        tudo('convites', 'id,email,estagiario,clinica,tipo,grupo,criado_em,expira_em,concluido_em,cancelado_em'),
        tudo('aceites', '*'), tudo('politicas', '*', 'versao'), tudo('historico', '*')]);
      return { relatorios, convites, aceites, politicas, historico };
    },
    restaurar: async lista => {
      for (let i = 0; i < lista.length; i += 200) {
        const agora = new Date().toISOString();
        ok(await sb.from('registros').upsert(lista.slice(i, i + 200).map(({ colecao, id, dados }) => ({ colecao, id, dados, atualizado_em: agora }))));
      }
      await Promise.all(Object.keys(ouvintes).map(carregar));
    },
  };
  // Ao voltar para a aba, busca o que mudou em outro aparelho.
  let ultima = Date.now();
  document.addEventListener('visibilitychange', () => {
    if (document.hidden || !papel || Date.now() - ultima < 30000 || document.getElementById('dlg').open) return;
    ultima = Date.now();
    for (const c of Object.keys(ouvintes)) carregar(c).catch(() => {});
  });

  // Arquivos: ficam em uma área privada e abrem por endereço temporário.
  const balde = () => sb.storage.from('materiais');
  const assets = {
    upload: async f => { const id = crypto.randomUUID(); ok(await balde().upload(id, f, { contentType: f.type })); return { id }; },
    delete: async id => { ok(await balde().remove([id])); },
  };
  const assinar = async id => { const { data, error } = await balde().createSignedUrl(id, 3600); if (error) throw error; return data.signedUrl; };
  document.addEventListener('click', async e => {
    const a = e.target.closest('a[data-arq]');
    if (!a) return;
    e.preventDefault();
    const aba = window.open('about:blank', '_blank');
    if (aba) aba.opener = null;
    try { const u = await assinar(a.dataset.arq); if (aba) aba.location.replace(u); else location.href = u; }
    catch (_) { aba?.close(); a.textContent = 'Arquivo indisponível'; }
  });
  new MutationObserver(() => {
    for (const v of document.querySelectorAll('video[data-arq]:not([src])')) {
      if (v.dataset.indo) continue;
      v.dataset.indo = 1;
      assinar(v.dataset.arq).then(u => { v.src = u; }).catch(() => {});
    }
  }).observe(document.getElementById('v'), { childList: true, subtree: true });

  const downloads = { save: async ({ filename, data, tipo }) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([data], { type: (tipo || 'text/csv') + ';charset=utf-8' }));
    a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  } };
  const user = { canEdit: async () => papel === 'adm' };
  window.conexao = { use: async n => ({ db, user, downloads, assets: papel === 'adm' ? assets : null, seguranca: papel === 'adm' ? seguranca : null, agenda: papel === 'adm' ? agenda : null, sistema })[n] || null };
  comecar().catch(() => telaEntrar());
})();
