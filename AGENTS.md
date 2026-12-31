Crie um jogo online 2D de pontinhos (territory capture) para dois jogadores em dispositivos separados, pronto para deploy no GitHub Pages e integrado ao Supabase (plano gratuito).

## 1. Stack e Infraestrutura
- **Frontend:** React + Vite + TypeScript.
- **Tipagem:** Ative `strict: true` no `tsconfig.json`. Use `.tsx` para arquivos com JSX e `.ts` para os demais módulos TypeScript.
- **Runtime:** Node.js 22.24.0.
- **Estilização:** Tema escuro, layout moderno e responsivo (mobile-first e desktop).
- **Backend/Realtime:** Supabase (Postgres + Realtime + Edge Functions/RPC se necessário).
- **Acesso:** Permita jogar sem cadastro ou senha. Ao abrir o jogo, crie ou restaure uma sessão anônima do Supabase Auth e use o UUID da sessão para matchmaking, autorização e sincronização da partida.
- **Reconexão:** Ao recarregar ou reabrir a página, restaure automaticamente a sessão anônima e recupere a sala do jogador que esteja em `countdown` ou `active`. Reassine o Supabase Realtime, recarregue o tabuleiro e os placares do servidor e retome os relógios com base em `turn_deadline`.
- **Hospedagem:** GitHub Pages (configure `base` no `vite.config.ts` e workflow/variáveis de ambiente para as chaves públicas do Supabase).
- **Codificação:** Todos os arquivos devem usar UTF-8 sem BOM.
- **Ambiente:** Use Node.js 22.24.0 para desenvolvimento, scripts e deploy.

## 2. Regras do Jogo
- **Tabuleiro:** Grade quadrada de pontos **7×7**, com margens generosas e área de toque/clique espaçada para facilitar o uso em celulares. A célula `(2,2)` da grade de áreas fica permanentemente bloqueada, marcada em preto com um X; as outras 35 áreas permanecem jogáveis.
- **Conexões:** Apenas linhas horizontais e verticais entre pontos adjacentes (sem diagonais).
- **Interação para conectar pontos:** Permita selecionar o ponto **A** e depois o ponto **B** com clique ou toque. Permita também iniciar no ponto **A** e arrastar até o ponto **B** usando mouse, toque ou caneta. Ao soltar, envie a conexão se os pontos forem adjacentes e ainda estiverem disponíveis. Destaque visualmente a origem, o destino e a linha em pré-visualização durante o arraste.
- **Turno do jogador:** Enquanto for a vez do adversário, desabilite seleção, arraste e envio de conexões no cliente. O servidor deve validar `current_player_id` em toda jogada e rejeitar tentativas fora da vez, mesmo que o cliente esteja manipulando a interface.
- **Fechamento de área:** Aceita **qualquer formato fechado** (não apenas quadrados 1×1).
- **Ao fechar uma área:**
  - Cada jogada que fecha uma ou mais áreas dá direito a uma jogada extra. Capturas consecutivas mantêm a vez e o relógio do jogador continua correndo, sem pausa ou acréscimo.
  - Todos os pontos internos à área fechada ficam **bloqueados**.
  - Apenas conexões externas na borda da área permanecem permitidas.
- **Critério de vitória:**
  1. Vence quem conquistar a **maior área total**.
  2. Se a área total dos jogadores for igual, a partida termina em empate.
- **Saída voluntária:** Sair de uma partida em andamento é uma desistência. O jogador que sair perde imediatamente, o adversário vence e o resultado registra o motivo **desistência**.
- **Relógio da partida:** Cada jogador começa com **3 minutos (180 segundos)** de tempo total. Os dois relógios permanecem sempre visíveis, identificados como **Você** e **Adversário**, tanto durante a sua vez quanto durante a vez do oponente. Apenas o relógio do jogador da vez é decrementado, como no xadrez. Quando o relógio chegar a `00:00`, esse jogador perde automaticamente.

