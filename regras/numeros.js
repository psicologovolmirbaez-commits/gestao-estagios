// Telefone, CEP e ramal: ficam gravados só com os números, e a tela mostra com a pontuação.

// Só os números de um telefone, CEP ou ramal, ou vazio se não valer. Tira o +55 e o zero antes do DDD, e nunca supõe o DDD.
// Mudou a regra aqui, mude também privado.numero_valido no banco.
const FONE = /^(1[1-9]|2[12478]|3[1-578]|4[1-9]|5[1345]|6[1-9]|7[134579]|8[1-9]|9[1-9])([2-9]\d{7}|9\d{8})$/;
export const limpaNumero = (tipo, v) => {
  const n = v.replace(/\D/g, '');
  if (tipo === 'cep') return n.length === 8 ? n : '';
  if (tipo === 'ramal') return n.length <= 6 ? n : '';
  if (tipo === 'telefone0800' && /^0800\d{7}$/.test(n)) return n;
  const f = n.replace(/^(55|0)(?=\d{10,11}$)/, '');
  return FONE.test(f) ? f : '';
};
// Pontua os números, mesmo incompletos.
export const pontua = (tipo, n) =>
  tipo === 'ramal'
    ? n
    : tipo === 'cep'
      ? n.replace(/^(\d{5})(\d)/, '$1-$2')
      : n.startsWith('0800')
        ? n.replace(/^(\d{4})(\d{1,3})(\d*)$/, (_, a, b, c) => [a, b, c].filter(Boolean).join(' '))
        : n.startsWith('0') || n.length < 3
          ? n
          : `(${n.slice(0, 2)}) ` + (n.length < 7 ? n.slice(2) : n.slice(2, n.length > 10 ? 7 : 6) + '-' + n.slice(n.length > 10 ? 7 : 6));
