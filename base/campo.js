// Ajudas para os campos dos formulários.

import { limpaNumero, pontua } from '../regras/numeros.js?v=84';

// Outra pessoa mexeu no que está aberto, e a janela já foi refeita com o que vale agora.
export const MUDOU = 'Os dados mudaram depois que você abriu, e nada foi salvo. Agora aparecem atualizados.';
// Mostra a mensagem no formulário e rola até ela: no fim de um formulário longo, ela ficaria fora da tela.
export const mostraErro = (p, m) => {
  p.textContent = m;
  p.hidden = false;
  p.scrollIntoView({ block: 'center' });
};
const AVISO_NUMERO = {
  telefone: 'Informe o DDD e o número, como (51) 99999-9999 ou (51) 3333-3333.',
  telefone0800: 'Informe o DDD e o número, ou um 0800.',
  cep: 'O CEP tem 8 números, no formato 00000-000.',
  ramal: 'O ramal tem até 6 números.',
};
// Máscara: pontua enquanto a pessoa digita e, ao colar, aproveita o número que vier com +55, zero ou texto junto.
export const ligaNumero = (x, tipo) => {
  const max = { cep: 8, ramal: 6 }[tipo] || 11;
  x.inputMode = x.type === 'tel' ? 'tel' : 'numeric';
  const confere = () => x.setCustomValidity(x.value.trim() && !limpaNumero(tipo, x.value) ? AVISO_NUMERO[tipo] : '');
  x.addEventListener('input', ev => {
    const n = x.value.replace(/\D/g, ''),
      digitou = /^(insertText|insertCompositionText|delete)/.test(ev.inputType || ''),
      bom = limpaNumero(tipo, x.value);
    // Quem começa com "+" ainda vai digitar o 55: a pontuação espera o fim.
    if (!digitou) {
      if (bom) x.value = pontua(tipo, bom);
    } else if (!x.value.startsWith('+')) {
      const fim = x.selectionStart === x.value.length,
        antes = x.value.slice(0, x.selectionStart).replace(/\D/g, '').length;
      x.value = pontua(tipo, n.slice(0, n.startsWith('0') && max === 11 && !n.startsWith('0800') ? 12 : max));
      let p = x.value.length;
      if (!fim) for (p = 0; p < x.value.length && x.value.slice(0, p).replace(/\D/g, '').length < antes;) p++;
      x.setSelectionRange(p, p);
    }
    confere();
  });
  x.addEventListener('change', () => {
    const n = limpaNumero(tipo, x.value);
    if (n) x.value = pontua(tipo, n);
    confere();
  });
  return confere;
};
