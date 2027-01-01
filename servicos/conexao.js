// Acesso aos dados no Supabase.
// A chave abaixo é pública por natureza: quem protege os dados são as regras em supabase/14_permissoes.sql.
import { criarServicos } from './gestao.js?v=86';

if (window.top !== window.self) throw new Error('Este site não abre dentro de outra página.');
export const URL_BD = 'https://tjcirvjfzwlqaqbmzobw.supabase.co';
const CHAVE = 'sb_publishable_l0R_edmeEVGAjha0tbGl9Q_0wj5lK8Y';
// Quem entrou: "adm" ou "estagiario". A tela de entrada (telas/porta.js) informa depois do login.
let papel = null;
export const entrou = p => {
  papel = p;
};
export const sb = window.supabase.createClient(URL_BD, CHAVE, { auth: { flowType: 'pkce' } });
// Chamadas ao banco e ao servidor. O texto do erro só aparece quando foi escrito para a pessoa.
const PADRAO = 'Não foi possível concluir. Verifique a internet e tente de novo.';
export async function rpc(nome, dados) {
  const { data, error, status } = await sb.rpc(nome, dados);
  if (error) throw { m: error.code === 'P0001' || status === 429 ? error.message : PADRAO };
  if (data?.erro) throw { m: data.erro };
  return data;
}
async function servidor(acao, corpo) {
  const {
    data: { session },
  } = await sb.auth.getSession();
  if (!session) throw { m: 'Sua sessão terminou. Entre de novo.' };
  const form = corpo instanceof FormData;
  const r = await fetch(URL_BD + '/functions/v1/servidor/' + acao, {
    method: 'POST',
    body: form ? corpo : JSON.stringify(corpo),
    headers: { Authorization: 'Bearer ' + session.access_token, apikey: CHAVE, ...(form ? {} : { 'Content-Type': 'application/json' }) },
  }).catch(() => {
    throw { m: PADRAO };
  });
  if (!r.ok) throw { m: (await r.json().catch(() => null))?.erro || PADRAO };
  return acao === 'abrir' ? r.blob() : r.json();
}
const ler = async q => {
  const { data, error } = await q;
  if (error) throw { m: PADRAO };
  return data;
};
const linkDe = c => ({ link: location.origin + location.pathname + '#convite=' + c.token });
const sistema = {
  relatorios: () =>
    ler(
      sb
        .from('relatorios')
        .select('*,relatorio_versoes(id,numero,nome,tamanho,comentario,criada_em)')
        .order('enviado_em', { ascending: false })
        .order('numero', { referencedTable: 'relatorio_versoes', ascending: false }),
    ),
  enviar: f => servidor('enviar', f),
  abrir: versao => servidor('abrir', { versao }),
  avaliar: (p_id, p_versao, p_situacao, p_nota, p_comentario, p_avaliado) =>
    rpc('relatorio_avaliar', { p_id, p_versao, p_situacao, p_nota, p_comentario, p_avaliado }),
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
  supCancelar: (p_id, p_versao) => rpc('supervisao_cancelar', { p_id, p_versao }),
  supRegra: async () => (await ler(sb.from('registros').select('dados,atualizado_em').eq('colecao', 'config').eq('id', 'supervisao')))[0],
  supRegraSalvar: (p_dados, p_versao) => rpc('supervisao_regra_salvar', { p_dados, p_versao }),
  semana: p_inicio => rpc('minha_semana', { p_inicio }),
  horas: () => rpc('minhas_horas', {}),
  horasSalvar: o => rpc('horas_salvar', { p_id: o.id || null, p_data: o.data, p_minutos: o.horas * 60 + +o.minutos, p_atividade: o.atividade, p_obs: o.obs }),
  horasExcluir: id => rpc('horas_excluir', { p_id: id }),
  meusDados: () => rpc('meus_dados', {}),
  meusDadosSalvar: (p_dados, p_versao) => rpc('meus_dados_salvar', { p_dados, p_versao }),
  meuTempoSalvar: p_dados => rpc('meu_tempo_salvar', { p_dados }),
  minhaPreferenciaSalvar: p_dados => rpc('minha_preferencia_salvar', { p_dados }),
  exclusaoPedir: () => rpc('exclusao_pedir', {}),
  exclusaoDesistir: () => rpc('exclusao_desistir', {}),
  entradaLigada: () => rpc('entrada_ligada', {}),
  entrada: p_ligada => rpc('entrada_mudar', { p_ligada }),
};

