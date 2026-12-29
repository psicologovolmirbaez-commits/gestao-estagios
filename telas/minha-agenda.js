// "Minha agenda", do estagiário: os avisos de supervisão e a agenda.
import { telaDaAgenda } from './agenda.js?v=67';
import { avisoSup, guardaVistas } from './avisos-supervisao.js?v=67';
import { espera, lido } from './lido.js?v=67';

export const agenda = () => {
  guardaVistas();
  return telaDaAgenda(espera, avisoSup());
};
export const acaoAgenda = () =>
  /específico/i.test(lido.semana?.tipo || '') && lido.semana.supervisoes ? '<button class="pri" data-sup="1">Pedir supervisão</button>' : '';
