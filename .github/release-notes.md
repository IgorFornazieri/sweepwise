## Como instalar

1. Baixe o **Sweepwise-Setup** (`.exe`) em *Assets*, logo abaixo.
2. Abra o arquivo. Como o instalador não tem assinatura digital paga, o Windows pode mostrar "O Windows protegeu o computador". Clique em **Mais informações** e depois em **Executar assim mesmo**.
3. Clique em Instalar. Um atalho do Sweepwise aparece na Área de Trabalho.

## O que ele faz

- **Novo na 0.4.1:** protege também os programas que não informam a pasta de instalação ao Windows (a pasta vem do desinstalador ou do ícone); avisa quando uma pasta parada tem programas (.exe) dentro; Pastas paradas segue as mesmas regras da varredura completa e não procura em AppData, jogos, programas nem dentro de um projeto com .git; .ssh, .aws e Saved Games ficam protegidas.
- **Na 0.4 (mais segurança, a partir de uma revisão de código):** não sugere mais pastas que contêm jogos, programas instalados, OneDrive ou pastas pessoais (mesmo movidas para outro disco); confere cada pasta de novo logo antes de limpar; `node_modules` só sai se o projeto inteiro estiver parado; respeita os discos marcados; "Marcar só os seguros" desmarca o resto; Pastas paradas ganhou o botão Cancelar.
- **Na 0.3:** o app agora se chama **Sweepwise** e ganhou visual novo: tema escuro, barra lateral, anel de varredura animado, resumo "Dá para liberar até" e o botão "Marcar só os seguros".
- **Varredura completa:** passa pelos discos inteiros e junta caches, restos de projetos parados (node_modules, Library do Unity, .godot), downloads antigos e pastas paradas.
- **Cada item explica o que é e o que acontece se apagar**, com uma etiqueta: *Seguro*, *Atenção* (ex.: cache de shaders, que os jogos recompilam) ou *Você decide*.
- **Caches:** 28 tipos conhecidos, como Windows, navegadores, Discord, Spotify, CapCut, Steam, shaders da NVIDIA/AMD/DirectX, npm e VS Code.
- **Pastas paradas:** você escolhe uma pasta e um tempo; ele mostra as subpastas em que nada mudou nesse período.
- Tudo vai para a **Lixeira**, então dá para restaurar.

Quer ver antes de instalar? Teste a [demonstração no navegador](https://igorfornazieri.github.io/sweepwise/).
