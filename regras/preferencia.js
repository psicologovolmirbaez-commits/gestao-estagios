// Preferência de supervisão do estágio específico: até dois dias com horário e a forma. Tudo é opcional.
export const PREFERENCIA = ['supDia', 'supHora', 'supDia2', 'supHora2', 'supForma'];
export const temPreferencia = tipo => tipo === 'Estágio específico';

// Devolve o campo a corrigir e a mensagem, ou nulo. O banco confere o mesmo em privado.preferencia_conferida.
export function conferePreferencia({ supDia, supHora, supDia2, supHora2 }) {
  if (supHora && !supDia) return { k: 'supDia', m: 'Escolha o dia deste horário.' };
  if (supDia && !supHora) return { k: 'supHora', m: 'Informe o horário deste dia.' };
  if (supHora2 && !supDia2) return { k: 'supDia2', m: 'Escolha o dia deste horário.' };
  if (supDia2 && !supHora2) return { k: 'supHora2', m: 'Informe o horário do segundo dia.' };
  if (supDia2 && !supDia) return { k: 'supDia', m: 'Informe também o primeiro dia.' };
  if (supDia2 && supDia2 === supDia) return { k: 'supDia2', m: 'Escolha um dia diferente do primeiro.' };
  return null;
}

// O que o psicólogo lê ao marcar: "linhas" (dias e forma) ao lado do campo e "frase" abaixo dele, no celular. Nulo quando não há o que dizer.
export function lePreferencia(e) {
  if (!e || !temPreferencia(e.tipo)) return null;
  const dia = (d, h) => (d ? d.toLowerCase() + (h ? ` às ${h}` : '') : ''),
    dias = [dia(e.supDia, e.supHora), dia(e.supDia2, e.supHora2)].filter(Boolean).join(' ou '),
    forma = { Presencial: 'presencial', 'On-line': 'on-line', Indiferente: dias && 'presencial ou on-line' }[e.supForma] || '',
    linhas = [dias, forma].filter(Boolean);
  if (!linhas.length) return null;
  return { linhas: linhas.map(l => l[0].toUpperCase() + l.slice(1)), frase: `Prefere ${dias ? linhas.join(', ') : `supervisão ${forma}`}.` };
}
