## Como instalar

1. Baixe o **Sweepwise-Setup** (`.exe`) em *Assets*, logo abaixo.
2. Abra o arquivo. Como o instalador não tem assinatura digital paga, o Windows pode mostrar "O Windows protegeu o computador". Clique em **Mais informações** e depois em **Executar assim mesmo**.
3. Clique em Instalar. Um atalho do Sweepwise aparece na Área de Trabalho.

## Se você instalou a 0.3.1 ou anterior numa pasta escolhida por você

Até a 0.3.1 o instalador deixava escolher a pasta, e o desinstalador antigo apaga a pasta inteira. Antes de instalar esta versão, confira se o Sweepwise ficou numa pasta só dele (o padrão é `%LOCALAPPDATA%\Programs\Sweepwise`). Se você escolheu uma pasta com outros arquivos (ex.: `D:\Programas`), tire seus arquivos de lá antes, porque a atualização roda o desinstalador antigo.

## Conferir o download

Junto do instalador vem o `SHA256SUMS.txt` e uma atestação do GitHub que prova de qual commit ele saiu:

    gh attestation verify Sweepwise-Setup-0.5.1.exe --repo IgorFornazieri/sweepwise

## O que ele faz

- **Novo na 0.5.1:** a conferência antes de limpar exige o item exatamente como na busca (mesmo número de arquivos e mesmo tamanho), então arquivos copiados com as datas antigas preservadas também fazem a limpeza ser recusada; um cache que virou atalho para outra pasta depois da busca não é mais esvaziado; o tamanho mostrado é o espaço que volta ao disco (hard links e arquivos só na nuvem não contam); pastas com espaço ou ponto no fim do nome nunca são limpas.
- **Na 0.5.0 (segunda revisão de código, 55 itens):** uma pasta montada ou renomeada há pouco não aparece mais como parada, mesmo com arquivos antigos; a conferência antes de limpar pega arquivos antigos movidos para dentro e atalhos (junções) criados depois da busca, e mede com as mesmas regras da busca; submódulos e monorepos são avaliados pela raiz de fora; um projeto com uma parte que não foi lida não tem restos sugeridos; um `.git` no perfil não trava a busca; restos de projeto (`node_modules`, `Library`) passaram para *Atenção*; um erro de leitura não some mais em silêncio; o OneDrive movido com junção fica protegido também pelo caminho real; os testes rodam no Windows e no Linux e o app empacotado é aberto antes de cada Release.
- **Novo na 0.4.1:** protege também os programas que não informam a pasta de instalação ao Windows (a pasta vem do desinstalador ou do ícone); avisa quando uma pasta parada tem programas (.exe) dentro; Pastas paradas segue as mesmas regras da varredura completa e não procura em AppData, jogos, programas nem dentro de um projeto com .git; .ssh, .aws e Saved Games ficam protegidas.
- **Na 0.4 (mais segurança, a partir de uma revisão de código):** não sugere mais pastas que contêm jogos, programas instalados, OneDrive ou pastas pessoais (mesmo movidas para outro disco); confere cada pasta de novo logo antes de limpar; `node_modules` só sai se o projeto inteiro estiver parado; respeita os discos marcados; "Marcar só os seguros" desmarca o resto; Pastas paradas ganhou o botão Cancelar.
- **Na 0.3:** o app agora se chama **Sweepwise** e ganhou visual novo: tema escuro, barra lateral, anel de varredura animado, resumo "Dá para liberar até" e o botão "Marcar só os seguros".
- **Varredura completa:** passa pelos discos inteiros e junta caches, restos de projetos parados (node_modules, Library do Unity, .godot), downloads antigos e pastas paradas.
- **Cada item explica o que é e o que acontece se apagar**, com uma etiqueta: *Seguro*, *Atenção* (ex.: cache de shaders, que os jogos recompilam) ou *Você decide*.
- **Caches:** um catálogo de caches conhecidos, como Windows, navegadores, Discord, Spotify, CapCut, Steam, shaders da NVIDIA/AMD/DirectX, npm e VS Code.
- **Pastas paradas:** você escolhe uma pasta e um tempo; ele mostra as subpastas em que nada mudou nesse período.
- Tudo vai para a **Lixeira**, então dá para restaurar.

Quer ver antes de instalar? Teste a [demonstração no navegador](https://igorfornazieri.github.io/sweepwise/).
