// Título, filtros e botão principal de cada tela.
import { CADASTROS, daClinica } from '../base/cadastros.js?v=66';
import { $, BOTAO_FILTROS, esc, telaGrande } from '../base/dom.js?v=66';
import { estado, noPortal } from '../base/estado.js?v=66';
import { pintaMenu, SUBTITULOS, TELAS_PROPRIAS } from '../base/menu.js?v=66';
import { ABORDAGENS, CLINICAS } from '../regras/opcoes.js?v=66';
import { areas } from './areas.js?v=66';
import { botaoConvidar, diaSel } from './calendario.js?v=66';

export function pintaTopo() {
  const P = noPortal(),
    h = new Date().getHours(),
    sm = estado.tela === 'semana' && !P;
  document.body.classList.toggle('fixa', !P && ['semana', 'agenda'].includes(estado.tela));
  $('ti').innerHTML = P
    ? 'Portal de Estudos'
    : sm
      ? `<span class="so-g">${h < 5 || h > 17 ? 'Boa noite' : h < 12 ? 'Bom dia' : 'Boa tarde'}, ${esc(estado.nome.split(' ')[0])}</span><span class="so-p">Calendário</span>`
      : TELAS_PROPRIAS[estado.tela]
        ? TELAS_PROPRIAS[estado.tela][0]
        : CADASTROS[estado.tela].n;
  $('sub').textContent =
    TELAS_PROPRIAS[estado.tela] && !P
      ? TELAS_PROPRIAS[estado.tela][1]
      : P
        ? 'Livros, vídeos e links escolhidos por ' + estado.responsavel
        : sm
          ? 'Clínicas de Cachoeirinha e Canoas'
          : SUBTITULOS[estado.tela];
  $('clin').hidden = P || ['estudos', 'faculdades', 'convites', 'historico', 'agenda', 'meus', 'horas', 'dados', 'manual'].includes(estado.tela);
  $('nav').hidden = $('barra').hidden = estado.previa;
  $('vp').hidden = !estado.previa;
  $('clin').innerHTML = ['', ...CLINICAS]
    .map(
      c => `<button data-clin="${c}" aria-pressed="${c === estado.clinica}">${c ? `<span class="cl ${c}"><i class="pt"></i>${c}</span>` : 'As duas'}</button>`,
    )
    .join('');
  pintaMenu();
  $('faixa').hidden = !estado.demo;
  $('faixat').textContent = 'Você está vendo dados fictícios de exemplo. Nada do que mudar aqui fica salvo.';
}
export function pintaFiltros() {
  if (noPortal()) {
    $('ferr').innerHTML =
      `<div class="filt"><input id="busca" type="search" placeholder="Buscar livro, vídeo ou tema" aria-label="Buscar material" value="${esc(estado.busca)}">${BOTAO_FILTROS}<select id="filtro" aria-label="Abordagem"><option value="">Todas as abordagens</option>${ABORDAGENS.map(o => `<option ${o === estado.filtro ? 'selected' : ''}>${o}</option>`).join('')}</select></div>`;
    return;
  }
  if (estado.tela === 'semana' || TELAS_PROPRIAS[estado.tela]) {
    $('ferr').innerHTML = (!estado.demo && areas.ferr[estado.tela]?.()) || '';
    return;
  }
  const s = CADASTROS[estado.tela],
    f = s.f.find(f => f.k && f.k === s.flt);
  $('ferr').innerHTML =
    `<div class="filt"><input id="busca" type="search" placeholder="Buscar" aria-label="Buscar em ${s.n}" value="${esc(estado.busca)}">${BOTAO_FILTROS}${f ? `<select id="filtro" aria-label="${f.l}"><option value="">${f.l}: todos</option>${f.o.map(o => `<option ${o === estado.filtro ? 'selected' : ''}>${o}</option>`).join('')}</select>` : ''}${estado.tela === 'supervisoes' && !estado.demo ? '<button data-suph="1">Horários de supervisão</button>' : ''}${estado.tela === 'estudos' ? '<button id="pv">Ver como estagiário</button>' : ''}<button id="csv" ${estado.downloads ? '' : 'hidden'}>Baixar planilha</button></div>`;
}
// Botão principal da tela: no topo, no computador, e acima da barra, no celular.
export function pintaAcao() {
  const h = noPortal()
    ? ''
    : TELAS_PROPRIAS[estado.tela]
      ? areas.acao[estado.tela]?.() || ''
      : estado.tela === 'semana'
        ? `<button class="pri" ${estado.dia || !telaGrande.matches ? `data-novodia="${diaSel()}"` : 'data-novo="atendimentos"'}>Novo atendimento</button>`
        : estado.tela === 'estagiarios'
          ? botaoConvidar()
          : `<button class="pri" data-novo="${estado.tela}">${CADASTROS[estado.tela].a} ${CADASTROS[estado.tela].s}</button>`;
  if ($('acao').innerHTML !== h) $('acao').innerHTML = h;
}
// Resumo ao lado do título, com os números da clínica escolhida.
export function pintaResumo() {
  if (noPortal() || !['semana', 'estagiarios'].includes(estado.tela)) return;
  const n = s => daClinica('estagiarios').filter(e => e.status === s).length,
    t = daClinica('pacientes').filter(p => p.status === 'Em tratamento').length,
    a = n('Ativo'),
    g = n('Aguardando autorização'),
    p = daClinica('estagiarios').filter(e => e.pediuExclusao && e.status === 'Ativo').length;
  $('sub').textContent =
    estado.tela === 'semana'
      ? `${a} ${a === 1 ? 'estagiário ativo' : 'estagiários ativos'} e ${t} ${t === 1 ? 'paciente' : 'pacientes'} em tratamento${p ? `. ${p === 1 ? '1 pedido' : p + ' pedidos'} de exclusão de cadastro em Estagiários` : ''}`
      : `${a} ${a === 1 ? 'ativo' : 'ativos'}${g ? ` e ${g} aguardando autorização` : ''}`;
}
