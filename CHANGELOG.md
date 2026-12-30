# Changelog

## [3.3.0] - 2026-12-30

### Adicionado

- Separada a entrada da tela inicial entre “Jogar online” e “Jogar contra IA”.
- A seleção de IA oferece Capivara (Fácil), Rabisco (Médio 0, padrão), Sagaz (Médio) e Mister Dot (Difícil).
- A estratégia v3 separa os dois níveis médios e mantém a v2 nas partidas em andamento.
- Persistida a última dificuldade escolhida na sessão local do jogador.

## [3.2.0] - 2026-12-30

### Alterado

- A tela inicial agora aguarda o clique em **Jogar** antes de entrar na fila de matchmaking.
- A tela de resumo da partida agora oferece **Sair**, retornando à tela inicial sem iniciar uma nova busca.

## [3.1.0] - 2026-12-30

### Alterado

- O tabuleiro agora tem 6×7 pontos, com 29 áreas capturáveis e uma célula neutra.
- O nível médio do CapBot foi reequilibrado para não prever capturas consecutivas.
- No nível médio, 50% das capturas priorizam a melhor opção; sem captura, a distribuição é 50% menor risco, 35% segundo menor risco e 15% aleatória.
- O CapBot passou para a estratégia `v2` e o nível médio continua sendo o padrão.

## [3.0.3] - 2026-12-29

### Alterado

- O placar e a tela de resultado agora exibem somente a área total conquistada.

## [3.0.2] - 2026-12-29

### Alterado

- O tempo inicial de cada jogador passou para 3 minutos (180 segundos).

## [3.0.1] - 2026-12-29

### Corrigido

- O fundo preto da célula neutra agora fica entre os quatro pontos. 
As bordas brancas indicam os lados já ocupados, sem cobrir áreas vizinhas. 
Os cantos continuam disponíveis para conexões externas.


## [3.0.0] - 2026-12-29

### Adicionado

- adicionando log de partidas

### Alterado

- O vencedor agora é definido exclusivamente pela maior área total conquistada.
- Áreas totais iguais resultam em empate; a maior área única permanece apenas como indicador informativo.
- O tabuleiro passou de 7×9 para 7×7 pontos, com uma célula neutra central marcada com X preto e 35 áreas jogáveis.
- Adicionado beep curto quando o jogador recebe um novo turno, inclusive no início da partida, sem beep em capturas extras.
- O layout agora destaca visualmente quem está jogando e informa quando é preciso aguardar a vez do adversário.


## [2.0.0] - 2026-12-27

### Adicionado
 - capBot para o usuario não ficar muito tempo na fila.
 - log em banco para resultado de partidas contra o capbot.

## [1.1.0] - 2026-12-27

### Alterado

- Aumentado o tempo inicial de cada jogador de 60 para 120 segundos.
- Atualizada a barra de progresso e a acessibilidade do relógio para o limite de 120 segundos.
- Atualizados o banco de dados, a documentação e os testes para o novo tempo de partida.

## [1.0.0] - 2026-12-27

### Adicionado

- Jogo multiplayer online para dois jogadores.
- Autenticação anônima persistente pelo Supabase Auth.
- Matchmaking por fila com processamento no servidor.
- Recuperação automática de partidas após recarregar a página.
- Indicadores de conexão, tabuleiro 7 × 9, clique, toque e arraste.
- Validação de jogadas, captura de regiões e bloqueio de pontos internos.
- Jogada extra após captura e critério de vitória por maior região.
- Desistência voluntária e relógios de 120 segundos controlados pelo servidor.
- Timeout durante desconexões e contagem regressiva de três segundos.
- Sincronização das salas pelo Supabase Realtime.
- Telas de matchmaking, partida e resultado.
- Tema escuro responsivo.
- Configuração de publicação no GitHub Pages e workflow do GitHub Actions.

### Banco de dados

- Tabelas rooms, matchmaking_queue e moves.
- Índices, RLS e políticas de leitura restritas aos participantes.
- RPCs para matchmaking, jogadas, timeout, desistência e sincronização.
- Realtime configurado para atualizações da tabela rooms.

### Testes

- Testes do motor de regras, captura, bloqueio, jogadas extras, relógio e desempate.
- Testes locais das RPCs com PostgreSQL em memória.
- Testes de interface com dois jogadores em sessões separadas do Chrome.
- Testes de recarregamento, recuperação e desconexão.
- Build de produção validado com TypeScript estrito e Vite.

