<img src="build/icon.svg" width="88" alt="Ícone do Sweepwise">

# Sweepwise

Limpador de disco para Windows. Encontra **caches** (Windows, navegadores, Discord, CapCut, shaders de jogos, npm...), **restos de projetos parados**, **downloads antigos** e **pastas paradas** há meses. Cada sugestão diz **o que é e o que acontece se você apagar**, e o que você escolher vai para a **Lixeira**. Nada é apagado de vez.

**Baixar para Windows:** [instalador na página de Releases](https://github.com/IgorFornazieri/sweepwise/releases/latest)  
**Demonstração no navegador:** https://igorfornazieri.github.io/sweepwise/ (dados de exemplo, nada é apagado)

![Tela do Sweepwise](docs/tela.jpg)

## O que ele faz

- **Caches:** mede as pastas de cache conhecidas e esvazia por dentro, mantendo a pasta (o programa dono espera que ela exista).
- **Varredura completa:** passa pelos discos inteiros (C:, D:...) com andamento ao vivo e botão de cancelar, e junta tudo num só lugar:
  - caches de um catálogo com 28 tipos (`src/shared/catalog.ts`);
  - `node_modules`, `Library` do Unity e `.godot` de projetos parados (as ferramentas recriam sozinhas);
  - instaladores e arquivos compactados antigos na pasta Downloads;
  - pastas grandes paradas, agrupadas no nível mais alto (aparece `Fotos2019`, não cada subpasta dela).
- **Etiqueta em cada item:** *Seguro* (nada muda), *Atenção* (funciona, mas algo fica mais lento na primeira vez, como o cache de shaders, que os jogos recompilam) ou *Você decide* (arquivos pessoais).
- **Pastas paradas:** você escolhe uma pasta (Projetos, Downloads...) e um tempo (3 meses a 2 anos); o app lista as subpastas em que nenhum arquivo mudou nesse período.
- **Seguro por padrão:**
  - tudo vai para a Lixeira, então dá para desfazer;
  - nunca são limpos: a raiz do disco, o Windows, os Arquivos de Programas, o OneDrive, os programas instalados (lidos do registro do Windows, pela pasta de instalação ou, quando ela falta, pela pasta do desinstalador e do ícone) e as pastas pessoais (Documentos, Imagens, Vídeos, Músicas, Área de Trabalho, Downloads), mesmo se foram movidas para outro disco. A pasta que contém uma dessas também não;
  - a varredura nem entra no AppData (fora do catálogo), nas bibliotecas de jogos (Steam, Epic...) e nas extensões de editores; a pasta de cima de algo que foi pulado nunca vira sugestão, para não levar junto o que não foi olhado;
  - pasta parada com programas (`.exe`) dentro vem com o aviso de que pode ser um programa sem instalador;
  - Pastas paradas segue as mesmas regras e não procura em AppData, jogos, programas nem dentro de um projeto com `.git`;
  - `node_modules` só vira sugestão com `package.json` ao lado, e quem decide se o projeto está parado é a raiz dele (a pasta com `.git`);
  - logo antes de limpar, cada pasta é medida de novo: se apareceu um arquivo depois da busca, ela não é limpa;
  - se uma pasta e algo dentro dela forem marcados, só a pasta é enviada (o total não conta o mesmo espaço duas vezes);
  - o processo principal só aceita limpar caminhos que apareceram numa varredura e só procura pastas paradas numa pasta escolhida na janela do Windows, nunca um caminho qualquer vindo da tela. Essas travas têm testes próprios (`cleanPlan.test.ts`);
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

Para lançar uma versão: mude `version` no `package.json`, faça o commit e rode `git tag v0.2.0` e `git push origin v0.2.0`. O GitHub gera o instalador e cria o Release.

## Estrutura

```
src/
  main/       processo principal (Node.js): janela, varredura, limpeza, IPC
  preload/    ponte segura que expõe window.sweepwise para a tela
  renderer/   a tela em React (MUI + Zustand)
  shared/     tipos e regras puras usados pelos dois lados
```

## Como foi feito

Projeto desenvolvido em par com o **Claude Code** (IA da Anthropic). A ideia e o que o app precisava fazer vieram de mim; o Claude escreveu o código, os testes e o guia, explicando cada peça pelo caminho. Cada commit marca a coautoria.

O guia em [`docs/guia.html`](docs/guia.html) mostra, passo a passo, o caminho de um clique pela tela, pela ponte (preload) e pelo processo principal, e explica cada tecnologia usada.

## Licença

MIT
