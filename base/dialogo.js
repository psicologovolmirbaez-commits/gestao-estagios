// Os dois diálogos da página: "dlg", para fichas e formulários, e "dlg2", por cima dele, para confirmações.
import { $ } from './dom.js?v=86';
import { estado } from './estado.js?v=86';

export const fecha = () => {
  estado.edicao = estado.ficha = null;
  $('dlg2').close();
  $('dlg').close();
};
// O navegador avisa que a janela fechou um pouco depois, e o Safari demora mais: se outra já abriu, o aviso é da anterior e não vale.
$('dlg').addEventListener('close', () => {
  if ($('dlg').open) return;
  estado.edicao = estado.ficha = null;
});
