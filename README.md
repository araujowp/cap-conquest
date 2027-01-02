# cap-conquest

Online 2D multiplayer territory capture game ("jogo dos pontinhos") on a **6×7** dot grid, with 29 playable cells and one neutral cell, built with React, Vite, TypeScript, and Supabase.

## Features
- Real-time 2-player online matches across separate devices
- Play without registration or password using an anonymous Supabase Auth session
- Automatically resume an in-progress match after a page reload
- Show a visible connection and reconnection status indicator
- Dark-mode responsive interface (mobile-first and desktop)
- Server-processed matchmaking queue (1-second interval)
- [CapBot](#capbot) opcional após 3 segundos sem oponente, com desempenho por nível e versão
- Server-tracked chess-clock timer with 120 seconds per player and automatic timeout loss

## Game Rules
- **Board:** 6×7 dot grid with 29 playable cells. The black cell marked with an X has four fixed white edges. These edges help close adjacent areas without counting as moves. The corner dots remain available for outward connections.
- **Connections:** Horizontal and vertical lines between adjacent dots only (no diagonals).
- **Connecting points:** Players can click or tap point A and then point B, or drag from A to B with a mouse, touch screen, or pen. The client previews the connection and the server validates adjacency, direction, turn ownership, and availability.
- **Turn ownership:** The board is non-interactive during the opponent's turn. The server also rejects every move unless the authenticated player matches `current_player_id`.
- **Closing Areas:** Any closed shape is accepted. A move that closes one or more areas earns one extra move. Consecutive captures keep the same player on turn. Internal dots are blocked and only external border connections remain available.
- **Winning Condition:**
  1. Largest total captured area
  2. Equal total area results in a draw
- **Voluntary exit:** Leaving an active match is a resignation. The player who leaves loses immediately, the opponent wins, and the result records `resignation` as the reason.
- **Play again:** The **Play Again** button immediately returns the player to matchmaking and starts a new search with the current anonymous session.
- **Game Clock:** Each player has 120 seconds. Both clocks are always visible and labeled **You** and **Opponent**. The active player's clock runs continuously through all extra moves, with no pause or bonus time. Only a valid move without a capture switches the clock to the opponent and saves the player's remaining time. Reaching `00:00` ends the game in a loss, even during an extra move or a disconnection.

## Tech Stack
- **Frontend:** React, Vite, TypeScript (strict mode)
- **Runtime:** Node.js 22.24.0
- **Backend / Realtime:** Supabase (PostgreSQL, Realtime, RPC)
- **Hosting:** GitHub Pages

## Requirements

- Node.js 22.24.0
- npm compatível com Node.js 22.24.0
- Anonymous sign-ins enabled in Supabase Auth

## Local Setup

Você joga sem cadastro ou senha. O cliente restaura a sessão persistida ou chama `supabase.auth.signInAnonymously()` antes de entrar no matchmaking. No painel do Supabase, habilite **Authentication > Providers > Anonymous Sign-Ins**. A sessão anônima fornece o UUID usado pelas RPCs e pelas políticas RLS durante a partida.

Ao recarregar a página, a sessão anônima persistida deve ser restaurada primeiro. Em seguida, o cliente consulta a sala mais recente desse jogador com status `countdown` ou `active`, reassina o Realtime e reconstrói a tela usando o estado do servidor. Os relógios são recalculados a partir de `turn_deadline`, portanto continuam válidos durante o recarregamento. Uma desconexão nunca pausa, reinicia ou acrescenta tempo. Se o prazo vencer enquanto o cliente estiver offline, a partida deve ser encerrada como `timeout` pelo servidor e o resultado deve aparecer na reconexão.

Durante a partida, a interface exibe um indicador com os estados **Conectado**, **Reconectando...** e **Desconectado**. O aviso é removido depois que a assinatura Realtime é restabelecida e a sala é sincronizada novamente. A reconexão não pausa o relógio nem concede tempo adicional.

### Preparar o banco

1. Crie um projeto Supabase e habilite o acesso anônimo conforme descrito acima.
2. **Banco novo** — execute [supabase/schema.sql](supabase/schema.sql) uma vez no SQL Editor. O arquivo já inclui todas as alterações das migrações.
3. **Banco existente** — confira [verify_schema.sql](supabase/verify_schema.sql) no SQL Editor. Aplique as migrações pendentes de [supabase/migrations](supabase/migrations) em ordem. O [histórico](supabase/migrations/20261229140000_match_history.sql) requer a estrutura do [CapBot](supabase/migrations/20261228120000_capbot.sql), mesmo com o robô desativado. Execute essa migração uma única vez. Evite executar o esquema inicial em um banco existente.
4. Confira se a tabela `public.rooms` está na publicação `supabase_realtime`. O SQL adiciona a tabela quando a publicação existe. Mantenha a RLS ativada.
5. Copie a URL do projeto e a chave **publishable** do painel. Os valores prefixados com `VITE_` são públicos no navegador. Nunca use uma chave secreta ou `service_role`.

### Executar localmente

```bash
git clone https://github.com/araujowp/cap-conquest.git
cd cap-conquest
node --version
npm ci
```

Use a versão `v22.24.0`. Crie `.env.local` a partir de [.env.example](.env.example) e preencha as duas variáveis. Preserve um arquivo local já configurado.

```dotenv
VITE_SUPABASE_URL=https://seu-projeto.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sua-chave-publica
```

Inicie com `npm run dev` e abra o endereço exibido pelo Vite, normalmente `http://localhost:5173/cap-conquest/`. Para usar dois dispositivos na mesma rede de confiança, execute `npm run dev -- --host 0.0.0.0` e abra a URL de rede em ambos. Duas abas do mesmo perfil compartilham a identidade. Use aparelhos diferentes ou uma janela normal e uma anônima.

### Partida

- A fila é consultada a cada segundo. A RPC `join_matchmaking` atualiza a presença e processa o pareamento. Entradas sem sinal por mais de 15 segundos ficam fora do pareamento.
- O servidor inicia o primeiro relógio em `created_at + 3 segundos`. A RPC `sync_room` devolve a hora do servidor e a sala, aplicando transições vencidas mesmo se ambos estavam offline. O evento Realtime dispara nova leitura. Há também consultas no vencimento dos prazos e uma verificação periódica de segurança.
- Toque em dois pontos vizinhos, arraste ou use Tab e Enter. Esc cancela a seleção. A primeira coordenada do banco aparece na horizontal, a segunda na vertical. A grade tem 6 × 7 pontos, 30 células e 29 células jogáveis (a célula neutra permanece bloqueada).
- A última linha de um contorno define o dono da área. O motor conta as células que perderam acesso ao exterior nessa jogada. Cada captura vale uma região. O placar compara a maior captura e depois a soma. O preenchimento de todas as células encerra a partida por pontuação.
- **Sair e desistir** encerra a partida imediatamente. Fechar a aba preserva o prazo. Para recuperar a sala, use o mesmo perfil e endereço sem apagar os dados do site.

### CapBot

O pareamento prioriza pessoas. Após 3 segundos de espera ativa, a próxima consulta da fila pode criar uma sala com um oponente virtual. O humano começa, os dois recebem 180 segundos e o placar mantém “Adversário”. O PostgreSQL gera uma identidade interna por sala, sem criar conta no Auth. A dificuldade e a versão ficam no esquema privado `capbot`. Mantenha esse esquema fora dos esquemas expostos pela API.

#### Publicar e ativar

O banco inicia com o recurso desligado para preservar as partidas entre pessoas até a função estar disponível. O workflow de produção publica a função antes do frontend. A ativação inicial e a configuração do segredo do CapBot continuam separadas.

1. Prepare o banco conforme as instruções acima. No painel do Supabase, gere e guarde um valor aleatório de pelo menos 32 caracteres, por exemplo com um gerenciador de senhas. Cadastre o mesmo valor em **Edge Functions → Secrets** como `CAPBOT_SECRET` e no **Vault** como `capbot_secret`. No Vault, cadastre também `capbot_url` com o valor `https://SEU_PROJECT_REF.supabase.co/functions/v1/capbot`, substituindo o identificador pelo do projeto. Nunca coloque esses segredos no React, no Git ou em variáveis `VITE_*`.
2. Com a CLI do Supabase autenticada, execute na raiz do repositório `supabase functions deploy capbot --project-ref SEU_PROJECT_REF`. O [config.toml](supabase/config.toml) desativa a verificação JWT somente para essa função. O [worker](supabase/functions/capbot/worker.ts) exige o segredo do Vault no cabeçalho `x-capbot-secret` antes de processar o corpo. A função usa as variáveis hospedadas `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY` para enviar a jogada à RPC restrita.
3. Execute [activate_capbot.sql](supabase/activate_capbot.sql) no SQL Editor. O script verifica os nomes e o formato dos segredos, habilita `pg_net` e `pg_cron`, agenda a recuperação e libera novas salas. Confira a primeira partida e os logs da função para validar a URL e o segredo de ponta a ponta.
4. Em uma sessão isolada, aguarde 3 segundos na fila e mais 3 segundos de contagem regressiva. Faça uma ligação. O adversário deve responder após o processamento e uma espera de 0,8 a 1,8 segundo. Recarregue a página, termine a partida e confira o histórico abaixo.

O banco aciona a função após cada lance que deixa o bot na vez, inclusive depois de uma captura. Cada lance consome uma chamada, além de possíveis retentativas. O Cron verifica as salas a cada 10 segundos no banco, registra tempos esgotados e reenvia pedidos pendentes há pelo menos 8 segundos. As jogadas continuam com a aba fechada. O servidor bloqueia a sala e confere turno, versão, número de linhas e prazo antes de aceitar uma resposta. Uma entrega duplicada não concede outra jogada.

#### Configurar e analisar

Execute no SQL Editor com acesso administrativo. As mudanças afetam novas partidas. Desligar o pareamento com o CapBot mantém a recuperação das salas já criadas.

```sql
select * from capbot.settings;
update capbot.settings set difficulty = 'medium0', wait_seconds = 3;
-- Para interromper novas partidas contra o bot, use a linha abaixo.
-- update capbot.settings set enabled = false;
```

| Nível | Decisão |
|---|---|
| Capivara (`easy`) | 75% de jogadas aleatórias. Nos outros 25%, prioriza a maior captura ou o menor risco. |
| Rabisco (`medium0`, padrão) | Com opções de tamanhos diferentes, 50% para a maior captura e 50% para uma menor. Sem captura, 50% menor risco, 40% segundo menor e 10% aleatória. |
| Sagaz (`medium`) | Sempre prioriza a maior captura. Sem captura, 85% menor risco e 15% aleatória. |
| Mister Dot (`hard`) | Considera mais uma captura na sequência. Sem captura, escolhe o menor risco. |

A escolha direta de IA cria uma partida com o perfil selecionado. Na fila online, Rabisco é o adversário padrão quando falta uma pessoa. Se houver um único grau de risco, ele também vale como segundo menor.

A [estratégia](supabase/functions/capbot/strategy.ts) compartilha as regras TypeScript com o jogo. Ao trocar o algoritmo, atualize o identificador de versão na função e o padrão de `capbot.games.strategy` em uma migração. Preserve o suporte às versões ainda em jogo ou suspenda novos pareamentos e aguarde o fim das salas antigas antes de publicar.

Abra [capbot_report.sql](supabase/capbot_report.sql) para ver o resumo histórico, o recorte dos últimos 30 dias por motivo e as últimas 100 partidas. Para uma consulta rápida, execute `select * from capbot.performance;`. Os dados são calculados sobre salas finalizadas, sem duplicar os resultados. Partidas entre pessoas ficam de fora.

Para comparar a inteligência dos níveis, veja **board_win_pct** junto com **completed_boards**. Esse percentual inclui empates no denominador e exclui desistências e tempos esgotados. Fica vazio enquanto nenhum tabuleiro tiver sido concluído. **bot_win_pct** inclui todos os motivos. Em `capbot.results`, use `room_id` para consultar os lances em `public.moves` na ordem de `move_number`. O humano sempre inicia, portanto compare os resultados levando em conta a ordem de jogo.

### Histórico de partidas

No SQL Editor do Supabase, com acesso administrativo, consulte as partidas mais recentes.

```sql
select created_at, started_at, finished_at, duration_seconds, match_type, bot_difficulty,
       total_moves, player_one_moves, player_two_moves, player_one_area, player_two_area,
       winner, end_reason, player_one_time_ms, player_two_time_ms, game_version, room_id
from match_stats.match_history
order by finished_at desc nulls last, created_at desc
limit 100;
```

Cada sala finalizada gera uma linha. P1 é quem inicia e P2 é o adversário (o CapBot nas partidas BOT). Cada conexão válida conta uma jogada, inclusive nas capturas consecutivas. Os motivos são `score` (pontuação), `timeout` (tempo), `resignation` (desistência) e `draw` (empate, sem vencedor). Uma desistência durante a contagem tem início nulo e duração de jogo zero. Salas canceladas ficam de fora.

A migração importa salas finalizadas ainda disponíveis e conta os lances preservados em `public.moves`. A versão fica nula para salas anteriores à migração ou com a grade antiga. Ao mudar as regras, atualize o valor padrão de `public.rooms.game_version` na migração correspondente. A tabela é privada e não requer acesso pelo navegador.

### Verificar

| Comando | Cobertura |
| --- | --- |
| `npm test` | Motor, relógios e RPCs com PostgreSQL em memória (PGlite) e identidades locais |
| `npm run test:ui` | Dois contextos do Google Chrome instalado, com Vite local, RPCs em memória e notificações simuladas |
| `npm run test:tutorial` | As dez missões no Google Chrome instalado, com Supabase local simulado e verificação dos eventos de áudio |
| `npm run build` | TypeScript estrito e bundle de produção em `dist/` |
| `npm run preview` | Prévia da versão compilada |

Os testes locais não acessam o projeto Supabase. Depois de configurar o serviço real, abra duas sessões independentes, faça uma jogada em cada dispositivo e recarregue uma das páginas. Confira o retorno à sala com os mesmos pontos e prazo, a atualização nos dois dispositivos e o resultado após uma desistência.

### GitHub Pages

1. No repositório, em **Settings → Secrets and variables → Actions → Variables**, crie `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY` com os valores públicos.
2. Em **Settings → Pages**, selecione **GitHub Actions** como fonte.
3. Em **Settings → Environments → production**, permita somente a branch `main`. Cadastre os secrets `SUPABASE_PROJECT_ID` (referência do projeto), `SUPABASE_ACCESS_TOKEN` e `SUPABASE_DB_PASSWORD`.
4. Deixe a variável de ambiente `SUPABASE_DEPLOY_ENABLED` ausente no primeiro push. O [workflow](.github/workflows/deploy.yml) usa Node 22.24.0, instala com `npm ci`, testa, compila e simula as migrations com `supabase db push --remote --dry-run`. Confira **database → Conferir migrations pendentes do Supabase**. Se scripts já executados no SQL Editor aparecerem como pendentes, compare a estrutura real com o histórico da CLI e reconcilie apenas versões confirmadas antes de continuar.
5. Para o banco v2 instalado manualmente, confirme o backup, o diagnóstico de `supabase/verify_schema.sql` e a espera de 3 segundos do CapBot. Se as oito migrations até `20261228123000` já estiverem implementadas mas aparecerem como pendentes, execute **Publicar Cap-Conquest → Run workflow** na `main` marcando **Registrar as 8 migrations anteriores à v3**. Essa opção grava somente o histórico da CLI e simula a atualização. Confira se restaram apenas as quatro versões de `20261229`. Não use essa opção em banco novo ou parcialmente atualizado.
6. Após conferir o backup e as pendências, crie `SUPABASE_DEPLOY_ENABLED` com valor `true` em **production → Environment variables**. Execute **Publicar Cap-Conquest → Run workflow** na `main` com a opção de registro desmarcada. A partir daí cada push na `main` aplica migrations, publica o CapBot e depois o Pages. A troca para 7×7 exige que as salas antigas estejam encerradas. Uma falha posterior não desfaz migrations já aplicadas.
7. Abra a URL fornecida pelo workflow. O caminho configurado em [vite.config.ts](vite.config.ts) é `/cap-conquest/`. Se renomear o repositório, atualize `base`. Após mudar variáveis, publique novamente.
