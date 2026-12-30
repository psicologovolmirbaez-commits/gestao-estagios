// Datas no formato do banco (2026-12-28) e no da tela (28/12/2026), semanas e horários.
import { DIAS } from '../regras/opcoes.js?v=81';

export const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
export const hoje = () => iso(new Date());
export const paraData = s => {
  const [a, m, d] = String(s).split('-').map(Number);
  return new Date(a, m - 1, d);
};
export const dataBr = s => (/^\d{4}-\d\d-\d\d$/.test(s || '') ? s.split('-').reverse().join('/') : '');
export const segunda = n => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7) + n * 7);
  return d;
};
// Os sete dias a partir da segunda-feira: [nome, data].
export const diasDe = ini =>
  [...DIAS, 'Domingo'].map((n, i) => {
    const d = new Date(ini);
    d.setDate(d.getDate() + i);
    return [n, iso(d)];
  });
export const porHora = (a, b) => (a.hora || '99').localeCompare(b.hora || '99'),
  minutos = h => +h.slice(0, 2) * 60 + +h.slice(3, 5),
  relogio = m => [((m / 60) % 24) | 0, m % 60].map(n => String(n).padStart(2, '0')).join(':');
// Quantas semanas a data está distante da atual.
export const semanaDe = d => {
  const x = new Date(d + 'T00:00');
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return Math.round((x - segunda(0)) / 6048e5);
};
