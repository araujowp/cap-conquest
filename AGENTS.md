Crie um jogo online 2D de pontinhos (territory capture) para dois jogadores em dispositivos separados, pronto para deploy no GitHub Pages e integrado ao Supabase (plano gratuito).

## 1. Stack e Infraestrutura
- **Frontend:** React + Vite + TypeScript.
- **Tipagem:** Ative `strict: true` no `tsconfig.json`. Use `.tsx` para arquivos com JSX e `.ts` para os demais módulos TypeScript.
- **Runtime:** Node.js 22.24.0.
- **Estilização:** Tema escuro, layout moderno e responsivo (mobile-first e desktop).
- **Backend/Realtime:** Supabase (Postgres + Realtime + Edge Functions/RPC se necessário).
- **Hospedagem:** GitHub Pages (configure `base` no `vite.config.ts` e workflow/variáveis de ambiente para as chaves públicas do Supabase).
- **Codificação:** Todos os arquivos devem usar UTF-8 sem BOM.
- **Ambiente:** Use Node.js 22.24.0 para desenvolvimento, scripts e deploy.

## 2. Regras do Jogo
- **Tabuleiro:** Grade retangular de pontos **7×9**, com margens generosas e área de toque/clique espaçada para facilitar o uso em celulares.
- **Conexões:** Apenas linhas horizontais e verticais entre pontos adjacentes (sem diagonais).
- **Fechamento de área:** Aceita **qualquer formato fechado** (não apenas quadrados 1×1).
- **Ao fechar uma área:**
  - O jogador ganha uma jogada extra.
  - Todos os pontos internos à área fechada ficam **bloqueados**.
  - Apenas conexões externas na borda da área permanecem permitidas.
- **Critério de vitória:**
  1. Vence quem conquistar a **maior área única** (maior região contígua/polígono fechado).
  2. Em caso de empate, desempata pela **área total** conquistada.
  3. Se ambas forem iguais, a partida termina em empate.
- **Relógio da partida:** Cada jogador começa com **1 minuto (60 segundos)** de tempo total. Apenas o relógio do jogador da vez é decrementado, como no xadrez. Quando o relógio chegar a `00:00`, esse jogador perde automaticamente.

## 3. Arquitetura, Matchmaking e Sincronização
- **Matchmaking:** Fila de espera no Supabase processada a cada **1 segundo**, pareando dois jogadores automaticamente em uma nova sala.
- **Controle de tempo:** Os dois relógios individuais devem ser **controlados e consultados diretamente no servidor**. Use timestamps do servidor (`turn_started_at` / `turn_deadline`) para sincronizar a UI e validar timeout. O relógio continua correndo durante desconexões ou quando o navegador é fechado.
- **Troca de vez:** Uma jogada válida pausa o relógio do jogador atual e inicia imediatamente o relógio do adversário. O tempo restante é preservado ao receber a vez novamente. Não há acréscimo de tempo por jogada.
- **Início da partida:** Depois do pareamento, exiba uma contagem regressiva de 3 segundos. O relógio do primeiro jogador começa somente após essa contagem.
- **Sincronização de jogadas:** Via Supabase Realtime, garantindo que ambos os dispositivos vejam o estado exato do tabuleiro, bloqueio de pontos internos, placar e resultado final.

## 4. Interface e Telas (UI/UX)
- **Tema escuro e responsivo**, com visual limpo e bom contraste para as cores de cada jogador.
- **Tela de espera / Matchmaking:** Feedback claro de que está buscando oponente (fila a cada 1s) e botão para cancelar busca.
- **Tela de jogo:**
  - **Parte superior:** Placar exibindo os dois jogadores, indicação de quem está na vez, **maior área única** e **área total** de cada um.
  - **Centro:** Tabuleiro 7×9 com destaque visual para linhas recém-jogadas, áreas fechadas preenchidas com a cor do dono e pontos internos visualmente bloqueados/desabilitados.
  - **Parte inferior:** Barra de progresso do tempo restante do jogador da vez, sincronizada com o servidor. Os dois relógios individuais permanecem visíveis no placar.
- **Tela de fim de partida:** Exibição clara do vencedor (ou empate), motivo (pontuação final ou tempo esgotado), resumo da maior área única e área total, e botão para jogar novamente.

### 4.1 Padrão visual obrigatório

Antes de criar ou alterar uma tela, consulte o layout correspondente em `docs/design/`. Use essas imagens como padrão visual e compare a interface com elas ao revisar o resultado.

