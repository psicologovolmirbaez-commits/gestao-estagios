// Começa o sistema depois da entrada e leva cada clique à ação dele.
import { fecha } from './base/dialogo.js?v=84';
import { $, toast } from './base/dom.js?v=84';
import { alvo, bloqueado, estado, pinta } from './base/estado.js?v=84';
import { menuCel, pintaRecolhe, pintaTema, recolheMenu, trocaTema } from './base/menu.js?v=84';
import { anda } from './base/paginas.js?v=84';
import { CLINICAS } from './regras/opcoes.js?v=84';
import { conexao } from './servicos/conexao.js?v=84';
import { formAcesso } from './telas/acesso.js?v=84';
import { abreApagaDados, abreApagaDeVez, abreApagaPaciente } from './telas/apagar.js?v=84';
import { areas } from './telas/areas.js?v=84';
import { diasAbertos } from './telas/calendario.js?v=84';
import { cliqueDeConferencia, formCorrige } from './telas/conferencia.js?v=84';
import { baixaCopia, leCopia, restauraCopia } from './telas/copia.js?v=84';
import { mantemEmDia } from './telas/atualiza.js?v=84';
import { incluiSugestoes } from './telas/estudos.js?v=84';
import { exemplo } from './telas/exemplo.js?v=84';
import { abreFicha, mudaSit } from './telas/ficha.js?v=84';
import { abreFormulario, excluiAberto, troca } from './telas/formulario.js?v=84';
import { historico } from './telas/historico.js?v=84';
import { baixaPlanilha } from './telas/lista.js?v=84';
import { formNovoEstagio } from './telas/novo-estagio.js?v=84';
import { pintaTudo } from './telas/pintura.js?v=84';
import { entrada } from './telas/porta.js?v=84';
import { abreReabre } from './telas/reabrir.js?v=84';
import { rota } from './telas/rota.js?v=84';
import { abreSaida, saida } from './telas/saida.js?v=84';
import { pintaTopo } from './telas/topo.js?v=84';
import { formTransf } from './telas/transferencia.js?v=84';

