// Texto de pesquisa: separa as palavras digitadas e acha onde elas aparecem.

// Troca letra por letra, para a posição no texto simples valer também no original.
export const simples = s => [...String(s ?? '')].map(c => c.normalize('NFD')[0].toLowerCase()[0]).join('');
// Procura sem diferenciar acentos nem maiúsculas. "normalize" junta a letra e o acento que alguns aparelhos mandam separados.
const plano = t => simples(String(t ?? '').normalize('NFC'));
export const contem = (texto, busca) => plano(texto).includes(plano(busca));
const LIGACAO = ['a', 'o', 'e', 'as', 'os', 'de', 'da', 'do', 'das', 'dos', 'em', 'com', 'para', 'por'];
const ACOES = [
  [/^(inclu|cadastrou)/, 'incluiu'],
  [/^(alter(ou|ad|ac|ar)|mudou|mudanca)/, 'alterou'],
  [/^exclu/, 'excluiu'],
  [/^apag(ou|ad)/, 'apagou'],
  [/^(baix(ou|ad)|download)/, 'baixou'],
  [/^abr(iu|ir)/, 'abriu'],
  [/^(falh|erro)/, 'falhou'],
];
// Separa o que a pessoa digitou em palavras e diz a que cada uma pode se referir.
// dic = { campos: [['estagiarios.telefone', 'Telefone']], colecoes: [['estagiarios', 'Estagiários estagiário']] }
export const palavras = (texto, dic) => {
  // Um telefone digitado com espaços é uma palavra só.
  const l = String(texto)
    .trim()
    .replace(/(\(\d{2}\)|\b\d{2})[\s-]*\d{4,5}[\s-]?\d{4}\b|\b0800[\s-]?\d{3}[\s-]?\d{4}\b/g, x => x.replace(/\D/g, ''))
    .split(/\s+/)
    .filter(Boolean);
  const uteis = l.filter(p => !LIGACAO.includes(simples(p)));
  return (uteis.length ? uteis : l).slice(0, 10).map(p => {
    const s = simples(p),
      raiz = s.replace(/s$/, ''),
      acha = t =>
        simples(t)
          .split(/[^a-z0-9-]+/)
          .some(x => x.startsWith(raiz)),
      letras = /^[a-z-]{3,}$/.test(s);
    const data = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?$/.exec(p),
      mes = /^(\d{1,2})\/(\d{4})$/.exec(p),
      d2 = x => x.padStart(2, '0');
    const numeros = p.replace(/\D/g, '');
    return {
      t: data ? `${data[3] || ''}-${d2(data[2])}-${d2(data[1])}` : mes ? `${mes[2]}-${d2(mes[1])}-` : p.slice(0, 100),
      // Só vale como telefone ou CEP o que tem ao menos 4 números, não é ano nem data.
      n: /^[\d().+-]+$/.test(p) && numeros.length > 3 && !/^(19|20)\d\d(-\d\d-\d\d)?$/.test(p) ? numeros.slice(0, 20) : '',
      campos: letras ? dic.campos.filter(c => acha(c[1])).map(c => c[0]) : [],
      colecoes: letras ? dic.colecoes.filter(c => acha(c[1])).map(c => c[0]) : [],
      acoes: ACOES.filter(a => a[0].test(s)).map(a => a[1]),
      digitado: p,
    };
  });
};
// Pedaços [início, fim] do texto em que alguma palavra aparece.
export const trechos = (texto, ps) => {
  const s = simples(texto),
    r = [];
  for (const p of ps) {
    const alvo = simples(p.digitado);
    for (let i = s.indexOf(alvo); i >= 0; i = s.indexOf(alvo, i + alvo.length)) r.push([i, i + alvo.length]);
    if (p.n) for (const m of s.matchAll(new RegExp([...p.n].join('\\D{0,2}'), 'g'))) r.push([m.index, m.index + m[0].length]);
  }
  return r
    .sort((a, b) => a[0] - b[0])
    .reduce((l, x) => {
      const u = l.at(-1);
      if (u && x[0] <= u[1]) u[1] = Math.max(u[1], x[1]);
      else l.push([...x]);
      return l;
    }, []);
};
