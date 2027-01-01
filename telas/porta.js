// Login com Google e o que aparece antes de entrar: convite, aceite da política e avisos.
import { estado } from '../base/estado.js?v=86';
import { MANUAL } from '../base/manual.js?v=86';
import { rascunho } from '../base/rascunho.js?v=86';
import { sessao } from '../base/sessao.js?v=86';
import { entrou, rpc, sb, URL_BD } from '../servicos/conexao.js?v=86';
import { telasDeEntrada } from './entrada.js?v=86';

// Só se cumpre quando a pessoa entra.
let liberar;
export const entrada = new Promise(r => {
  liberar = r;
});

const G =
  '<svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.7 1.200 9.200 3.600l6.900-6.900C35.900 2.400 30.500 0 24 0 14.600 0 6.500 5.400 2.600 13.200l8 6.200C12.400 13.700 17.700 9.5 24 9.5z"/><path fill="#4285F4" d="M47 24.600c0-1.600-.2-3.100-.4-4.600H24v9h12.900c-.6 3-2.200 5.500-4.800 7.200l7.700 6C44.400 38 47 31.900 47 24.600z"/><path fill="#FBBC05" d="M10.500 28.600a14.500 14.500 0 0 1 0-9.200l-8-6.200a24 24 0 0 0 0 21.600z"/><path fill="#34A853" d="M24 48c6.500 0 11.900-2.100 15.900-5.800l-7.700-6c-2.200 1.500-4.900 2.300-8.200 2.300-6.300 0-11.600-4.200-13.500-9.900l-8 6.200C6.500 42.600 14.600 48 24 48z"/></svg>';
