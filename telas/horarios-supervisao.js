// Horários em que o administrador recebe supervisões.
import { fecha } from '../base/dialogo.js?v=86';
import { esc, toast } from '../base/dom.js?v=86';
import { abreDialogo, acoes, aoEnviar } from '../base/formulario.js?v=86';
import { lido } from './lido.js?v=86';

// Padrão de quem ainda não mudou nada. O mesmo de privado.supervisao_regra no banco.
const REGRA = { dias: ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta'], inicio: '08:00', fim: '18:00', duracao: 50 };
export async function formRegra() {
  const salva = await lido.sistema.supRegra(),
    r = { ...REGRA, ...salva?.dados };
  abreDialogo(
    `<form><h2 id="dt">Horários de supervisão</h2><p>Os estagiários só veem os horários livres deste período.</p><fieldset><div class="f w" role="group" aria-label="Dias">Dias<div class="chk">${[...REGRA.dias, 'Sábado'].map(d => `<label><input type="checkbox" name="dias" value="${d}" ${r.dias.includes(d) ? 'checked' : ''}>${d}</label>`).join('')}</div></div><label class="f">Das<input name="inicio" type="time" required value="${esc(r.inicio)}"></label><label class="f">Até<input name="fim" type="time" required value="${esc(r.fim)}"></label><label class="f">Duração em minutos<input name="duracao" type="number" required min="15" max="240" step="5" value="${+r.duracao}"></label></fieldset>${acoes('Salvar')}</form>`,
  );
  aoEnviar(async d => {
    const n = { dias: d.getAll('dias'), inicio: d.get('inicio'), fim: d.get('fim'), duracao: +d.get('duracao') },
      min = t => t.slice(0, 2) * 60 + +t.slice(3, 5);
    if (!n.dias.length) throw { m: 'Marque pelo menos um dia.' };
    if (min(n.fim) - min(n.inicio) < n.duracao) throw { m: 'O período precisa caber pelo menos uma supervisão.' };
    await lido.sistema.supRegraSalvar(n, salva?.atualizado_em ?? null);
    fecha();
    toast('Horários salvos.');
  }, 'Salvando…');
}
