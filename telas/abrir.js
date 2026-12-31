// Lê do servidor o que a tela precisa e pinta quando chega.
import { hoje, iso, segunda } from '../base/datas.js?v=85';
import { estado, pinta } from '../base/estado.js?v=85';
import { textoDoErro } from '../base/formulario.js?v=85';
import { cumpridas } from '../regras/estagio.js?v=85';
import { conexao } from '../servicos/conexao.js?v=85';
import { leAgenda } from './agenda.js?v=85';
import { lido } from './lido.js?v=85';

// Os relatórios que esperam alguém aparecem no calendário e na agenda do aluno. A leitura não segura a tela; se falhar, ela segue sem o aviso.
const VALE = 60000;
let lidosEm = 0;
export async function leRelatorios() {
  if (lido.relatorios && Date.now() - lidosEm < VALE) return;
  const n = vez,
    antes = lidosEm;
  lidosEm = Date.now();
  try {
    lido.sistema ||= await conexao.use('sistema');
    const r = await lido.sistema.relatorios();
    // Se outra tela leu os relatórios enquanto isso, vale a leitura dela.
    if (lido.relatorios && n !== vez) return;
    lido.relatorios = r;
    if (['semana', 'agenda'].includes(estado.tela)) pinta();
  } catch (_) {
    lidosEm = antes;
  }
}
// Se a pessoa já foi para outra tela, a resposta antiga é ignorada.
let vez = 0;
// "quieto" é a leitura que ninguém pediu: se falhar, fica o que já estava na tela.
export async function abrir(view, quieto) {
  lido.sistema ||= await conexao.use('sistema').catch(() => null);
  if (!lido.sistema) return;
  const n = ++vez;
  if (!quieto) lido.erro = '';
  try {
    if (view === 'convites') {
      const r = await Promise.all([lido.sistema.convites(), lido.sistema.politica(), lido.sistema.entradaLigada()]);
      if (n !== vez) return;
      [lido.convites, lido.politica, lido.ligada] = r;
    } else if (view === 'horas') {
      const r = await lido.sistema.horas();
      if (n !== vez) return;
      lido.horas = r;
    } else if (view === 'dados') {
      lido.dados = null;
      const r = await Promise.all(estado.acesso ? [lido.sistema.meusDados()] : [lido.sistema.meusDados(), lido.sistema.horas(), lido.sistema.semana(hoje())]);
      if (n !== vez) return;
      lido.erro = '';
      lido.dados = r[0];
      if (estado.acesso) return pinta();
      lido.horas = r[1];
      lido.cumpridas = cumpridas(lido.horas, r[2], hoje());
    } else if (view === 'agenda') {
      const r = await leAgenda(
        lido.sistema,
        () => n === vez,
        () => pinta(),
      );
      if (n !== vez) return;
      lido.semana = r;
      lido.tipo = r.tipo;
    } else if (view === 'meus') {
      const r = await Promise.all([
        lido.sistema.relatorios(),
        lido.tipo || estado.acesso?.tipo || lido.sistema.semana(iso(segunda(estado.semana))).then(s => s.tipo),
      ]);
      if (n !== vez) return;
      [lido.relatorios, lido.tipo] = r;
    } else {
      const r = await lido.sistema.relatorios();
      if (n !== vez) return;
      lido.relatorios = r;
    }
    lido.erro = '';
  } catch (x) {
    if (n !== vez) return;
    if (quieto) return;
    lido.erro = textoDoErro(x);
  }
  pinta();
}
