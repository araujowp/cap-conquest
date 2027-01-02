# Changelog

## [3.6.0] - 2027-01-02

### Testes

- Adicionados testes de interface das dez missões do tutorial, incluindo novas tentativas, progresso, sons e jogadas extras consecutivas.

### Corrigido

- A missão 4 só avança ao tentar conectar os dois pontos dourados na diagonal, em qualquer sentido.

- A missão 3 só avança ao tentar conectar os dois pontos dourados, em qualquer sentido.

- A missão 10 exige as três conquistas consecutivas antes da jogada livre. Um teste de regressão verifica que traçar uma linha fora da última área ainda aberta resulta em falha.

- Reordenado o botão **Como jogar** para aparecer antes de **Jogar online** na tela inicial.
- Centralizada a mensagem **Tente novamente** no tabuleiro quando uma missão do tutorial falha.
- Corrigido o desaparecimento automático das mensagens de sucesso e falha, incluindo suas bordas e fundos.
- Corrigido o preenchimento visual da barra de progresso do tutorial, que agora usa o gradiente ciano corretamente.
- Adicionada tela final com a mensagem **Parabéns você completou o tutorial** após a última missão.
- Reduzido o tamanho dos pontos destacados nas missões do tutorial.
- Ajustado novamente o tamanho dos pontos destacados para ficarem mais discretos.
- Adicionada a missão 4 do tutorial, com fechamento de uma área horizontal 1 × 3.
- Corrigida a missão 4 para usar as conexões azuis da referência, deixando apenas o segmento central superior da área 1 × 3 faltando.
- Adicionada a missão 5, com conexões verdes, pontos dourados e uma conexão final obrigatória para concluir a área.
- Reduzido para 1 segundo o tempo de exibição da mensagem de sucesso no tutorial.
- Corrigida a missão 5 para desenhar as conexões na cor normal do jogador.
- Mantidos os pontos dourados da missão 5 visíveis também após uma tentativa incorreta.
- Adicionada a missão 6 com o contorno amplo da referência e os dois pontos dourados na conexão vertical final.
- Alterada a descrição da missão 4 para **Feche uma área**.
- Substituída por **Conquiste uma área** a descrição de todas as missões que usavam “Feche”.
- Alterado o rótulo **Como jogar** para **Tutorial**, com tipografia dourada alinhada à descrição da missão.
- Removido o rótulo dourado da tela final e adicionado o som de vitória ao concluir o tutorial.
- Alterada para dourado a mensagem **Parabéns você completou o tutorial** na tela final.
- Adicionada a missão 3 **Jogada ilegal**; as missões seguintes foram renumeradas automaticamente.
- Na missão 3, qualquer tentativa conclui o desafio com som de derrota e a instrução explica que só são permitidas conexões entre pontos próximos.
- Alterada a instrução da missão 3 para **Tente conectar**.
- Adicionada a missão 4 **Jogada Ilegal 2**, com tentativa de conexão diagonal; as missões seguintes foram renumeradas automaticamente.
- Adicionada a missão 9 **Jogada Extra**, que exige fechar uma área e fazer uma segunda conexão válida.
- Alterado o feedback de sucesso do tutorial para texto e bordas dourados.
- Ajustada a missão 10 para três áreas consecutivas, com pontos dourados avançando a cada captura.
- Refeito o tabuleiro da missão 10 conforme a referência, com quatro pontos dourados e a área da direita incompleta.
- Exibido **Jogada extra!** e reproduzido o som de captura após o fechamento da área na missão 9.
- Alterada a instrução da missão 9 para **Ganhe uma jogada extra**.
- Adicionada a missão 10 **Jogada Extra 2**, com duas capturas consecutivas e uma conexão final livre.

### Adicionado

- Botão **Como jogar** na tela inicial, antes de **Jogar contra IA**.
- Tutorial interativo local 
- Missão conexão horizontal, 
- Missaõ conexão vertical.
- Missão fechamento de uma área.

- O tutorial usa o tabuleiro interativo sem criar sala ou entrar na fila.

## [3.5.0] - 2026-12-31

### Corrigido