- [Tela de espera](docs/design/matchmaking-screen-layout.png) — mantenha os cartões dos jogadores no topo, o indicador circular de busca sobre a grade, o tempo de espera, a dica e o botão de cancelar.
- [Tela de jogo](docs/design/game-screen-layout.png) — mantenha a indicação da vez e o placar acima do tabuleiro 7×9, as áreas conquistadas com preenchimento translúcido, a barra de tempo e o botão de sair abaixo da grade.

Preserve o fundo azul-escuro, o azul-ciano do jogador 1, o vermelho-rosado do jogador 2, o brilho das linhas e os cantos arredondados. Aplique a mesma linguagem visual às telas sem layout próprio, incluindo o resultado da partida.

Adapte dimensões e espaçamentos ao celular e ao desktop, mantendo a hierarquia visual, a legibilidade e as áreas de toque. Implemente os elementos com componentes interativos. Os textos de estado, tempos e placares das imagens são exemplos e devem refletir os dados reais da partida.

## 5. Estrutura e Entregáveis
1. **Banco de dados (`supabase/schema.sql`):** Tabelas (`matchmaking_queue`, `rooms`, `moves`), índices, políticas RLS e funções SQL (RPC) para pareamento, registro seguro de jogadas e verificação de timeout no servidor.
2. **Motor de regras (`src/game/`):** Módulo desacoplado da UI responsável por validar conexões sem diagonais, detectar qualquer formato fechado no tabuleiro 7×9, identificar e bloquear pontos internos, calcular maior área única e área total e determinar o vencedor.
3. **Camada de serviço (`src/services/`):** Integração com o cliente Supabase, polling/processamento da fila a cada 1 segundo, assinatura Realtime da sala e sincronização dos relógios individuais com o servidor.
4. **Componentes de UI (`src/components/`):** Tela de espera, placar superior, tabuleiro interativo responsivo, barra de progresso inferior e modal/tela de resultado.
5. **Configuração:** `.env.example` (com `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY`), `.editorconfig` (UTF-8 sem BOM) e `README.md` com instruções de setup do Supabase e deploy no GitHub Pages.

## 5.1 Estrutura oficial de pastas

Use a seguinte estrutura como referência para todos os arquivos do projeto:

```text
cap-conquest/
├── .github/workflows/deploy.yml
├── docs/
│   └── design/
│       ├── game-screen-layout.png
│       └── matchmaking-screen-layout.png
├── public/
├── src/
│   ├── assets/
│   ├── components/
│   │   ├── GameBoard/
│   │   ├── GameOver/
│   │   ├── Matchmaking/
│   │   ├── Scoreboard/
│   │   └── TurnTimer/
│   ├── game/
│   ├── hooks/
│   ├── layouts/
│   ├── pages/
│   ├── services/
│   ├── styles/
│   ├── types/
│   ├── App.tsx
│   └── main.tsx
├── supabase/
│   ├── migrations/
│   ├── functions/
│   └── schema.sql
├── .editorconfig
├── .env.example
├── .gitignore
├── AGENTS.md
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts
└── README.md
```

Responsabilidades dos diretórios:

- `src/game/`: motor de regras do tabuleiro, captura, geometria, pontuação e vitória, sem dependência da interface.
- `src/services/`: cliente Supabase, matchmaking, salas e sincronização Realtime.
- `src/hooks/`: hooks React que conectam serviços e estado às telas.
- `src/components/`: componentes visuais reutilizáveis do jogo.
- `src/pages/`: telas principais da aplicação.
- `src/layouts/`: estruturas de layout compartilhadas.
- `src/styles/`: estilos globais e tema visual.
- `src/types/`: tipos compartilhados do banco e do jogo.
- `supabase/migrations/`: alterações versionadas do banco de dados.
- `supabase/functions/`: funções de servidor para matchmaking e validação de timeout.
- `docs/design/`: referências visuais e decisões de design do projeto.
- `public/`: arquivos públicos estáticos que não dependem do código React.

Mantenha cada arquivo no diretório correspondente à sua responsabilidade. Evite colocar regras de negócio em componentes visuais e chamadas diretas ao Supabase em páginas ou componentes.

## 6. Regras de Execução
- Não execute builds (`npm run build`), instalações de pacotes ou testes automatizados sem pedir minha autorização explícita antes.
- Crie o projeto em etapas claras e apresente o resumo dos arquivos criados/alterados ao final de cada etapa.