// Dados: cada cadastro é uma linha (coleção, id, dados).
const cache = {},
  versoes = {},
  ouvintes = {}; // versoes: o "atualizado_em" de cada linha, para o banco notar que ela mudou em outro aparelho
const foto = (id, dados) => ({ id, exists: dados !== undefined, data: () => dados });
const avisar = c => (ouvintes[c] || []).forEach(o => o());
async function buscar(c) {
  const l = [];
  for (let de = 0; ; de += 1000) {
    const { data, error } = await sb
      .from('registros')
      .select('id,dados,atualizado_em')
      .eq('colecao', c)
      .order('id')
      .range(de, de + 999);
    if (error) throw error;
    l.push(...data);
    if (data.length < 1000) return l;
  }
}
// As telas mostram cada estágio com os dados da pessoa. É a mesma junção de privado.fichas no banco, inclusive na versão.
async function buscarFichas() {
  const [estagios, pessoas, pedidos, acessos] = await Promise.all([
      buscar('estagiarios'),
      buscar('pessoas'),
      ler(sb.from('pedidos_exclusao').select('estagiario,quando')),
      ler(sb.from('acessos').select('estagiario,ate')),
    ]),
    de = new Map(pessoas.map(p => [p.id, p])),
    pediu = new Map(pedidos.map(p => [p.estagiario, p.quando])),
    acesso = new Map(acessos.map(a => [a.estagiario, a.ate]));
  // Um estágio incluído entre as duas leituras fica para a próxima.
  return estagios
    .filter(e => de.has(e.dados.pessoa))
    .map(e => {
      const p = de.get(e.dados.pessoa);
      return {
        id: e.id,
        dados: { ...p.dados, ...e.dados, pediuExclusao: pediu.get(e.id), acesso: acesso.get(e.id) },
        atualizado_em: Date.parse(p.atualizado_em) > Date.parse(e.atualizado_em) ? p.atualizado_em : e.atualizado_em,
      };
    });
}
const mexeu = {}; // quantas gravações desta aba cada cadastro já teve
async function carregar(c) {
  const linhas = {},
    vs = {},
    n = mexeu[c],
    lidas = await (c === 'estagiarios' ? buscarFichas() : buscar(c));
  // O que esta aba gravou durante a leitura pode não estar nela.
  if (n !== mexeu[c]) return carregar(c);
  for (const l of lidas) {
    linhas[l.id] = l.dados;
    vs[l.id] = l.atualizado_em;
  }
  cache[c] = linhas;
  versoes[c] = vs;
  avisar(c);
}
function ouvir(c, fn, erro) {
  (ouvintes[c] ||= []).push(fn);
  carregar(c).catch(e => erro?.(e));
}
const ok = ({ error }) => {
  if (error) throw error;
};
const db = {
  collection: c => ({
    onSnapshot: (fn, erro) => ouvir(c, () => fn({ docs: Object.entries(cache[c]).map(([i, d]) => foto(i, d)), metadata: { fromCache: false } }), erro),
  }),
};
// A tela só lê a tabela. Toda gravação passa pelos serviços do banco (gestao.js).
const servicos = criarServicos({
  rpc,
  dados: {
    versao: (c, id) => versoes[c]?.[id] || null,
    guardar: (c, id, r) => {
      mexeu[c] = (mexeu[c] || 0) + 1;
      if (cache[c]) {
        // O pedido de exclusão e o prazo de acesso não fazem parte da ficha: um vale até o estágio ser encerrado, o outro, depois.
        const { pediuExclusao, acesso } = cache[c][id] || {},
          junto = r.dados.status === 'Ativo' ? { pediuExclusao } : { acesso };
        cache[c][id] = c === 'estagiarios' ? { ...r.dados, ...junto } : r.dados;
        versoes[c][id] = r.versao;
        avisar(c);
      }
    },
    tirar: (c, id) => {
      mexeu[c] = (mexeu[c] || 0) + 1;
      if (cache[c]) {
        delete cache[c][id];
        delete versoes[c][id];
        avisar(c);
      }
    },
    recarregar: (cs = Object.keys(ouvintes)) => Promise.all(cs.filter(c => cache[c]).map(carregar)),
  },
});
// Histórico de alterações e cópia de segurança (só o administrador passa pelas regras do banco).
const seguranca = {
  historico: p => rpc('historico_buscar', p),
  baixou: (p_tipo, p_linhas) => rpc('download_registrar', { p_tipo, p_linhas }),
  ultimaCopia: () => rpc('copia_ultima', {}),
  copia: async () => {
    const todos = [];
    for (let de = 0; ; de += 1000) {
      const { data, error } = await sb
        .from('registros')
        .select('colecao,id,dados')
        .order('colecao')
        .order('id')
        .range(de, de + 999);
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
        const { data, error } = await sb
          .from(tabela)
          .select(colunas)
          .order(ordem)
          .range(de, de + 999);
        if (error) throw error;
        l.push(...data);
        if (data.length < 1000) return l;
      }
    };
    const [relatorios, convites, aceites, politicas, historico] = await Promise.all([
      tudo('relatorios', '*,relatorio_versoes(id,numero,nome,mime,tamanho,comentario,criada_em)'),
      tudo('convites', 'id,email,estagiario,criado_em,expira_em,concluido_em,cancelado_em'),
      tudo('aceites', '*'),
      tudo('politicas', '*', 'versao'),
      tudo('historico', '*'),
    ]);
    return { relatorios, convites, aceites, politicas, historico };
  },
};
// Arquivos: ficam em uma área privada e abrem por endereço temporário.
const balde = () => sb.storage.from('materiais');
const assets = {
  upload: async f => {
    const id = crypto.randomUUID();
    ok(await balde().upload(id, f, { contentType: f.type }));
    return { id };
  },
  delete: async id => {
    ok(await balde().remove([id]));
  },
};
const assinar = async id => {
  const { data, error } = await balde().createSignedUrl(id, 3600);
  if (error) throw error;
  return data.signedUrl;
};
document.addEventListener('click', async e => {
  const a = e.target.closest('a[data-arq]');
  if (!a) return;
  e.preventDefault();
  const aba = window.open('about:blank', '_blank');
  if (aba) aba.opener = null;
  try {
    const u = await assinar(a.dataset.arq);
    if (aba) aba.location.replace(u);
    else location.href = u;
  } catch (_) {
    aba?.close();
    a.textContent = 'Arquivo indisponível';
  }
});
new MutationObserver(() => {
  for (const v of document.querySelectorAll('video[data-arq]:not([src])')) {
    if (v.dataset.indo) continue;
    v.dataset.indo = 1;
    assinar(v.dataset.arq)
      .then(u => {
        v.src = u;
      })
      .catch(() => {});
  }
}).observe(document.getElementById('v'), { childList: true, subtree: true });

const downloads = {
  save: async ({ filename, data, tipo }) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([data], { type: (tipo || 'text/csv') + ';charset=utf-8' }));
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  },
};
const user = { canEdit: async () => papel === 'adm' };
// O que cada tela pede à conexão. Antes de a pessoa entrar, só o que não depende do papel dela.
const use = async n =>
  ({
    db,
    user,
    downloads,
    assets: papel === 'adm' ? assets : null,
    seguranca: papel === 'adm' ? seguranca : null,
    servicos: papel === 'adm' ? servicos : null,
    sistema,
    atualiza: () => Object.keys(ouvintes).forEach(c => carregar(c).catch(() => {})),
  })[n] || null;
export const conexao = { use };
