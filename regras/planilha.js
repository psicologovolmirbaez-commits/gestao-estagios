// Texto de uma planilha CSV, com ponto e vírgula, que o Excel em português abre direto.
// O apóstrofo impede que um texto começado por =, +, - ou @ vire fórmula.
const celula = v => {
  v = String(v ?? '');
  if (/^[=+\-@]/.test(v)) v = "'" + v;
  return '"' + v.replace(/"/g, '""') + '"';
};
export const planilha = linhas => '\ufeff' + linhas.map(l => l.map(celula).join(';')).join('\r\n');