## 3. Arquitetura, Matchmaking e Sincronização
- **Matchmaking:** Fila de espera no Supabase processada a cada **1 segundo**, pareando dois jogadores automaticamente em uma nova sala.
- **Controle de tempo:** Os dois relógios individuais devem ser **controlados e consultados diretamente no servidor**. Use timestamps do servidor (`turn_started_at` / `turn_deadline`) para sincronizar a UI e validar timeout. O relógio continua correndo durante desconexões ou quando o navegador é fechado. Desconectar, recarregar ou reconectar nunca pausa, congela, reinicia ou devolve tempo ao jogador.
- **Timeout durante desconexão:** Se `turn_deadline` for atingido enquanto o cliente estiver desconectado, a próxima consulta ou evento do servidor deve finalizar a partida por tempo esgotado. Ao reconectar, a UI deve refletir imediatamente o resultado já calculado pelo servidor.
- **Troca de vez:** Somente uma jogada válida sem captura passa a vez ao adversário. Nesse instante, o servidor preserva o tempo restante do jogador e inicia o relógio do adversário. Durante capturas consecutivas, mantenha `turn_started_at` e `turn_deadline` inalterados.
- **Início da partida:** Depois do pareamento, exiba uma contagem regressiva de 3 segundos. O relógio do primeiro jogador começa somente após essa contagem.
- **Sincronização de jogadas:** Via Supabase Realtime, garantindo que ambos os dispositivos vejam o estado exato do tabuleiro, bloqueio de pontos internos, placar e resultado final.
- **Indicador de reconexão:** Exiba um indicador persistente e visível quando o cliente estiver desconectado ou tentando reconectar, com os estados **Conectado**, **Reconectando...** e **Desconectado**. Ao restabelecer o Supabase Realtime e sincronizar a sala com sucesso, altere para **Conectado** e remova o aviso de reconexão sem alterar o relógio do servidor.
- **Partida em andamento:** A inicialização deve consultar a sala mais recente ainda pertencente ao jogador antes de exibir matchmaking. Se houver uma partida recuperável, exiba o jogo diretamente. Se a sala estiver `finished` ou `cancelled`, siga para o fluxo normal de nova busca.

## 4. Interface e Telas (UI/UX)
- **Tema escuro e responsivo**, com visual limpo e bom contraste para as cores de cada jogador.
- **Tela de espera / Matchmaking:** Feedback claro de que está buscando oponente (fila a cada 1s) e botão para cancelar busca.
- **Entrada rápida:** Não exija formulário de cadastro, e-mail ou senha para iniciar uma partida. Se a sessão anônima ainda não existir, crie-a automaticamente antes de entrar na fila.
- **Tela de jogo:**
  - **Parte superior:** Placar exibindo os dois jogadores, indicação de quem está na vez e a **área total** de cada um.
  - **Status da conexão:** Indicador de reconexão acessível e com bom contraste, sem bloquear o tabuleiro. Durante a reconexão, informe que o relógio continua sendo controlado pelo servidor.
  - **Centro:** Tabuleiro 7×7 com destaque visual para linhas recém-jogadas, áreas fechadas preenchidas com a cor do dono, a célula neutra marcada com X preto e pontos internos visualmente bloqueados/desabilitados.
  - **Controles do tabuleiro:** A conexão deve funcionar por seleção em duas etapas ou por arraste, com área de toque generosa, suporte a pointer events e feedback claro para conexões inválidas. Durante a vez do adversário, os pontos e as linhas devem aparecer desabilitados e não podem iniciar uma jogada.
  - **Parte inferior:** Barra de progresso do tempo restante do jogador da vez, sincronizada com o servidor. Os dois relógios individuais permanecem sempre visíveis no placar, com os rótulos **Você** e **Adversário**, além do botão **Sair e desistir**.
- **Tela de fim de partida:** Exibição clara do vencedor (ou empate), motivo (pontuação final, tempo esgotado ou desistência), resumo da **área total** de cada jogador e botão **Jogar novamente**. Ao clicar, o cliente deve iniciar imediatamente uma nova busca no matchmaking usando a mesma sessão anônima.

### 4.1 Padrão visual obrigatório

Antes de criar ou alterar uma tela, consulte o layout correspondente em `docs/design/`. Use essas imagens como padrão visual e compare a interface com elas ao revisar o resultado.

- [Tela de espera](docs/design/matchmaking-screen-layout.png) — mantenha os cartões dos jogadores no topo, o indicador circular de busca sobre a grade, o tempo de espera, a dica e o botão de cancelar.
- [Tela de jogo](docs/design/game-screen-layout.png) — mantenha a indicação da vez e o placar acima do tabuleiro 7×7, as áreas conquistadas com preenchimento translúcido, a barra de tempo e o botão de sair abaixo da grade.