// O convite chega depois do # e some do endereço na hora. Só o servidor diz se ele vale.
const convite = location.hash.match(/^#convite=([0-9a-f]{64})$/)?.[1];
if (convite) {
  try {
    sessionStorage.convite = convite;
  } catch (_) {}
  history.replaceState(null, '', location.pathname + location.search);
}
// O link de um aviso por e-mail diz a tela (#agenda). Quem ainda precisa entrar volta a ela depois do login do Google.
if (/^#[a-z]+$/.test(location.hash)) {
  try {
    sessionStorage.destino = location.hash;
  } catch (_) {}
}
const voltarAoDestino = () => {
  try {
    const d = sessionStorage.destino;
    delete sessionStorage.destino;
    if (d && !location.hash) history.replaceState(null, '', d);
  } catch (_) {}
};
const token = () => {
  try {
    return convite || sessionStorage.convite || '';
  } catch (_) {
    return convite || '';
  }
};
const esquecer = () => {
  try {
    delete sessionStorage.convite;
  } catch (_) {}
};

function porta(titulo, texto, botoes) {
  let p = document.getElementById('porta');
  if (!p) {
    p = document.createElement('section');
    p.id = 'porta';
    const cena = document.getElementById('cena').cloneNode(true);
    cena.removeAttribute('id');
    cena.removeAttribute('hidden');
    cena.innerHTML = cena.innerHTML.replace(/id="g([ab])"/g, 'id="p$1"').replace(/url\(["']?#g([ab])["']?\)/g, 'url(#p$1)');
    p.append(cena, document.createElement('div'));
    document.body.append(p);
    document.getElementById('app').hidden = true;
  }
  const cx = p.lastElementChild;
  cx.className = '';
  cx.replaceChildren();
  const h = document.createElement('h1'),
    t = document.createElement('p');
  h.textContent = titulo;
  t.textContent = texto;
  cx.append(document.querySelector('.marca svg').cloneNode(true), h, t);
  for (const [rotulo, acao, google] of botoes) {
    const b = document.createElement('button');
    b.type = 'button';
    if (google) b.innerHTML = G;
    b.append(rotulo);
    b.onclick = async () => {
      b.disabled = true;
      await acao();
      b.disabled = false;
    };
    cx.append(b);
  }
}
const entrar = async () => {
  sessao.limpa();
  const { error } = await sb.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: location.origin + location.pathname, queryParams: { prompt: 'select_account' } },
  });
  if (error) telaEntrar('Não foi possível abrir o login do Google. Tente de novo.');
};
// Sem internet, ou se o servidor demorar, a sessão sai deste navegador do mesmo jeito.
const sair = async () => {
  await Promise.race([sb.auth.signOut({ scope: 'local' }).catch(() => {}), new Promise(r => setTimeout(r, 4000))]);
  try {
    delete localStorage['sb-' + new URL(URL_BD).hostname.split('.')[0] + '-auth-token'];
  } catch (_) {}
  sessao.limpa();
  location.replace(location.pathname);
};
const PAROU = 'Você foi desconectado após 1 hora de inatividade. Entre novamente para continuar.';
const sairParado = async () => {
  porta('Desconectando…', 'O sistema ficou 1 hora sem uso.', []);
  for (const d of document.querySelectorAll('dialog[open]')) d.close();
  try {
    sessionStorage.parou = 1;
  } catch (_) {}
  await sair();
};
const parou = () => {
  try {
    const p = sessionStorage.parou;
    delete sessionStorage.parou;
    return p && PAROU;
  } catch (_) {
    return '';
  }
};
const telaEntrar = msg =>
  porta(
    'Gestão de Estágios',
    msg || (token() ? 'Você recebeu um convite. Entre com a sua conta Google para fazer o cadastro.' : 'Entre com a conta Google autorizada.'),
    [['Entrar com Google', entrar, true]],
  );

async function comecar() {
  const falhou = new URLSearchParams(location.search).has('error');
  if (sessao.vencida()) return sairParado();
  const {
    data: { session },
  } = await sb.auth.getSession();
  if (/[?&](code|error)=/.test(location.search)) history.replaceState(null, '', location.pathname + location.hash);
  if (!session) return telaEntrar(falhou ? 'O login não foi concluído. Confira se escolheu a conta autorizada. Se você recebeu um convite, ele pode ter vencido: peça um novo link.' : parou());
  sessao.vigia(session.user.id, parado => (parado ? sairParado() : location.replace(location.pathname)));
  const [{ data, error }, nomes, acesso] = await Promise.all([sb.rpc('meu_papel'), sb.rpc('nomes'), sb.rpc('meu_acesso')]);
  if (error || nomes.error || acesso.error)
    return porta('Sem conexão', 'Não foi possível conferir seu acesso. Verifique a internet.', [
      ['Tentar de novo', () => location.reload()],
      ['Sair', sair],
    ]);
  Object.assign(estado, nomes.data, { acesso: acesso.data });
  const email = session.user.email,
    caixa = () => {
      porta('', '', []);
      return document.getElementById('porta').lastElementChild;
    };
  if (data === 'aguardando') {
    esquecer();
    rascunho.apaga();
    return porta('Cadastro recebido', 'Agora é só esperar a autorização de ' + estado.responsavel + '. Depois dela, entre de novo com a conta ' + email + '.', [
      ['Conferir de novo', () => location.reload()],
      ['Sair', sair],
    ]);
  }
  if (data === 'aceite') {
    const { data: p } = await sb.from('politicas').select('versao,texto').order('versao', { ascending: false }).limit(1).single();
    if (!p)
      return porta('Sem conexão', 'Não foi possível abrir a política de uso.', [
        ['Tentar de novo', () => location.reload()],
        ['Sair', sair],
      ]);
    return telasDeEntrada.aceite(
      caixa(),
      p,
      email,
      async f => {
        await rpc('politica_aceitar', { p_versao: p.versao, p_confirma: !!f.aceita, p_aceita: !!f.aceita });
        location.reload();
      },
      sair,
    );
  }
  const rasc = data === 'novo_estagio' || !data ? await rascunho.abre(token(), session.user.id) : null;
  // Quem já fez um estágio e tem outro aberto pelo administrador confere a ficha antes de entrar.
  if (data === 'novo_estagio') {
    let c;
    try {
      c = await rpc('novo_estagio_ver', {});
    } catch (x) {
      return porta('Sem conexão', x.m, [
        ['Tentar de novo', () => location.reload()],
        ['Sair', sair],
      ]);
    }
    return telasDeEntrada.cadastro(
      caixa(),
      c,
      email,
      async f => {
        const { aceita, manual, ...dados } = f;
        await rpc('novo_estagio_concluir', {
          p_dados: dados,
          p_versao: c.politica.versao,
          p_confirma: !!aceita,
          p_aceita: !!aceita,
          p_manual: manual ? MANUAL.versao : null,
        });
        rasc?.apaga();
        location.reload();
      },
      sair,
      rasc,
    );
  }
  if (!data && token()) {
    const t = token();
    let c;
    try {
      c = await rpc('convite_ver', { p_token: t });
    } catch (x) {
      return porta('Convite não aceito', x.m, [
        ['Usar outra conta', sair],
        ['Tentar de novo', () => location.reload()],
      ]);
    }
    if (!c.faculdades?.length)
      return porta('Cadastro ainda não disponível', estado.responsavel + ' precisa cadastrar as faculdades antes. Seu convite continua valendo.', [
        ['Tentar de novo', () => location.reload()],
        ['Sair', sair],
      ]);
    return telasDeEntrada.cadastro(
      caixa(),
      c,
      email,
      async f => {
        const { aceita, manual, ...dados } = f;
        await rpc('convite_concluir', {
          p_token: t,
          p_dados: dados,
          p_versao: c.politica.versao,
          p_confirma: !!aceita,
          p_aceita: !!aceita,
          p_manual: manual ? MANUAL.versao : null,
        });
        rasc?.apaga();
        esquecer();
        location.reload();
      },
      sair,
      rasc,
    );
  }
  if (data) esquecer();
  if (!data) return porta('Acesso não liberado', 'A conta ' + session.user.email + ' não tem acesso a este sistema.', [['Usar outra conta', sair]]);
  voltarAoDestino();
  entrou(data);
  document.getElementById('porta')?.remove();
  document.getElementById('app').hidden = false;
  const b = document.createElement('button');
  b.id = 'sairConta';
  b.title = 'Desconectar ' + session.user.email;
  b.onclick = sair;
  b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 4H5v16h5M9.5 12H20M16 8l4 4-4 4"/></svg><span>Desconectar</span>';
  document.getElementById('pe').append(b);
  liberar();
}

comecar().catch(() => telaEntrar());
