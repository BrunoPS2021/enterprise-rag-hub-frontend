# Enterprise RAG Hub — Frontend

Interface web do **Enterprise RAG Hub**, construída com React, TypeScript e Vite, com suporte à área administrativa (`/admin`), testes automatizados com Vitest e Testing Library, lint com `oxlint`, integração contínua no GitHub Actions e deploy estático no Render.

## Stack principal

- **Framework & Linguagem:** React (`^19.3.1`), React DOM (`^19.3.1`) e TypeScript (`~7.1.2`)
- **Build & Dev Server:** Vite (`^8.4.5`) e `@vitejs/plugin-react` (`^6.3.1`)
- **Linting:** `oxlint` (`^1.98.0`)
- **Testes:** Vitest (`^5.1.2`), `@testing-library/react`, `@testing-library/dom`, `@testing-library/jest-dom`, `@testing-library/user-event` e `jsdom`

## Pré-requisitos

- **Node.js** e **npm** instalados no ambiente de desenvolvimento
- Backend/API do **Enterprise RAG Hub** acessível (localmente ou em ambiente remoto), caso os fluxos de consulta, diagnóstico e acesso administrativo dependam da API

## Como executar localmente

Na pasta do frontend:

```bash
cd enterprise-rag-hub-frontend
npm ci
```

### Rodar em modo de desenvolvimento

```bash
npm run dev
```

### Rodar testes

```bash
npm test
```

Para acompanhar em modo interativo (*watch*):

```bash
npm run test:watch
```

### Rodar lint e build de produção

```bash
npm run lint
npm run build
```

> Nota: O projeto utiliza `oxlint` em vez de `typescript-eslint` para evitar incompatibilidade de *peer dependencies* com o TypeScript 7.x.

## Variáveis de ambiente

Configure as variáveis de ambiente necessárias (prefixadas com `VITE_`, conforme o padrão do Vite) em um arquivo `.env` / `.env.local` durante o desenvolvimento e no painel do provedor de hospedagem em produção. Após alterar variáveis `VITE_*`, é necessário realizar um novo build/deploy para que sejam incorporadas ao bundle.

## Deploy no Render (Static Site)

O frontend é publicado como um **Static Site** no Render:

1. Conecte o repositório ao Render e defina a branch principal.
2. Configure o **Root Directory** como `enterprise-rag-hub-frontend`.
3. Configure o **Build Command**:
   ```bash
   npm ci && npm run build
   ```
4. Configure o **Publish Directory**:
   ```text
   dist
   ```
5. Adicione as variáveis de ambiente `VITE_*` necessárias na aba de ambiente do serviço.

### Regra de Rewrite para rotas SPA (`/admin`, etc.)

Como a aplicação possui rotas no cliente (como `/admin`), configure uma regra de **Rewrite** no Render para que acessos diretos ou atualizações de página em rotas secundárias retornem o `index.html`:

- **Source:** `/*`
- **Destination:** `/index.html`
- **Action:** `Rewrite`

## Integração contínua (GitHub Actions)

O fluxo de CI do repositório executa a instalação limpa das dependências (`npm ci`), validações de lint/testes e o build do frontend a cada alteração enviada ao GitHub.