<img src="build/icon.svg" width="88" alt="Ícone do Sweepwise">

# Sweepwise

Limpador de disco para Windows. Encontra **caches** (Windows, navegadores, Discord, CapCut, shaders de jogos, npm...), **restos de projetos parados**, **downloads antigos** e **pastas paradas** há meses. Cada sugestão diz **o que é e o que acontece se você apagar**, e o que você escolher vai para a **Lixeira**. Nada é apagado de vez.

**Baixar para Windows:** [instalador na página de Releases](https://github.com/IgorFornazieri/sweepwise/releases/latest)  
**Demonstração no navegador:** https://igorfornazieri.github.io/sweepwise/ (dados de exemplo, nada é apagado)

![Tela do Sweepwise](docs/tela.jpg)

## O que ele faz

- **Caches:** mede as pastas de cache conhecidas e esvazia por dentro, mantendo a pasta (o programa dono espera que ela exista).
- **Varredura completa:** passa pelos discos inteiros (C:, D:...) com andamento ao vivo e botão de cancelar, e junta tudo num só lugar:
  - caches do catálogo de caches conhecidos (`src/shared/catalog.ts`);
  - `node_modules`, `Library` do Unity e `.godot` de projetos parados (as ferramentas recriam sozinhas);
  - instaladores e arquivos compactados antigos na pasta Downloads;
  - pastas grandes paradas, agrupadas no nível mais alto (aparece `Fotos2019`, não cada subpasta dela).
- **Etiqueta em cada item:**
  - *Seguro*: o programa dono recria sozinho e nada que você fez se perde (ex.: arquivos temporários, cache do npm). Pode ficar mais lento na primeira vez.
  - *Atenção*: dá para recriar, mas custa algo: tempo (o Unity reimporta o projeto, os jogos recompilam shaders), internet (`npm install` baixa tudo de novo) ou um login. Os restos de projeto (`node_modules`, `Library`, `.godot`) ficam aqui.
  - *Você decide*: arquivos que podem ser seus (pastas paradas, downloads antigos). O app não sabe se você ainda precisa deles.
- **Pastas paradas:** você escolhe uma pasta (Projetos, Downloads...) e um tempo (3 meses a 2 anos); o app lista as subpastas em que nenhum arquivo mudou nesse período.
- **Seguro por padrão:**
  - tudo vai para a Lixeira, então dá para desfazer;
  - nunca são limpos: a raiz do disco, o Windows, os Arquivos de Programas, o OneDrive, os programas instalados (lidos do registro do Windows, pela pasta de instalação ou, quando ela falta, pela pasta do desinstalador e do ícone) e as pastas pessoais em si (Documentos, Imagens, Vídeos, Músicas, Área de Trabalho, Downloads), mesmo se foram movidas para outro disco. A pasta que contém uma dessas também não. **Subpastas** das pastas pessoais podem aparecer (ex.: `Documentos\\Backup 2019`), sempre como *Você decide*;
  - a varredura nem entra no AppData (só os caches do catálogo, inclusive os que ficam dentro da pasta de um programa, como o cache do Discord), nas bibliotecas de jogos (Steam, Epic...) e nas extensões de editores; a pasta de cima de algo que foi pulado nunca vira sugestão, para não levar junto o que não foi olhado;
  - pasta parada com programas (`.exe`) dentro vem com o aviso de que pode ser um programa sem instalador;
  - Pastas paradas segue as mesmas regras e não procura em AppData, jogos, programas nem dentro de um projeto com `.git`;
  - `node_modules` só vira sugestão com `package.json` ao lado, e quem decide se o projeto está parado é a raiz de fora dele (a pasta com `.git`, ou a raiz de um monorepo); um `.git` no perfil do usuário ou na raiz do disco não conta;
  - "parado" olha a data de mudança e a de criação de cada arquivo e a data de cada pasta, então uma pasta montada ou renomeada há pouco não aparece, mesmo com arquivos antigos dentro. Uma pasta que só é **lida** (biblioteca de músicas, programa portátil) pode aparecer: por isso pastas paradas são sempre *Você decide*, e as que têm `.exe` vêm com aviso;
  - o tamanho mostrado é o espaço que volta ao disco: arquivos com hard link (como o `node_modules` do pnpm) e arquivos só na nuvem (Dropbox, Google Drive) não contam;
  - logo antes de limpar, cada pasta é medida de novo com as mesmas regras e precisa estar **exatamente como na busca**: mesmo caminho real, mesmo número de arquivos, mesmo tamanho e nada mais novo. Assim não importa como algo entrou (arquivo novo, movido, ou copiado com as datas antigas preservadas, como faz o robocopy) nem se uma pasta do caminho virou atalho (junção) para outro lugar: ela não é limpa;
  - os caches mudam sozinhos por dentro, então para eles a conferência olha o lugar: se o cache virou atalho para outra pasta depois da busca, nada é esvaziado;
  - quando o Windows não deixa mandar algo para a Lixeira (pen drive, unidade de rede, item grande demais), o Electron cancela em vez de apagar de vez, e o app conta como falha;
  - nomes que o Windows "corta" (espaço ou ponto no fim, como `Projeto `) e nomes de dispositivo (`CON`, `NUL`...) nunca são limpos, porque a Lixeira poderia acertar outra pasta;
  - se uma pasta e algo dentro dela forem marcados, só a pasta é enviada (o total não conta o mesmo espaço duas vezes);
  - o processo principal só aceita limpar caminhos que apareceram numa varredura e só procura pastas paradas numa pasta escolhida na janela do Windows, nunca um caminho qualquer vindo da tela. Essas travas ficam em `src/main/session.ts`, sem depender do Electron, e são testadas de ponta a ponta em `session.test.ts` (pasta não escolhida, prazo inválido, junção, Cancelar, limpeza durante uma busca);
  - a tela roda isolada do Node.js (`contextIsolation`, `sandbox`) e só enxerga as funções expostas pelo preload.

## Tecnologias

| Peça | Para que serve aqui |
|---|---|
| **Electron** | Transforma a tela web num programa de Windows e dá acesso ao disco pelo Node.js |
| **React + TypeScript** | A tela, com tipos compartilhados entre a tela e o processo principal |
| **Vite / electron-vite** | Compila e serve o código em desenvolvimento, com recarga instantânea |
| **MUI (Material UI)** | Componentes prontos (botões, campos, diálogos) com um tema escuro próprio; fontes Geist e Geist Mono embutidas |
| **Zustand** | Estado global da tela (itens, seleção, carregando) |
| **Vitest + Testing Library** | Testes automáticos das regras, da limpeza, da varredura, da store e de componentes |
| **GitHub Actions + Pages** | Roda os testes a cada push e publica a demonstração web |
| **electron-builder** | Gera o instalador `.exe` (o GitHub Actions publica em Releases a cada tag `v*`) |

## Como rodar

```bash
npm install
npm run dev        # abre o app Electron em modo desenvolvimento
npm test           # roda os testes
npm run dev:web    # abre só a tela no navegador, com dados de exemplo
npm run dist:win   # gera o instalador em dist/
```

Para lançar uma versão: mude `version` no `package.json`, escreva o "Novo na X.Y.Z" em `.github/release-notes.md`, faça o commit, espere o CI passar e rode `git tag vX.Y.Z` e `git push origin vX.Y.Z`. O GitHub testa, gera o instalador, abre o app empacotado para ver se ele sobe (`--smoke-test`) e cria o Release com o `.exe`, o `SHA256SUMS.txt` e uma atestação de origem.

Para conferir um download: `gh attestation verify Sweepwise-Setup-X.Y.Z.exe --repo IgorFornazieri/sweepwise`.

## Estrutura

```
src/
  main/       processo principal (Node.js)
    session.ts      as travas: o que pode ser buscado e limpo (testável sem Electron)
    ipc.ts          liga a sessão aos canais do Electron
    scanner.ts      Caches e Pastas paradas; fullScan.ts: varredura completa
    changeGuard.ts  a conferência logo antes de limpar; cleaner.ts: a limpeza
    validate.ts     confere o que chega da tela
  preload/    ponte segura que expõe window.sweepwise para a tela
  renderer/   a tela em React (MUI + Zustand)
  shared/     tipos, regras puras, catálogo, nomes dos canais e códigos de erro
```

## Como foi feito

Projeto desenvolvido em par com o **Claude Code** (IA da Anthropic). A ideia e o que o app precisava fazer vieram de mim; o Claude escreveu o código, os testes e o guia, explicando cada peça pelo caminho. Cada commit marca a coautoria.

O guia em [`docs/guia.html`](docs/guia.html) mostra, passo a passo, o caminho de um clique pela tela, pela ponte (preload) e pelo processo principal, e explica cada tecnologia usada.

## Licença

[MIT](LICENSE)