// Clicar em qualquer ponto da linha de uma tabela aciona o botão dela. Links e botões da linha seguem com a própria ação.
document.addEventListener('click', async e => {
  let b = e.target.closest('button,a,summary,label,select,tr.abre,.est,[data-novodia]');
  if (b?.matches('tr.abre')) b = getSelection().toString() ? null : b.querySelector('.link');
  if (!b || b.matches('a,summary,label,select,.est')) return;
  const d = b.dataset;
  if (await areas.clique(b)) return;
  if (d.tema) trocaTema(d.tema);
  else if (b.id === 'recolhe') recolheMenu();
  else if (b.id === 'abremenu') menuCel(true);
  else if ('assu' in d) {
    const x = $('v').querySelector('.chips').scrollLeft;
    estado.assunto = d.assu;
    pinta();
    const c = $('v').querySelector('.chips');
    c.scrollLeft = x;
    const n = c.querySelector('[aria-pressed=true]');
    n.focus({ preventScroll: true });
    n.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  } else if (b.id === 'filtra') b.setAttribute('aria-expanded', b.closest('.filt').classList.toggle('aberto'));
  else if ('clin' in d) {
    estado.clinica = d.clin;
    try {
      localStorage.clin = estado.clinica;
    } catch (_) {}
    pintaTopo();
    pinta();
  } else if (d.ests) {
    const a = !diasAbertos.delete(d.ests);
    if (a) diasAbertos.add(d.ests);
    b.setAttribute('aria-expanded', a);
    b.parentNode.classList.toggle('ab', a);
  } else if (d.novo || d.novodia) {
    if (bloqueado()) return toast('Os dados ainda não abriram. Tente de novo em instantes.');
    abreFormulario(d.novo || 'atendimentos', null, d.novodia && { data: d.novodia, hora: d.hora0 || '' });
  } else if ('abredia' in d) {
    const h = '#' + estado.tela + (d.abredia ? '/' + d.abredia : '');
    if (d.troco) location.replace(h);
    else location.hash = h;
  } else if (d.troca) troca(d.troca);
  else if (d.ir) location.hash = d.ir;
  else if (d.todos) {
    fecha();
    location.hash = `atendimentos/${d.todos}/${d.id}`;
    scrollTo(0, 0);
  } else if (d.aficha) {
    location.hash = d.aficha;
    abreFicha(d.aficha, d.id);
  } else if (d.ver) abreFicha(d.ver, d.id);
  else if (d.edit) abreFormulario(d.edit, d.id);
  else if (d.transf) formTransf(d.transf);
  else if (d.encerra) abreSaida(d.encerra, 'encerrar', estado.edicao?.id === d.encerra ? estado.edicao.versao : saida?.versao);
  else if (d.reabre) abreReabre(d.reabre);
  else if (d.acesso) formAcesso(d.acesso);
  else if (d.apagadados) abreApagaDados(d.apagadados);
  else if (d.apagapac) abreApagaPaciente(d.apagapac, d.nome && { nome: d.nome, inicio: d.inicio });
  else if (d.apagavez) abreApagaDeVez(d.apagavez, d.nome);
  else if (d.novoest) formNovoEstagio(d.novoest);
  else if (d.corrige) formCorrige(d.corrige);
  else if (d.confere || d.confereh || d.libera) cliqueDeConferencia(b);
  else if ('volta' in d) $('dlg2').close();
  else if (d.fecha) fecha();
  else if (d.sem) {
    if (estado.dia) {
      estado.dia = '';
      history.replaceState(null, '', '#' + estado.tela);
    }
    estado.semana = d.sem === '0' ? 0 : estado.semana + +d.sem;
    pinta();
  } else if (d.demo) {
    estado.demo = true;
    estado.dados = exemplo();
    pintaTudo();
  } else if (b.id === 'pv' || b.id === 'vp') {
    estado.previa = b.id === 'pv';
    estado.busca = estado.filtro = estado.assunto = '';
    pintaTudo();
  } else if (d.pag) {
    if (estado.tela === 'historico' && historico.lendo()) return;
    anda(+d.pag);
    if (estado.tela === 'historico') historico.le();
    else pinta();
    scrollTo(0, 0);
  } else if ('fase' in d) {
    estado.fase = d.fase;
    pinta();
    $('v').querySelector('.chips [aria-pressed=true]')?.focus({ preventScroll: true });
  } else if (b.id === 'copiar') baixaCopia(b);
  else if (b.id === 'escolhe') $('arqcopia').click();
  else if (b.id === 'restaura') restauraCopia(b);
  else if (d.recupera) historico.recupera(+d.recupera, b);
  else if (b.id === 'sair') {
    estado.demo = false;
    estado.dados = estado.reais;
    rota();
  } else if (d.sug) incluiSugestoes(b);
  else if (b.id === 'exc') excluiAberto(b);
  else if (b.id === 'csv') baixaPlanilha();
});
document.addEventListener('input', e => {
  if (e.target.id === 'busca') {
    estado.busca = e.target.value;
    pinta();
  }
});
document.addEventListener('change', async e => {
  const t = e.target;
  if (t.id === 'arqcopia') return leCopia(t);
  if (t.id === 'filtro') {
    estado.filtro = t.value;
    pinta();
  } else if (t.dataset.sit) mudaSit(t);
});
function inicia() {
  pintaTema();
  pintaRecolhe();
  try {
    estado.clinica = CLINICAS.includes(localStorage.clin) ? localStorage.clin : '';
  } catch (_) {}
  rota();
  const nao = 'Não foi possível falar com o banco de dados. Verifique a internet e abra o site de novo.';
  conexao
    .use('downloads')
    .then(d => {
      estado.downloads = d;
      if (d && $('csv')) $('csv').hidden = false;
    })
    .catch(() => {});
  conexao
    .use('seguranca')
    .then(s => {
      estado.seguranca = s;
      historico.liga(s);
      // Só para o lembrete: sem resposta, ele não aparece.
      s?.ultimaCopia()
        .then(u => {
          estado.ultimaCopia = u ?? null;
          pinta();
        })
        .catch(() => {});
      if (estado.tela === 'historico') historico.le();
    })
    .catch(() => {});
  conexao
    .use('servicos')
    .then(s => {
      estado.servicos = s;
    })
    .catch(() => {});
  conexao
    .use('assets')
    .then(a => {
      estado.anexos = a;
    })
    .catch(() => {});
  const t = setTimeout(() => {
    if (estado.pronto.size < alvo().length) {
      estado.erro = 'Os dados estão demorando para responder. Verifique a internet; a página continua tentando.';
      pinta();
    }
  }, 12000);
  Promise.all([
    conexao.use('db'),
    conexao
      .use('user')
      .then(async u => {
        if (u && (await u.canEdit()) === false) {
          estado.adm = false;
          rota();
        }
      })
      .catch(() => {}),
  ])
    .then(([x]) => {
      estado.banco = x;
      if (x) mantemEmDia();
      if (!x) {
        clearTimeout(t);
        estado.erro = nao;
        pinta();
        return;
      }
      for (const c of alvo())
        x.collection(c).onSnapshot(
          s => {
            estado.reais[c] = s.docs.map(d => ({ ...d.data(), id: d.id }));
            if (!s.metadata.fromCache) estado.pronto.add(c);
            if (estado.pronto.size === alvo().length) {
              clearTimeout(t);
              estado.erro = '';
            }
            if (!estado.demo) pinta();
          },
          () => {
            clearTimeout(t);
            estado.erro = 'Não foi possível ler os dados. Verifique a internet; a página continua tentando.';
            estado.pronto.delete(c);
            if (!estado.demo) pinta();
          },
        );
    })
    .catch(() => {
      clearTimeout(t);
      estado.erro = nao;
      pinta();
    });
}
pintaTema();
entrada.then(inicia);
