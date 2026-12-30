// Cópia de segurança: confere o arquivo e separa o que falta ou mudou em relação aos cadastros atuais.
// Só a cópia do formato atual é restaurada. Mudou o formato dos cadastros no banco, aumente o número.
export const FORMATO_COPIA = 'gestao-de-estagios',
  VERSAO_COPIA = 6;

// Diz "versao" quando é de outra versão do sistema, "ruim" quando não é uma cópia, ou nada quando serve.
export function defeitoDaCopia(j, colecoes) {
  if (j?.formato === FORMATO_COPIA && j.versao !== VERSAO_COPIA) return 'versao';
  const certo = x =>
    x && colecoes.includes(x.colecao) && /^[A-Za-z0-9_-]{1,80}$/.test(x.id) && x.dados && typeof x.dados === 'object' && !Array.isArray(x.dados);
  return j?.formato !== FORMATO_COPIA || !Array.isArray(j.registros) || !j.registros.every(certo) ? 'ruim' : '';
}

// Compara sem depender da ordem dos campos, que o banco não guarda.
const emOrdem = o =>
  Array.isArray(o)
    ? o.map(emOrdem)
    : o && typeof o === 'object'
      ? Object.fromEntries(
          Object.keys(o)
            .sort()
            .map(k => [k, emOrdem(o[k])]),
        )
      : o;
const igual = (a, b) => JSON.stringify(emOrdem(a)) === JSON.stringify(emOrdem(b));
export function compara(registros, atuais) {
  const chave = x => x.colecao + '/' + x.id,
    tem = new Map(atuais.map(x => [chave(x), x.dados]));
  return { novos: registros.filter(x => !tem.has(chave(x))), mudados: registros.filter(x => tem.has(chave(x)) && !igual(tem.get(chave(x)), x.dados)) };
}

// A cópia principal é a do Drive. O lembrete só aparece depois de três meses sem nenhuma. "ultima" é nula quando nunca houve e indefinida enquanto não se sabe.
const MESES_SEM_COPIA = 3;
export function lembreteDaCopia(ultima, agora = new Date()) {
  if (ultima === undefined) return '';
  if (!ultima) return 'Cópia de segurança';
  const u = new Date(ultima),
    n = (agora.getFullYear() - u.getFullYear()) * 12 + agora.getMonth() - u.getMonth() - (agora.getDate() < u.getDate() ? 1 : 0);
  return n < MESES_SEM_COPIA ? '' : `Cópia de segurança (há ${n} meses)`;
}
