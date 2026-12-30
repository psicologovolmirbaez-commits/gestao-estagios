// Os dois diálogos da página: "dlg", para fichas e formulários, e "dlg2", por cima dele, para confirmações.
import { $ } from './dom.js?v=78';
import { estado } from './estado.js?v=78';

export const fecha = () => {
  estado.edicao = estado.ficha = null;
  $('dlg2').close();
  $('dlg').close();
};
$('dlg').addEventListener('close', () => {
  estado.edicao = estado.ficha = null;
});
