// Atendimento que se repete, dias do estágio e limite de horas ao marcar. Só avisos: quem decide é o banco.
import { situacao } from './atendimento.js?v=71';
import { limiteDe, nomeDoDia } from './tempo.js?v=71';

const soma = (data, n) => {
  const d = new Date(data + 'T00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const br = d => d.slice(8) + '/' + d.slice(5, 7);
const lista = l => (l.length > 1 ? l.slice(0, -1).join(', ') + ' e ' + l.at(-1) : l[0]);

// Meses depois, sem passar do fim do mês: seis meses depois de 31/08 é 28/02.
const maisMeses = (data, n) => {
  const [a, m, d] = data.split('-').map(Number),
    ultimo = new Date(Date.UTC(a, m + n, 0));
  return ultimo.getUTCDate() <= d ? ultimo.toISOString().slice(0, 10) : new Date(Date.UTC(a, m - 1 + n, d)).toISOString().slice(0, 10);
};
// As repetições: "7" toda semana, "14" a cada duas, "mes" todo mês e "dias" vários dias por semana.
// Vão até 6 meses, ou 2 em vários dias por semana. Mudou aqui, mude também public.atendimento_repetir no banco.
export const limiteRepetir = (tipo, data) => maisMeses(data, tipo === 'dias' ? 2 : 6);
// A sugestão é de 8 semanas, 3 meses, 6 meses ou 4 semanas.
export const ateSugerido = (tipo, data) => (tipo === 'mes' ? limiteRepetir(tipo, data) : soma(data, { 7: 49, 14: 84, dias: 27 }[tipo]));
// Todo mês, a posição do dia no mês: de 1 a 4, ou 5 para a última. A quinta semana não existe em todos os meses, por isso vale como a última.
const vezNoMes = d => Math.ceil(d.slice(8) / 7);
const ehUltima = d => soma(d, 7).slice(5, 7) !== d.slice(5, 7);
export const posicaoNoMes = data => {
  const dia = nomeDoDia(data),
    o = dia === 'Sábado' || dia === 'Domingo' ? 'o' : 'a';
  return `${['primeir', 'segund', 'terceir', 'quart', 'últim'][vezNoMes(data) - 1]}${o} ${dia.toLowerCase()}`;
};
// "dias" só vale para vários dias por semana. A primeira data pode ficar depois da escolhida, quando ela não cai em um desses dias.
export const datasRepetidas = (tipo, data, ate, dias = []) => {
  const l = [],
    limite = limiteRepetir(tipo, data),
    fim = ate < limite ? ate : limite,
    vez = vezNoMes(data),
    vale = {
      mes: d => (vez === 5 ? ehUltima(d) : vezNoMes(d) === vez),
      dias: d => dias.includes(nomeDoDia(d)),
    }[tipo];
  for (let d = data; d <= fim; d = soma(d, { 14: 14, dias: 1 }[tipo] || 7)) if (!vale || vale(d)) l.push(d);
  return l;
};

// Os próximos da mesma série que ainda vão acontecer. Mudou aqui, mude também privado.serie_seguintes no banco.
const quando = a => a.data + ' ' + a.hora;
export const seguintes = (atendimentos, x) =>
  x.serie ? atendimentos.filter(a => a.serie === x.serie && a.id !== x.id && situacao(a) === 'Agendado' && quando(a) > quando(x)) : [];
// Em vários dias por semana, a data só muda em um por vez: empurrar todos levaria a sexta para o sábado. O banco marca essas séries com "d".
export const dataFixa = x => x.serie?.[0] === 'd';
// Devolve a função que aplica a outro atendimento da série o que mudou em um deles: os mesmos campos e os mesmos dias de diferença.
export const mudancaDaSerie = (antes, x) => {
  const muda = Object.fromEntries(Object.entries(x).filter(([k, v]) => !['id', 'data', 'situacao', 'serie'].includes(k) && v !== antes[k])),
    dias = Math.round((Date.parse(x.data) - Date.parse(antes.data)) / 864e5);
  if (x.situacao === 'Cancelado' && antes.situacao !== 'Cancelado') muda.situacao = 'Cancelado';
  return a => ({ ...a, ...muda, data: soma(a.data, dias) });
};

// Quem tem estágio naquele dia, pelos dias e pelo período da ficha.
export const temEstagioEm = (e, data) => (e.dias || []).includes(nomeDoDia(data)) && (!e.inicio || data >= e.inicio) && (!e.fim || data <= e.fim);
const diasDe = e => `${e.nome} tem estágio ${lista(e.dias.map((d, i) => (d === 'Sábado' ? 'aos sábados' : (i ? '' : 'às ') + d.toLowerCase() + 's')))}.`;
// Avisa quando o dia da semana não é de estágio. Sem dias informados, não há o que avisar.
export const avisoDoDia = (e, data) =>
  !e?.dias?.length || e.dias.includes(nomeDoDia(data)) ? '' : `${diasDe(e)} Este dia é ${nomeDoDia(data).toLowerCase()}.`;
// O mesmo aviso, para vários dias por semana.
export const avisoDosDias = (e, dias) => (!e?.dias?.length || dias.every(d => e.dias.includes(d)) ? '' : diasDe(e));

// Avisa quando os atendimentos marcados, somados às horas já registradas, passam do limite do estagiário. "fora" traz os que vão ser trocados por estes.
export const avisoDeLimite = (dados, e, datas, minutos, fora = []) => {
  if (!e || !datas.length || !(minutos > 0)) return '';
  const L = limiteDe(e.ampliada),
    seg = d => soma(d, -((new Date(d + 'T00:00Z').getUTCDay() + 6) % 7)),
    dia = {},
    semana = {};
  const poe = (d, m) => {
    dia[d] = (dia[d] || 0) + m;
    semana[seg(d)] = (semana[seg(d)] || 0) + m;
  };
  dados.horas.filter(h => h.estagiario === e.id).forEach(h => poe(h.data, h.horas * 60));
  dados.atendimentos
    .filter(a => a.estagiario === e.id && !fora.includes(a.id) && ['Agendado', 'Realizado'].includes(situacao(a)))
    .forEach(a => poe(a.data, +a.duracao));
  datas.forEach(d => poe(d, minutos));
  const cita = l => (l.length > 3 ? `${l.slice(0, 3).map(br).join(', ')} e mais ${l.length - 3}` : lista(l.map(br))),
    noDia = datas.filter(d => dia[d] > L.dia * 60),
    naSemana = [...new Set(datas.map(seg))].filter(s => semana[s] > L.semana * 60),
    partes = [];
  if (noDia.length) partes.push(`de ${L.dia} h por dia em ${cita(noDia)}`);
  if (naSemana.length) partes.push(`de ${L.semana} h por semana ${naSemana.length === 1 ? 'na semana' : 'nas semanas'} de ${cita(naSemana)}`);
  return partes.length ? `${e.nome} passa do limite ${partes.join(' e do limite ')}.` : '';
};