- A seleção de um bot inicia a sala diretamente contra a IA escolhida, sem exibir ou processar a fila de matchmaking.
- O botão **Jogar novamente** em partidas contra a IA mantém a dificuldade do bot e inicia outra sala diretamente contra ele.
- A etapa **Já!** da contagem regressiva também reproduz `countdown-tick.wav` uma única vez.
- Em partidas contra IA, o placar e a indicação de turno exibem o nome do bot escolhido no lugar de **Adversário**.
- Em partidas contra IA, a tela de resultado agora exibe o nome do bot vencedor e usa o botão **Revanche**.
- A duração do destaque animado do último movimento foi aumentada para 2 segundos.
- O último lance do adversário agora recebe destaque dourado para facilitar sua identificação.
- Os pontos que já possuem conexões agora ficam vazados no centro, mantendo apenas o contorno colorido.
- As linhas das conexões agora são desenhadas sobre os pontos, atravessando o centro vazado.
- Restaurado o preenchimento dos pontos conectados após a jogada.
- Adicionado o aviso visual **Turno extra!** após uma captura confirmada que mantém a vez do jogador.
- O aviso **Turno extra!** agora aparece centralizado como sobreposição e não bloqueia a interação com o tabuleiro.
- Corrigido o desaparecimento automático do aviso **Turno extra!** durante as sincronizações da partida.
- Adicionada uma explosão curta de partículas ao conquistar uma área.
- Reforçada a indicação do turno com etiqueta **Sua vez!**, borda pulsante no cartão ativo, halo no tabuleiro e redução visual do painel inativo.
- Adicionado alerta visual de tempo: relógio dourado aos 30 segundos, barra pulsante durante a urgência, borda vermelha pulsante nos 10 segundos finais e aviso **Pouco tempo!** temporário.

## [Unreleased]

## [3.4.6] - 2026-12-31

### Adicionado

- Adicionado `countdown-tick.wav`, reproduzido uma vez em cada etapa 3, 2 e 1 da contagem regressiva após o pareamento.

## [3.4.5] - 2026-12-31

### Corrigido

- Garantido que o som de início da partida termine antes de o som do relógio da vez começar.

## [3.4.4] - 2026-12-31

### Corrigido

- Alinhada a grade da tela inicial à largura dos botões e reposicionado o radar para manter o círculo inteiro dentro da área da grade.

## [3.4.3] - 2026-12-31

### Corrigido

- Compactado o layout da tela inicial para manter o botão **Jogar contra IA** totalmente visível e aproveitar melhor o espaço vertical disponível.

## [3.4.2] - 2026-12-31

### Corrigido

- Ajustado o botão **Jogar novamente** para usar o mesmo padrão visual ciano do painel **Você**.
- Ajustado o botão **Sair** para usar o mesmo padrão visual rosa do painel **Adversário**.

## [3.4.1] - 2026-12-31

### Corrigido

- Renomeado o botão de saída da partida para **Desistir**.
- Alterada a borda externa da tela de jogo para o tom vermelho/rosado do estado do adversário.

## [3.4.0] - 2026-12-31

### Adicionado

- Adicionado som: `valid-move.wav` — reproduzido após uma jogada válida sem captura confirmada pelo servidor.
- Adicionado som: `area-capture.wav` — reproduzido uma vez após uma jogada válida que fecha uma ou mais áreas.
- Adicionado som: `invalid-move.wav` — reproduzido quando uma jogada é inválida no tabuleiro ou rejeitada pelo servidor.
- Adicionado som: `match-start.wav` — reproduzido uma vez após a contagem regressiva de início da partida.
- Adicionado som: `turn-clock.wav` — reproduzido em volume reduzido durante a vez do jogador.
- Adicionado som: `timer-warning.wav` — reproduzido em loop durante a vez do jogador quando restam 30 segundos ou menos.
- Adicionado som: `victory.wav` — reproduzido uma vez quando o jogador vence, após a confirmação do resultado pelo servidor.
- Adicionado som: `defeat.wav` — reproduzido uma vez quando o jogador perde, após a confirmação do resultado pelo servidor.
- Os sons de jogada, captura e resultado só são reproduzidos após confirmação do servidor; erros locais do tabuleiro também recebem feedback sonoro inválido.
- O áudio é desbloqueado somente após a primeira ação explícita de início, com controle visível para ativar/desativar e ajustar o volume entre 20% e 100%.
- O relógio sonoro é interrompido ao perder a vez, desconectar ou finalizar a partida; o aviso de tempo não toca junto com ele.
- Eventos de início e resultado são deduplicados por partida para evitar repetição ao reconectar ou receber eventos Realtime duplicados.

### Corrigido

- O `timer-warning.wav` agora fica em loop durante toda a vez do jogador abaixo de 30 segundos e é interrompido ao terminar a jogada, perder a vez, desconectar ou finalizar a partida.
- Os botões **Jogar novamente** e **Sair** da tela de resultado mantêm o estilo original, ocupam a largura disponível e ficam separados por espaçamento adequado; **Sair** usa um vermelho/rosa sóbrio inspirado na cor do adversário.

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

