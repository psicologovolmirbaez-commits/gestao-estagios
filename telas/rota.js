// O endereço da página (depois do #) diz a tela e o dia abertos.
import { iso, semanaDe } from '../base/datas.js?v=71';
import { $, telaGrande } from '../base/dom.js?v=71';
import { COLECOES, estado } from '../base/estado.js?v=71';
import { menuCel, TELAS_PROPRIAS } from '../base/menu.js?v=71';
import { leRelatorios } from './abrir.js?v=71';
import { areas } from './areas.js?v=71';
import { historico } from './historico.js?v=71';
import { pintaTudo } from './pintura.js?v=71';

// As horas são registradas pelo estagiário; o administrador confere na ficha, por isso não têm tela própria aqui.
const TELAS = COLECOES.filter(c => c !== 'horas');
// "#semana/2026-12-25" abre um dia da agenda; assim o botão voltar do navegador retorna à semana.
export function rota() {
  estado.previa = false;
  menuCel(false);
  const [h, dv = ''] = location.hash.slice(1).split('/'),
    era = estado.dia;
  estado.dia = /^20\d\d-\d\d-\d\d$/.test(dv) && !isNaN(new Date(dv + 'T00:00')) && iso(new Date(dv + 'T00:00')) === dv ? dv : '';
  const n = estado.adm
    ? TELAS.includes(h) || ['relatorios', 'convites', 'historico'].includes(h)
      ? h
      : 'semana'
    : ['meus', 'horas', 'estudos', 'dados', 'manual'].includes(h)
      ? h
      : 'agenda';
  if (n !== 'semana') estado.dia = '';
  if (n === 'agenda') areas.rotaAgenda(h === 'agenda' ? location.hash.slice(1).split('/').slice(1) : []);
  if (estado.dia) estado.semana = semanaDe(estado.dia);
  if (n !== estado.tela) {
    estado.tela = n;
    estado.busca = estado.filtro = '';
    estado.fase = 'hoje';
    historico.limpa();
  }
  if (n === 'historico') historico.le(true);
  else if (TELAS_PROPRIAS[n] && n !== 'manual' && !estado.demo) areas.abrir(n);
  if (['semana', 'agenda'].includes(n) && !estado.demo) leRelatorios();
  pintaTudo();
  if (estado.dia && estado.dia !== era)
    $('v')
      .querySelector(telaGrande.matches ? 'h2' : '.fx [aria-pressed=true]')
      ?.focus({ preventScroll: true });
}
addEventListener('hashchange', rota);
