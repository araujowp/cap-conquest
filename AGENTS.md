Crie um jogo online 2D de pontinhos (territory capture) para dois jogadores em dispositivos separados, pronto para deploy no GitHub Pages e integrado ao Supabase (plano gratuito).

## 1. Stack e Infraestrutura
- **Frontend:** React + Vite.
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
  - A vez é passada para o adversário (não ganha jogada extra).
  - Todos os pontos internos à área fechada ficam **bloqueados**.
  - Apenas conexões externas na borda da área permanecem permitidas.
- **Critério de vitória:**
  1. Vence quem conquistar a **maior área única** (maior região contígua/polígono fechado).
  2. Em caso de empate, desempata pela **área total** conquistada.
  3. Se ambas forem iguais, a partida termina em empate.
- **Tempo de turno:** **15 segundos** por jogada. Esgotar o tempo resulta em **derrota automática** do jogador da vez.

## 3. Arquitetura, Matchmaking e Sincronização
- **Matchmaking:** Fila de espera no Supabase processada a cada **2 segundos**, pareando dois jogadores automaticamente em uma nova sala.
- **Controle de tempo:** O cronômetro de 15 segundos deve ser **controlado e consultado diretamente no servidor** (evitando dessincronização ou trapaça via relógio do cliente). Use timestamps do servidor (`turn_started_at` / `turn_deadline`) para sincronizar a UI e validar timeout.
- **Sincronização de jogadas:** Via Supabase Realtime, garantindo que ambos os dispositivos vejam o estado exato do tabuleiro, bloqueio de pontos internos, placar e resultado final.

## 4. Interface e Telas (UI/UX)
- **Tema escuro e responsivo**, com visual limpo e bom contraste para as cores de cada jogador.
- **Tela de espera / Matchmaking:** Feedback claro de que está buscando oponente (fila a cada 1s) e botão para cancelar busca.
- **Tela de jogo:**
  - **Parte superior:** Placar exibindo os dois jogadores, indicação de quem está na vez, **maior área única** e **área total** de cada um.
  - **Centro:** Tabuleiro 7×9 com destaque visual para linhas recém-jogadas, áreas fechadas preenchidas com a cor do dono e pontos internos visualmente bloqueados/desabilitados.
  - **Parte inferior:** Barra de progresso regressiva do turno (15 segundos) sincronizada com o tempo do servidor.
- **Tela de fim de partida:** Exibição clara do vencedor (ou empate), motivo (pontuação final ou tempo esgotado), resumo da maior área única e área total, e botão para jogar novamente.

## 5. Estrutura e Entregáveis
1. **Banco de dados (`supabase/schema.sql`):** Tabelas (`matchmaking_queue`, `rooms`, `moves`), índices, políticas RLS e funções SQL (RPC) para pareamento, registro seguro de jogadas e verificação de timeout no servidor.
2. **Motor de regras (`src/game/`):** Módulo desacoplado da UI responsável por validar conexões sem diagonais, detectar qualquer formato fechado no tabuleiro 7×9, identificar e bloquear pontos internos, calcular maior área única e área total e determinar o vencedor.
3. **Camada de serviço (`src/services/`):** Integração com o cliente Supabase, polling/processamento da fila a cada 2 segundos, assinatura Realtime da sala e sincronização do tempo de turno com o servidor.
4. **Componentes de UI (`src/components/`):** Tela de espera, placar superior, tabuleiro interativo responsivo, barra de progresso inferior e modal/tela de resultado.
5. **Configuração:** `.env.example` (com `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`), `.editorconfig` (UTF-8 sem BOM) e `README.md` com instruções de setup do Supabase e deploy no GitHub Pages.

## 6. Regras de Execução
- Não execute builds (`npm run build`), instalações de pacotes ou testes automatizados sem pedir minha autorização explícita antes.
- Crie o projeto em etapas claras e apresente o resumo dos arquivos criados/alterados ao final de cada etapa.
