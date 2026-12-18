# Faxina 🧹

Limpador de disco para Windows. Encontra **caches** (arquivos temporários do Windows, npm, Chrome, Edge, VS Code...) e **pastas paradas** há meses, mostra quanto cada um ocupa e manda o que você escolher para a **Lixeira**. Nada é apagado de vez.

**Demonstração no navegador:** https://SEU-USUARIO.github.io/faxina/ (dados de exemplo, nada é apagado)

![Tela do Faxina](docs/tela.jpg)

## O que ele faz

- **Caches:** mede as pastas de cache conhecidas e esvazia por dentro, mantendo a pasta (o programa dono espera que ela exista).
- **Pastas paradas:** você escolhe uma pasta (Projetos, Downloads...) e um tempo (3 meses a 2 anos); o app lista as subpastas em que nenhum arquivo mudou nesse período.
- **Seguro por padrão:**
  - tudo vai para a Lixeira, então dá para desfazer;
  - raiz do disco, Windows, Arquivos de Programas e as pastas principais do usuário são bloqueados;
  - o processo principal só aceita limpar caminhos que apareceram numa varredura, nunca um caminho qualquer vindo da tela;
  - a tela roda isolada do Node.js (`contextIsolation`, `sandbox`) e só enxerga 5 funções expostas pelo preload.

## Tecnologias

| Peça | Para que serve aqui |
|---|---|
| **Electron** | Transforma a tela web num programa de Windows e dá acesso ao disco pelo Node.js |
| **React + TypeScript** | A tela, com tipos compartilhados entre a tela e o processo principal |
| **Vite / electron-vite** | Compila e serve o código em desenvolvimento, com recarga instantânea |
| **MUI (Material UI)** | Componentes prontos: lista, abas, caixas de diálogo, botões |
| **Zustand** | Estado global da tela (itens, seleção, carregando) |
| **Vitest + Testing Library** | Testes automáticos das regras, da limpeza, da varredura, da store e de componentes |
| **GitHub Actions + Pages** | Roda os testes a cada push e publica a demonstração web |
| **electron-builder** | Gera o instalador `.exe` |

## Como rodar

```bash
npm install
npm run dev        # abre o app Electron em modo desenvolvimento
npm test           # roda os testes
npm run dev:web    # abre só a tela no navegador, com dados de exemplo
npm run dist:win   # gera o instalador em dist/
```

## Estrutura

```
src/
  main/       processo principal (Node.js): janela, varredura, limpeza, IPC
  preload/    ponte segura que expõe window.faxina para a tela
  renderer/   a tela em React (MUI + Zustand)
  shared/     tipos e regras puras usados pelos dois lados
```

## Licença

MIT