Preserve o fundo azul-escuro, o azul-ciano do jogador 1, o vermelho-rosado do jogador 2, o brilho das linhas e os cantos arredondados. Aplique a mesma linguagem visual às telas sem layout próprio, incluindo o resultado da partida.

Adapte dimensões e espaçamentos ao celular e ao desktop, mantendo a hierarquia visual, a legibilidade e as áreas de toque. Implemente os elementos com componentes interativos. Os textos de estado, tempos e placares das imagens são exemplos e devem refletir os dados reais da partida.

## 4.2 Regras de som

- Nenhum áudio deve ser reproduzido antes de o usuário realizar a primeira interação explícita, que ocorre ao clicar ou tocar em **Jogar online**, **Jogar contra IA** ou no botão equivalente de início da partida. Essa interação deve desbloquear o áudio no navegador, especialmente em dispositivos móveis.
- Os sons devem ser reproduzidos somente após a confirmação do evento pelo servidor, nunca apenas pela tentativa local do jogador.
- **Jogada válida:** reproduza `src/assets/audio/valid-move.wav` somente quando a jogada válida não fechar nenhuma área.
- **Fechamento de área:** quando a jogada válida fechar uma ou mais áreas, não reproduza o som de jogada válida; reproduza somente `src/assets/audio/area-capture.wav` uma vez para aquela jogada, mesmo que várias áreas sejam capturadas.
- **Jogada inválida:** reproduza `src/assets/audio/invalid-move.wav` quando o servidor rejeitar a conexão ou quando ela for inválida segundo as regras do tabuleiro.
- **Início da partida:** reproduza `src/assets/audio/match-start.wav` depois da contagem regressiva de 3 segundos e somente uma vez por partida.
- **Relógio da vez do jogador:** durante a vez do usuário, reproduza `src/assets/audio/turn-clock.wav` em volume baixo e controlado. O áudio deve parar imediatamente quando a vez terminar, a partida acabar ou o usuário deixar de estar conectado.
- **Aviso de tempo acabando:** quando restarem 30 segundos ou menos no relógio do usuário, pare o `turn-clock.wav` e reproduza `src/assets/audio/timer-warning.wav` em volume reduzido. Os dois sons nunca podem tocar ao mesmo tempo.
- **Vitória e derrota:** reproduza `src/assets/audio/victory.wav` ou `src/assets/audio/defeat.wav` somente uma vez, depois que o resultado final confirmado pelo servidor for exibido. Não repita o som ao reconectar ou ao receber eventos Realtime duplicados.
- O volume padrão dos efeitos deve ser ajustável e iniciar entre 20% e 35%, com opção visível para ativar/desativar os sons. O `timer-warning.wav` deve iniciar aproximadamente em 25% ou 30% do volume geral.
- Sons de importância crítica também devem ter indicação visual equivalente; o áudio nunca pode ser a única forma de comunicar uma jogada, o turno, o tempo ou o resultado.

## 5. Estrutura e Entregáveis
1. **Banco de dados (`supabase/schema.sql`):** Tabelas (`matchmaking_queue`, `rooms`, `moves`), índices, políticas RLS e funções SQL (RPC) para pareamento, registro seguro de jogadas e verificação de timeout no servidor.
2. **Motor de regras (`src/game/`):** Módulo desacoplado da UI responsável por validar conexões sem diagonais, detectar qualquer formato fechado no tabuleiro 7×7 com uma célula neutra bloqueada, identificar e bloquear pontos internos, calcular maior área única e área total e determinar o vencedor exclusivamente pela área total.
3. **Camada de serviço (`src/services/`):** Integração com o cliente Supabase, autenticação anônima persistente, recuperação da sala em andamento, polling/processamento da fila a cada 1 segundo, assinatura Realtime da sala e sincronização dos relógios individuais com o servidor.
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
- Após implementar cada solicitação de alteração, execute os testes automatizados antes de concluir a solicitação. Se os testes falharem, corrija os problemas encontrados e execute-os novamente antes da entrega. Builds (`npm run build`) e instalações de pacotes continuam dependendo de autorização explícita.
- Crie o projeto em etapas claras e apresente o resumo dos arquivos criados/alterados ao final de cada etapa.
- Quando for nova versão preencher o changelog.md
- Correções geram linhas de alteração no changelog.md
- Correções geram novos commits. 
- Não trocar de versão sem perguntar ou eu mandar.
