# cap-conquest

Online 2D multiplayer territory capture game ("jogo dos pontinhos") on a **7×9** dot grid, built with React, Vite, TypeScript, and Supabase.

## Features
- Real-time 2-player online matches across separate devices
- Play without registration or password using an anonymous Supabase Auth session
- Automatically resume an in-progress match after a page reload
- Show a visible connection and reconnection status indicator
- Dark-mode responsive interface (mobile-first and desktop)
- Server-processed matchmaking queue (1-second interval)
- Server-tracked chess-clock timer with 120 seconds per player and automatic timeout loss

## Game Rules
- **Board:** 7×9 rectangular dot grid with generous margins and touch-friendly spacing.
- **Connections:** Horizontal and vertical lines between adjacent dots only (no diagonals).
- **Connecting points:** Players can click or tap point A and then point B, or drag from A to B with a mouse, touch screen, or pen. The client previews the connection and the server validates adjacency, direction, turn ownership, and availability.
- **Turn ownership:** The board is non-interactive during the opponent's turn. The server also rejects every move unless the authenticated player matches `current_player_id`.
- **Closing Areas:** Any closed shape is accepted. A move that closes one or more areas earns one extra move. Consecutive captures keep the same player on turn. Internal dots are blocked and only external border connections remain available.
- **Winning Condition:**
  1. Largest single captured area
  2. Tie-breaker: largest total captured area
  3. If both are equal, the match ends in a draw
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
3. **Banco existente** — confira [verify_schema.sql](supabase/verify_schema.sql) no SQL Editor. Aplique as migrações pendentes de [supabase/migrations](supabase/migrations) em ordem. Se já aplicou `live_game` e as únicas pendências forem `open_cells(jsonb)`, permissões de `resign_room(uuid)` e a restrição de `rooms.end_reason`, execute apenas [20261226120000_repair_live_game.sql](supabase/migrations/20261226120000_repair_live_game.sql). Repita o diagnóstico. Evite executar o esquema inicial em um banco existente.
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
- Toque em dois pontos vizinhos, arraste ou use Tab e Enter. Esc cancela a seleção. A primeira coordenada do banco aparece na horizontal, a segunda na vertical. A grade tem 7 × 9 pontos e 48 células.
- A última linha de um contorno define o dono da área. O motor conta as células que perderam acesso ao exterior nessa jogada. Cada captura vale uma região. O placar compara a maior captura e depois a soma. O preenchimento de todas as células encerra a partida por pontuação.
- **Sair e desistir** encerra a partida imediatamente. Fechar a aba preserva o prazo. Para recuperar a sala, use o mesmo perfil e endereço sem apagar os dados do site.

### Verificar

| Comando | Cobertura |
| --- | --- |
| `npm test` | Motor, relógios e RPCs com PostgreSQL em memória (PGlite) e identidades locais |
| `npm run test:ui` | Dois contextos do Google Chrome instalado, com Vite local, RPCs em memória e notificações simuladas |
| `npm run build` | TypeScript estrito e bundle de produção em `dist/` |
| `npm run preview` | Prévia da versão compilada |

Os testes locais não acessam o projeto Supabase. Depois de configurar o serviço real, abra duas sessões independentes, faça uma jogada em cada dispositivo e recarregue uma das páginas. Confira o retorno à sala com os mesmos pontos e prazo, a atualização nos dois dispositivos e o resultado após uma desistência.

### GitHub Pages

1. No repositório, em **Settings → Secrets and variables → Actions → Variables**, crie `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY` com os valores públicos.
2. Em **Settings → Pages**, selecione **GitHub Actions** como fonte.
3. Envie o código e o `package-lock.json` à branch `main` ou acione **Publicar Cap-Conquest** na aba Actions. O [workflow](.github/workflows/deploy.yml) usa Node 22.24.0, instala com `npm ci`, testa, compila e publica `dist/`.
4. Abra a URL fornecida pelo workflow. O caminho configurado em [vite.config.ts](vite.config.ts) é `/cap-conquest/`. Se renomear o repositório, atualize `base`. Após mudar variáveis, publique novamente.
