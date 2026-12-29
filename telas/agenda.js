// Agenda do estagiário, só para consulta: dia, semana e mês no computador; semana e mês no celular.
// O endereço guarda a visão e o dia: #agenda/mes/2026-12-25.
import { dataBr, hoje, iso } from '../base/datas.js?v=74';
import { esc, ico, telaGrande } from '../base/dom.js?v=74';
import { estado } from '../base/estado.js?v=74';
import { papel } from '../regras/estagio.js?v=74';
import { CLINICAS } from '../regras/opcoes.js?v=74';
import { classeDoEvento, contaEventos, evento, mioloDoEvento } from './eventos.js?v=74';

const VISOES = [
    ['dia', 'Dia'],
    ['semana', 'Semana'],
    ['mes', 'Mês'],
  ],
  VALE = 60000,
  REUNIAO = 60;
// Semanas já lidas, pela segunda-feira. Depois de um minuto são lidas de novo, sem esconder o que já está na tela.
const lidas = new Map();
let visao = 'semana',
  dia = '',
  ultima = null;
const meioDia = d => new Date(d + 'T12:00');
const mais = (d, n) => {
  const x = meioDia(d);
  x.setDate(x.getDate() + n);
  return iso(x);
};
const segunda = d => mais(d, -((meioDia(d).getDay() + 6) % 7));
const nomeDia = d =>
  meioDia(d)
    .toLocaleDateString('pt-BR', { weekday: 'long' })
    .replace('-feira', '')
    .replace(/^./, c => c.toUpperCase());
const nomeMes = d => meioDia(d).toLocaleDateString('pt-BR', { month: 'long' }),
  num = d => +d.slice(8);
const min = t => +t.slice(0, 2) * 60 + +t.slice(3, 5),
  hora = m => [((m / 60) % 24) | 0, m % 60].map(n => String(n).padStart(2, '0')).join(':');
const fora = e => ['Faltou', 'Cancelado'].includes(e.situacao);
// No celular, o dia já aparece dentro da semana.
const atual = () => (!telaGrande.matches && visao === 'dia' ? 'semana' : visao);
const semanasDoMes = d => {
  const l = [];
  for (let s = segunda(d.slice(0, 8) + '01'); s.slice(0, 7) <= d.slice(0, 7); s = mais(s, 7)) l.push(s);
  return l;
};
// O dia mostra ao lado o mês e os próximos compromissos, por isso lê também a semana seguinte.
const precisa = () =>
  atual() === 'semana' ? [segunda(dia)] : atual() === 'mes' ? semanasDoMes(dia) : [...new Set([segunda(dia), ...semanasDoMes(dia), mais(segunda(dia), 7)])];
export function rotaDaAgenda(partes) {
  const [v, d] = /^\d/.test(partes[0] || '') ? ['dia', partes[0]] : partes;
  if (VISOES.some(x => x[0] === v)) visao = v;
  dia = /^20\d\d-\d\d-\d\d$/.test(d || '') && !isNaN(meioDia(d)) && iso(meioDia(d)) === d ? d : hoje();
}
// Lê o que falta. Chama "pinta" assim que a semana do dia escolhido chega, sem esperar o resto do mês.
export async function leAgenda(sis, vale, pinta) {
  if (!dia) dia = hoje();
  const agora = Date.now(),
    alvo = segunda(dia);
  await Promise.all(
    precisa()
      .filter(s => !(agora - lidas.get(s)?.quando < VALE))
      .map(async s => {
        const r = await sis.semana(s);
        if (!vale()) return;
        lidas.set(s, { quando: agora, evs: eventos(r, s) });
        ultima = r;
        if (s === alvo && atual() === 'dia') pinta();
      }),
  );
  return ultima;
}
export const venceAgenda = () =>
  lidas.forEach(x => {
    x.quando = 0;
  });
