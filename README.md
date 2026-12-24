# Gestão de Estágios

Site para gerir estágios de psicologia em duas clínicas (Cachoeirinha e Canoas), com portal de estudos para os estagiários.

- `index.html` contém o site inteiro.
- Os cadastros ficam no banco de dados do site publicado no Claude, não neste repositório. Aberto fora do Claude, o site só mostra os dados de exemplo.
- Só o dono e os editores leem os cadastros. Leitores veem apenas o portal de estudos.

**Nunca envie para cá planilhas, nomes ou documentos de pacientes e estagiários.**

## Envio de trabalhos para o Google Drive

O arquivo `google-script/Codigo.gs` cria a página em que os estagiários enviam trabalhos em PDF ou Word (até 10 MB). Os arquivos ficam no Drive da conta que instalar o script, separados por clínica e estagiário, e cada envio vira uma linha na planilha "Avaliação dos trabalhos".

Instalação, com a conta do Google que vai guardar os arquivos:

1. Abra https://script.google.com e crie um projeto novo.
2. Apague o conteúdo de `Código.gs`, cole o de `Codigo.gs` e salve.
3. Escolha a função `configurar` e clique em Executar. Autorize o acesso ao Drive e às Planilhas.
4. No registro de execução, copie o código da turma.
5. Em Implantar > Nova implantação > App da Web, escolha executar como "Eu" e acesso "Qualquer pessoa". Copie o endereço que termina em `/exec`.
6. No site, abra Estudos > Link de envio, cole o endereço e salve.

Para trocar o código da turma, execute `novoCodigo`. Não publique o código da turma aqui.