function eventos(r, s) {
  const faz = papel(r),
    fim = mais(s, 6);
  const ate = e => (e.hora ? `${e.hora} às ${hora(min(e.hora) + (+e.duracao || 0))}` : '');
  return [
    ...r.atendimentos.map(a => ({
      ...a,
      quando: ate(a),
      titulo: a.paciente || 'Paciente',
      quem: [`Você ${faz}${a.participa ? ', com ' + a.psicologo : ''}`, a.clinica].filter(Boolean).join(' · '),
    })),
    // Reunião sem duração informada mostra só o início e ocupa uma hora na grade.
    ...r.reunioes.map(x => ({ ...x, quando: x.duracao ? ate(x) : x.hora || '', titulo: 'Reunião ' + x.tipo.toLowerCase(), quem: x.clinica })),
    ...(r.supervisoes || [])
      .filter(x => x.data >= s && x.data <= fim && ['Pedida', 'Confirmada'].includes(x.situacao))
      .map(x => ({ ...x, situacao: '', sup: x.situacao, quando: ate(x), titulo: 'Supervisão', quem: x.forma === 'On-line' ? 'On-line' : x.clinica })),
  ].sort((a, b) => (a.data + (a.hora || '')).localeCompare(b.data + (b.hora || '')));
}
const doDia = d => (lidas.get(segunda(d))?.evs || []).filter(e => e.data === d);
const conta = l => contaEventos(l.filter(e => !fora(e))) || 'nada marcado';
// Ao mudar de período, fica em hoje quando ele está dentro; senão, no primeiro dia.
function anda(n) {
  if (atual() === 'dia') return mais(dia, n);
  if (atual() === 'semana') {
    const s = mais(segunda(dia), 7 * n);
    return hoje() >= s && hoje() <= mais(s, 6) ? hoje() : s;
  }
  const x = meioDia(dia.slice(0, 8) + '01');
  x.setMonth(x.getMonth() + n);
  const d = iso(x);
  return hoje().slice(0, 7) === d.slice(0, 7) ? hoje() : d;
}
// "data-f" dá nome ao botão para o foco do teclado voltar a ele depois de a tela ser repintada.
const vai = (v, d, f, troca) => `data-ag="${v}/${d}" data-f="${f}" ${troca ? 'data-troco="1"' : ''}`;
function barra(l) {
  const v = atual(),
    s = segunda(dia),
    f = mais(s, 5),
    ano = (...ds) => (ds.some(d => d.slice(0, 4) === hoje().slice(0, 4)) ? '' : ' de ' + ds[0].slice(0, 4)); // na virada do ano, a semana é a atual ou a vizinha
  const t =
    v === 'dia'
      ? `${nomeDia(dia)}, ${num(dia)} de ${nomeMes(dia)}${ano(dia)}`
      : v === 'mes'
        ? `${nomeMes(dia).replace(/^./, c => c.toUpperCase())} de ${dia.slice(0, 4)}`
        : `${num(s)}${nomeMes(s) === nomeMes(f) ? '' : ' de ' + nomeMes(s)} a ${num(f)} de ${nomeMes(f)}${ano(f, s)}`;
  const q = { dia: ['Dia anterior', 'Próximo dia'], semana: ['Semana anterior', 'Próxima semana'], mes: ['Mês anterior', 'Próximo mês'] }[v];
  const seta = (n, rot, p) => `<button class="q" ${vai(v, anda(n), n < 0 ? 'ant' : 'prox', 1)} aria-label="${rot}" title="${rot}">${ico(p)}</button>`;
  return `<div class="bar agb"><h2 tabindex="-1">${t}</h2>${l ? `<span class="none so-g">${conta(l)}</span>` : ''}<div class="seg" role="group" aria-label="Visualização">${VISOES.filter(
    x => telaGrande.matches || x[0] !== 'dia',
  )
    .map(([k, n]) => `<button ${vai(k, dia, 'v-' + k)} aria-pressed="${k === v}">${n}</button>`)
    .join('')}</div><button ${vai(v, hoje(), 'hoje', 1)}>Hoje</button>${seta(-1, q[0], 'M15 5l-7 7 7 7')}${seta(1, q[1], 'M9 5l7 7-7 7')}</div>`;
}
const dura = e => +e.duracao || (e.situacao || e.sup ? 50 : REUNIAO);
// Horários que se cruzam dividem a largura da coluna.
function faixas(l) {
  const r = [];
  let grupo = [],
    fim = -1;
  const fecha = () => {
    const n = Math.max(0, ...grupo.map(x => x.f + 1));
    grupo.forEach(x => {
      x.n = n;
    });
    r.push(...grupo);
    grupo = [];
  };
  for (const e of l) {
    const a = min(e.hora),
      z = Math.min(1440, a + dura(e));
    if (a >= fim) fecha();
    let f = 0;
    while (grupo.some(x => x.f === f && x.z > a)) f++;
    grupo.push({ e, a, z, f });
    fim = Math.max(grupo.length > 1 ? fim : -1, z);
  }
  fecha();
  return r;
}
function horas(ds, detalhe) {
  const tem = ds.flatMap(doDia).filter(e => e.hora),
    de = Math.min(8, ...tem.map(e => (min(e.hora) / 60) | 0)),
    ate = Math.min(24, Math.max(19, ...tem.map(e => Math.ceil((min(e.hora) + dura(e)) / 60))));
  const n = ate - de,
    pos = m => (((m - de * 60) / (n * 60)) * 100).toFixed(3) + '%',
    semHora = ds.some(d => doDia(d).some(e => !e.hora));
  const bloco = ({ e, a, z, f, n: k }) => {
    const t = [e.quando, e.titulo, e.quem, e.situacao, e.sup].filter(Boolean).join(', '),
      alt = z - a < 45 ? 'curto' : '';
    return `<div class="agp ${k > 1 ? 'junto' : ''}" style="top:${pos(a)};height:${(((z - a) / (n * 60)) * 100).toFixed(3)}%;left:${(f / k) * 100}%;width:${100 / k}%">${detalhe ? evento(e, e.quando) : `<button class="${classeDoEvento(e)} ${alt}" data-ag="dia/${e.data}" data-f="e-${e.data}-${esc(e.hora)}-${f}" title="${esc(t)}" aria-label="${esc(t)}. Ver o dia">${mioloDoEvento(e, alt || k > 1 ? e.hora : e.quando)}</button>`}</div>`;
  };
  const coluna = d =>
    `<div class="agc ${d === hoje() ? 'hoje' : ''}">${faixas(doDia(d).filter(e => e.hora))
      .map(bloco)
      .join('')}${d === hoje() ? `<i class="agora" data-de="${de}" data-n="${n}" hidden></i>` : ''}</div>`;
  return `<div class="agh ${detalhe ? 'um' : ''}" data-rola="agenda" style="--c:${ds.length};--n:${n}">${detalhe ? '' : `<div class="agcab"><span></span>${ds.map(d => `<b class="${d === hoje() ? 'hoje' : ''}"><button ${vai('dia', d, 'd-' + d)} title="Ver o dia"><i>${num(d)}</i> ${nomeDia(d)}</button></b>`).join('')}</div>`}${
    semHora
      ? `<div class="agsem"><span>Sem horário</span>${ds
          .map(
            d =>
              `<div>${doDia(d)
                .filter(e => !e.hora)
                .map(e => evento(e, ''))
                .join('')}</div>`,
          )
          .join('')}</div>`
      : ''
  }<div class="aggr"><div class="agt">${Array.from({ length: n }, (_, i) => `<time style="top:${pos((de + i) * 60)}">${hora((de + i) * 60)}</time>`).join('')}</div>${ds.map(coluna).join('')}</div></div>`;
}
// Ao abrir um período, a grade começa perto do primeiro compromisso, e não sempre às 8h. Repintar o mesmo período não mexe na rolagem.
let aberto = '';
function rolaAoPrimeiro(chave) {
  if (chave === aberto && document.querySelector('.agh')) return;
  aberto = chave;
  // Só depois que a página recebe a grade nova.
  queueMicrotask(() => {
    const g = document.querySelector('.agh'),
      l = g ? [...g.querySelectorAll('.agp')] : [];
    if (!l.length) return;
    const hora = g.querySelector('.aggr').offsetHeight / g.querySelectorAll('.agt time').length;
    g.scrollTop = Math.min(...l.map(x => x.offsetTop)) - hora / 2;
  });
}
function poeAgora() {
  const x = document.querySelector('.agora');
  if (!x) return;
  const d = new Date(),
    p = ((d.getHours() + d.getMinutes() / 60 - x.dataset.de) / x.dataset.n) * 100;
  x.hidden = p < 0 || p > 100;
  x.style.top = p + '%';
}
setInterval(poeAgora, 60000);
const rotulo = d => `${nomeDia(d)}, ${num(d)} de ${nomeMes(d)}${d === hoje() ? ', hoje' : ''}, ${conta(doDia(d))}`;
const pontos = d =>
  `<span class="pts">${CLINICAS.filter(c => doDia(d).some(e => !fora(e) && e.clinica === c))
    .map(c => `<span class="${c}"><i class="pt"></i></span>`)
    .join('')}</span>`;
const diasDoMes = () => semanasDoMes(dia).flatMap(s => Array.from({ length: 7 }, (_, i) => mais(s, i)));
const deFora = d => (d.slice(0, 7) === dia.slice(0, 7) ? '' : 'fora');
function calendario(v) {
  return `<div class="agm">${['S', 'T', 'Q', 'Q', 'S', 'S', 'D'].map(x => `<span aria-hidden="true">${x}</span>`).join('')}${diasDoMes()
    .map(
      d =>
        `<button ${vai(v, d, 'd-' + d, 1)} class="${deFora(d)} ${d === hoje() ? 'hoje' : ''}" aria-pressed="${d === dia}" aria-label="${rotulo(d)}">${num(d)}${pontos(d)}</button>`,
    )
    .join('')}</div>`;
}
function mes() {
  const cel = d => {
    const l = doDia(d),
      v = l.length > 3 ? l.slice(0, 2) : l;
    return `<div class="${deFora(d)} ${d === hoje() ? 'hoje' : ''}"><button ${vai('dia', d, 'd-' + d)} aria-label="${rotulo(d)}. Ver o dia"><i>${num(d)}</i></button>${v.map(e => evento(e, e.quando, e.titulo)).join('')}${l.length > 3 ? `<small>mais ${l.length - 2}</small>` : ''}</div>`;
  };
  return `<div class="agmes" data-rola="agenda"><div class="agmc">${['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'].map(x => `<span>${x}</span>`).join('')}</div><div class="agmg" style="--l:${semanasDoMes(dia).length}">${diasDoMes().map(cel).join('')}</div></div>`;
}
function lado() {
  if (!precisa().every(s => lidas.has(s))) return '<aside class="agl"><p>Carregando…</p></aside>';
  const prox = [...new Set(precisa())]
    .sort()
    .flatMap(s => lidas.get(s).evs)
    .filter(e => e.data > dia && !fora(e))
    .slice(0, 4);
  return `<aside class="agl"><h3>${nomeMes(dia).replace(/^./, c => c.toUpperCase())} de ${dia.slice(0, 4)}</h3>${calendario('dia')}${prox.length ? `<h3>Próximos dias</h3><ul>${prox.map(e => `<li><b>${nomeDia(e.data)}, ${dataBr(e.data).slice(0, 5)}${e.hora ? ', às ' + esc(e.hora) : ''}</b><span>${esc(e.titulo)}${e.sup === 'Pedida' ? ' (pedida)' : ''}</span></li>`).join('')}</ul>` : ''}</aside>`;
}
// Só explica o que está na tela.
function legenda(l) {
  const at = l.filter(e => !e.sup && e.situacao && !fora(e)),
    i = (c, t) => `<span><i class="${c}"></i>${t}</span>`;
  return `<p class="agleg">${CLINICAS.filter(c => at.some(e => e.clinica === c))
    .map(c => i(c, 'Atendimento em ' + c))
    .join(
      '',
    )}${l.some(e => !e.situacao && e.sup !== 'Pedida') ? i('', 'Reunião ou supervisão') : ''}${l.some(e => e.sup === 'Pedida') ? i('pedida', `Supervisão pedida, à espera de ${esc(estado.responsavel)}`) : ''}<span class="agd">Dúvidas sobre horários: fale com ${esc(estado.responsavel)}.</span></p>`;
}
const listaDoDia = () => {
  const l = doDia(dia);
  return `<section class="dia lista"><p>${dia === hoje() ? 'Hoje' : `${nomeDia(dia)}, ${num(dia)}`}: ${conta(l)}</p>${l.map(e => evento(e, e.quando.replace(' às', '\nàs'))).join('')}</section>`;
};
export function telaDaAgenda(espera, avisos) {
  if (!dia) dia = hoje();
  const v = atual(),
    s = segunda(dia),
    falta = espera(v === 'mes' ? precisa().every(x => lidas.has(x)) : lidas.has(s));
  if (falta) return barra() + falta;
  const ds = Array.from({ length: 7 }, (_, i) => mais(s, i)).filter((d, i) => i < 6 || doDia(d).length || (!telaGrande.matches && d === dia));
  const l =
    v === 'dia'
      ? doDia(dia)
      : v === 'semana'
        ? ds.flatMap(doDia)
        : diasDoMes()
            .filter(d => !deFora(d))
            .flatMap(doDia);
  setTimeout(poeAgora);
  rolaAoPrimeiro(v + (v === 'semana' ? s : dia));
  if (!telaGrande.matches)
    return (
      barra(l) +
      avisos +
      (v === 'mes'
        ? calendario('mes')
        : `<div class="fx" role="group" aria-label="Dia" style="--n:${ds.length}">${ds.map(d => `<button ${vai('semana', d, 'd-' + d, 1)} aria-pressed="${d === dia}" aria-label="${rotulo(d)}" class="${d === hoje() ? 'hoje' : ''}"><span>${nomeDia(d).slice(0, 3)}</span><b>${num(d)}</b>${pontos(d)}</button>`).join('')}</div>`) +
      listaDoDia() +
      '<p>Em caso de dúvida sobre os horários, entre em contato com o psicólogo responsável.</p>'
    );
  return barra(l) + avisos + (v === 'dia' ? `<div class="agdia">${horas([dia], true)}${lado()}</div>` : v === 'semana' ? horas(ds) : mes()) + legenda(l);
}
export function cliqueNaAgenda(b) {
  const hash = '#agenda/' + b.dataset.ag;
  if (b.dataset.troco) location.replace(hash);
  else location.hash = hash;
}
