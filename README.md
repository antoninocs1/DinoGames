# 🦖 DinoGames

Coleção de jogos feitos com **JavaScript, HTML e CSS puros** — sem frameworks e sem instalação.
Os jogos abrem em uma janela dentro do app, com menu lateral, tema claro/escuro e suporte a
celular (controles de toque). Pode ser instalado como **PWA** e funciona offline.

## Jogos

| Jogo | Destaques |
| --- | --- |
| **Tetris** | Blocos de vidro 3D, linhas que racham e estilhaçam, onda de choque no TETRIS, peça fantasma, guardar peça, fila de próximas, sons sintetizados e **peças especiais** (tecla `E`): pedra que quebra a peça em que bate e peça transparente que tapa buracos, que só aparecem com pelo menos 3 linhas e 6 colunas com algum quadrado preenchido. |
| **Space Invaders** | Ondas de invasores, inimigos com mais vida, chefão a cada 5 níveis com rajada de 3 tiros, recorde salvo. |
| **Batalha Naval** | Navios desenhados (vista de cima) ou em blocos, em formato 3D (padrão, com relevo, brilho e sombra) ou plano; toque num navio para girar e arraste para mover; IA em três níveis; cenário com nuvens e ondas, tema noturno ou céu azul; radar. |
| **Dino Rally** | Corrida de resistência em pseudo-3D: ultrapasse a cota de carros de cada dia passando por amanhecer, sol, neve, pôr do sol, noite com faróis e neblina. Os outros carros mudam de faixa para ultrapassar e batem entre si. Dirija pelo teclado, pelo mouse (botão esquerdo acelera, direito freia) ou no celular arrastando o dedo sobre o carro; os botões de toque podem trocar de lado (⇄), com acelerar/frear à esquerda por padrão. Câmera atrás do carro (perto e um pouco acima, padrão) ou de longe. Pista com subidas e descidas (opção Relevo: com morros ou plano), ponte sobre a água e túnel com luzes; chuva nas tardes dos dias ímpares a partir do 3º (gotas na tela, pista molhada com reflexos, relâmpagos e um pouco menos de aderência). Os outros carros piscam a seta antes de mudar de faixa e acendem a luz de freio ao reduzir; buzina (H ou 📯) faz o carro da frente dar passagem; marcha no painel (opção) e vibração no celular ao bater e no nitro. Setas do seu carro (Q/E ou ⇦ ⇨: quem vem atrás na outra faixa abre espaço; a seta desliga sozinha depois de mudar de faixa), farol alto (F ou 💡: enxerga mais longe no escuro, mas o carro da frente reclama piscando o freio e o pisca-alerta) e retrovisor (opção). Os cenários mudam aos poucos ao longo da pista: praia com mar e coqueiros; cerrado (árvores tortas, capim dourado, cupinzeiros) que vira caatinga (mandacaru, xique-xique, galhos secos, chão rachado) e volta ao cerrado; cidade com nome fictício sorteado ("Bem-vindo a ...", casas, prédios baixos, arranha-céus no centro e "Limite de ... · Volte sempre!") e vilarejos com nome e placas de entrada e saída; placas de distância (ponte, túnel e oficina), pássaros, balões e aviões no céu. Corrida por voltas com o tempo de cada volta e o recorde da melhor volta (a pista é sempre a mesma) e 13 conquistas guardadas no aparelho. Direção com a opção Imediata (sem a demora do volante). Mais realismo: a praia fica só do lado do mar, com faixa de areia e barcos ao longe; ponte sobre um canal e outra sobre um rio correndo; vilarejos sempre no caminho, além da cidade grande. Paredes do túnel e guarda-corpo da ponte são sólidos: o carro raspa (faíscas, barulho e riscos na pintura até a oficina) e, chegando de fora, bate de frente e para. Árvores, casas, postes de luz e placas também são sólidos; postes de cerca e guarda-sóis caem. Opção **Prédios e túnel**: Completos, Simples (casas, prédios e túnel com desenho mais leve, para celulares mais fracos) ou Desligados (sem casas, prédios e túnel: ali a pista passa a céu aberto). Ré: parado, segure o freio (↓ ou a parte de baixo da tela) e o carro anda para trás devagar, com a luz de ré e "R" no painel; parado, as setas ainda deixam manobrar para o lado. |
| **Labirinto do Ratinho** | Leve o ratinho ao queijo enquanto as paredes mudam de lugar. Gato, túneis, ratoeiras e biscoito de força. Modo em combobox (Sozinho com 3 vidas, contra o computador, 2 jogadores no mesmo teclado ou **online** de 2 a 4 jogadores: criar ou entrar com o código), com Dificuldade e Código aparecendo só quando o modo pede. No celular em pé o labirinto fica em pé. |
| **Damas** | Regras oficiais da CBD (64 casas): captura obrigatória em cadeia, Lei da Maioria, dama voadora, Tema Turco e regras de empate. Contra o computador em 4 níveis (Fácil, Médio, Difícil, Mestre — a IA roda num Web Worker), 2 jogadores ou **online** com código de 4 letras (o servidor confere os lances e as regras de empate; propor empate, desistir e revanche com as cores trocadas); desfazer, dica (pensa mais que o nível Mestre e diz se a posição está boa, equilibrada ou perdida), girar tabuleiro, 4 temas de tabuleiro e sons sintetizados. |
| **Dominó** | Dominó brasileiro com 28 peças: duplas (você e o parceiro contra o computador, sem monte), 1 contra 1 ou 3 jogadores com monte para comprar. A 1ª rodada sai com o ás (1|1) ou a sena (6|6), à escolha, e as seguintes com quem ganhou a anterior. Batida simples (1), carroça (2), lá-e-lô (3) e cruzada (4); jogo fechado vale 1 ponto para quem tem menos pontos na mão. Computador em 3 níveis, dica, partidas até 3/6/10 pontos e 4 mesas. |
| **Jogo da Memória** | Vire duas cartas por vez e encontre os pares. Temas Bichos, Frutas e legumes, Dinos e natureza e Música, de 6 a 12 pares (a grade se ajusta à tela). Sozinho, com tempo, jogadas, estrelas, sequência 🔥 e recordes por tema; **contra o Dino**, que lembra das cartas conforme o nível (Esquecido, Atento, Elefante); ou 2 jogadores. Espiar as cartas no início ou durante a partida, teclado (setas + Enter) e cartas que viram em 3D. |
| **Palavra do Dino** | Descubra a palavra secreta em 6 tentativas: verde = letra certa no lugar certo, laranja = está na palavra em outro lugar. **Palavra do dia** (a mesma para todos, uma por tamanho) ou **treino** sem limite, com 4, 5 ou 6 letras; acentos e Ç não contam; só aceita palavras que existem em português (dicionário com plurais e verbos conjugados, com opção de aceitar qualquer sequência); toque numa casa para corrigir qualquer letra; modo difícil, dica no treino, cores de alto contraste, estatísticas com distribuição e compartilhar o resultado. |
| **Xadrez** | Regras completas da FIDE (roque, en passant, promoção à escolha, xeque-mate, afogamento, 50 lances, 3 repetições e material insuficiente), conferidas com o teste *perft*. Contra o computador em 5 níveis (Iniciante a Mestre, num Web Worker), 2 jogadores no mesmo aparelho, **online** com código de 4 letras pelo `server.js` (como no Labirinto; o servidor confere os lances e conta o relógio) e **à distância por link**: cada lance vira um link para mandar pelo WhatsApp, que funciona até no GitHub Pages. Relógio (3+2 a 30 min), peças capturadas e vantagem de material, dica, desfazer, rever a partida lance a lance, digitar o lance (e2e4 ou Cf3), copiar PGN, copiar/carregar FEN, peças desenhadas pelo DinoGames (planas ou **3D**, com degradê, brilho e sombra) e 4 tabuleiros. Efeitos: a peça levanta e assenta ao andar (no roque o rei e a torre em sequência), o peão vira a peça nova num clarão, a peça capturada voa até a faixa de quem capturou (agora num destaque claro e mais fácil de ver) e, no mate, o tabuleiro escurece em volta do rei e as peças do mate brilham. Setas e marcas com o botão direito (a dica também vira seta), **análise da partida** (!! brilhante, ?! imprecisão, ? erro, ?? erro grave, com o melhor lance em seta verde, precisão de cada lado e gráfico) e, no Iniciante e no Fácil, aviso **!** na peça que pode ser capturada de graça. |
| **Paciência** | O clássico jogo de cartas (Klondike), com cartas desenhadas em código e o Dino no verso. Virar 1 ou 3 cartas do monte; toque na carta para ela ir sozinha ao melhor lugar ou arraste cartas e grupos; **tempo**, jogadas e pontos (com bônus de tempo ao vencer); desfazer, dica, recomeçar a mesma partida, ✨ terminar sozinho quando todas as cartas estão viradas, pausa que esconde a mesa, partida salva para continuar depois e recordes por modo (vitórias, melhor tempo, menos jogadas, maior pontuação e sequência de vitórias). 4 mesas e 4 cores de verso. |
| **Poker** | Na regra mais jogada (2 cartas na mão e 5 na mesa), **só por diversão** (as fichas são pontos, não valem dinheiro e não se compram). Contra o computador em 3 níveis (Fácil, Médio, Difícil, que calcula a chance de ganhar simulando as cartas) ou **com amigos no mesmo aparelho** (cada um abre as suas cartas na sua vez); de 2 a 6 na mesa, misturando pessoas e computadores. Mesa oval com dealer, small e big blind, potes laterais no all-in e blinds que dobram a cada 5 ou 10 mãos. Botões Passar/Pagar, Apostar/Aumentar (mínimo, ½ pote, pote, tudo) e Desistir; o nome da sua mão aparece na hora e acende na **tabela das mãos** (Royal Flush … Carta Alta); 💡 dica com a chance de ganhar; regras completas na tela. |
| **Siga o Dino (e Piano Mágico)** | Jogo de memória pensado para crianças: repita a sequência de cores e sons, que ganha um passo a cada acerto e acelera a cada 5. Modelos: disco preto brilhante de 4 cores com botões de vidro em forma de gota, **teclado colorido de 7 notas** (dó vermelho … si roxo) ou **de 12 notas** com as teclas pretas (nomes em sustenido ♯ ou bemol ♭, à escolha). Opção **Tocar livre** para só tocar, sem sequência, e **Executar música (notas)**: um editor de código de notas (ex.: `E[n1/4]; C[n1], E[n1], G[n1];`) que abre, salva e toca a música no piano de 2 oitavas, acendendo teclas e pentagrama (exemplo: Ode à Alegria). Sons para escolher (Suave, Sininho, Clássico, Piano, Órgão de igreja, Inicial, Eletrônico, Harpa, Xilofone, Caixinha de música e os chineses Guzheng, Guqin e Flauta de bambu, além da Flauta de orquestra); ao errar, mensagens de incentivo e notas subindo no mesmo som dos botões. A sequência pode tocar de novo ao errar (ou "fim de jogo"), e o botão 🔁 Repetir toca outra vez na vez do jogador. 3 velocidades, objetivo de 8 a 31 passos ou sem fim. |
| **Pontos e Quadrados** | Ligue dois pontos vizinhos por vez; quem fecha o 4º lado ganha o quadrado (com a inicial do seu nome) e joga de novo. Contra o Dino em 3 níveis (o Difícil sabe entregar as correntes menores e "guardar o controle" no fim) ou 2 jogadores; tabuleiro de 3×3 a 8×8; toque perto do traço ou arraste de um ponto ao vizinho; desfazer, dica, teclado (setas + Enter), nomes dos jogadores, placar guardado e 4 aparências (papel, caderno, lousa, noite). |
| **Corrida dos Dados** | Jogue **1 ou 2 dados** e faça o carrinho avançar pela pista de 24 casas; vence quem completar as voltas (1, 2, 3 ou 5) primeiro. **2 ou 4 carrinhos**, contra o computador ou com até 4 pessoas no mesmo aparelho (os que sobram são do computador). Casas especiais: 🚀 turbo (avança 2), 🛢️ óleo (volta 2), 🔧 box (fica uma vez sem jogar), 🚩 bandeira (retorna para o início da volta), ⭐ estrela (joga de novo) e ❓ surpresa; clássicas, muitas, sorteadas a cada corrida ou nenhuma. Dados iguais (ou 6 com um dado) jogam de novo, no máximo 2 vezes seguidas; **🔥 nitro** (2 por corrida) põe um dado a mais. Dados em 3D, 3 pistas (Oval, Cotovelo e Vulcão, em pé no celular), 3 cenários, histórico, vitórias e recorde de menos jogadas. |
| **Dino Come-Come** | Jogo de labirinto: o Dino filhote come as sementes fugindo de 4 raptores, cada um com seu jeito de caçar (persegue, embosca, cerca e vai e volta). A estrela deixa os raptores com medo e dá para comê-los em sequência (200, 400, 800, 1600 e bônus). **Rugido** que deixa os raptores tontos, frutas bônus, vida extra, túneis, 4 labirintos originais (Selva, Deserto, Vulcão, Geleira) ou visual **Fliperama** em neon, 3 dificuldades e **velocidade ajustável** (de "Bem devagar" para crianças até "Rápida"). Teclado, deslizar o dedo, botões na tela ou controle (gamepad). |
| **AeroHockey** | Hóquei de mesa de ar, versão em JavaScript do projeto Java/libGDX (mesma física: disco com atrito, choque elástico, "bater forte" e gol no meio da lateral). Contra o computador (Fácil, Normal, Difícil), 2 jogadores ou **online** com código de 4 letras (o servidor roda o disco; cada um vê o próprio gol à esquerda, ou embaixo com o celular em pé; valem as opções de quem cria); mouse e dedo (em 2 jogadores, cada dedo na sua metade), setas + Espaço e A S W Z + Shift como no original; mesa na vertical com o celular em pé; partida até 5, 7 ou 10 gols ou sem fim; disco lento, normal ou rápido; vitórias contra o computador guardadas por nível. |
| **Campo Minado** | Versão do DinoGames do Campo Minado em JavaScript (nome do jogador, linhas, colunas e bombas à escolha, células restantes, tempo, Mostrar/Restaurar, histórico de partidas e as cores azuis do original). Novidades: níveis Iniciante, Intermediário e Especialista, 1ª célula sempre sem bomba, bandeira e "?" (botão direito, toque longo ou modo Bandeira), abrir em volta de um número, teclado (setas, Espaço, F), contador de bombas e carinha, campo de pé no celular, números coloridos (opção), sons, melhores tempos por nível e histórico guardado. |
| **Canhão** | Tiro ao alvo, versão em JavaScript do projeto Java/libGDX (mesma tela de 800 × 480, ângulo de 0° a 90° nas setas ← →, Espaço atira, bala a 200 px/s e gravidade 49,8). Novidades: força (↑ ↓), mira com mouse ou dedo (arrastar e soltar), trajetória pontilhada, vento, 10 balas com pontos por anel (na mosca devolve a bala), alvos no ar, atrás de muro e se mexendo; duelo em morros com crateras contra o computador (Fácil, Normal, Difícil) ou 2 jogadores; ritmo como no original, normal ou rápido; recordes por nível. |
| **Pingo** | Pegue a chuva com o balde, versão em JavaScript do projeto Java/libGDX (mundo de 8 × 5, balde pelas setas ou seguindo o toque, uma gota por segundo e 1 ponto por gota). Novidades: varanda com cidade, nuvens e chuva desenhadas em código (Fim de tarde, Dia de garoa ou Noite), balde de metal com carinha que segue as gotas e enche de água até transbordar (+10), gotas douradas (+5), arco-íris (balde largo), granizo para desviar, coração e relógio; sequência que multiplica os pontos até ×4, níveis em que a chuva aperta, tempestade com vento e raios no Difícil; modos Clássico (5 vidas), Contra o tempo (60 s) e Zen; balde normal ou grande, varanda em pé no celular, sons sintetizados e recordes por modo e nível. |
| **Estoura Balões** | Estoure os balões antes que escapem pelo céu. Balões, bolhas de sabão ou os dois; soltos, juntos (cachos amarrados e bolhas grudadas, com bônus por estourar o cacho inteiro) ou misturados. Céu desenhado em código com nuvens em volume, morros e luz por cenário (Dia de sol, Pôr do sol ou Noite de luar); balões de látex com brilho e transparência e bolhas com as cores da película de sabão; combo até ×10, estrela (×5), coração e relógio; modos Clássico (5 vidas), Contra o tempo (60 s) e Livre, 3 níveis, mira pelo teclado, tela em pé no celular, sons sintetizados e recordes. |
| **Desafio dos Triângulos** | Quebra-cabeça de encaixar peças de vidro feitas de triângulos até preencher a figura. 18 figuras (gema, cisne, foguete, dinos, coração, estrela…), que o próprio jogo corta em peças, sempre com solução; figura sorteada e desafio do dia. Três níveis (no Fácil as peças já vêm viradas), tabuleiro com linhas ou só o contorno, mesa clara, de madeira ou escura. A dica considera as peças já colocadas e avisa qual está no lugar errado; desfazer, teclado, estrelas por figura e escala do Ovo ao Gênio. |
| **Cobrinha** | Coma as frutas e cresça. Opções em combobox na mesma tela: modos Clássico, Contra o tempo (60 s), Zen, Obstáculos (o campo muda a cada 5 frutas) e Desafio do dia; sozinho, **contra o Dino** (computador) ou 2 jogadores no mesmo teclado; 4 velocidades, bordas que atravessam ou viram parede, 3 tamanhos de campo e 6 visuais (Naja e Brasa liberados por pontos). Itens: estrela (pontos em dobro), tartaruga (câmera lenta), fantasma (atravessa o corpo) e tesoura (encolhe). No celular, deslizar o dedo e uma fileira de setas (◀ ▲ ▼ ▶ e pausa) na tela, como no Tetris. Fila de direção, movimento suave e recordes por modo. |

## Recursos do app

- **Busca** na tela inicial: filtra os jogos enquanto você digita, pelo nome, pela descrição ou por palavras-chave (ex.: “cartas”, “snake”), sem ligar para acentos; Enter abre o primeiro resultado e Esc limpa (`hub/busca.js`; palavras no campo `busca` de `hub/games.js`)
- **Placar pessoal**: no fim da partida aparece um cartão com os seus pontos (ou tempo, jogadas, vitórias), o seu recorde e as suas 5 melhores partidas: a disputa é com você mesmo. Na primeira vez ele pede o nome; depois aparece sozinho, com a opção de trocar o nome. Fica guardado só no aparelho (`assets/ranking.js`)
- No computador, o botão **⚙ Ocultar opções** esconde as opções do topo do jogo; a escolha vale para todos os jogos
- No celular em pé, as opções do topo de cada jogo ficam recolhidas em **⚙ Opções** (com o resumo do que está escolhido), para o jogo aparecer logo (`assets/opcoes.js`)
- Menu lateral recolhível (gaveta no celular) e janela do jogo com reiniciar, tela cheia e fechar
- **Tutorial de Música**: notas, pauta, claves, figuras, compasso, acidentes, escalas, acordes, piano, violão, flauta doce e como escrever no Siga o Dino, com exemplos em partitura para ouvir e exercícios resolvidos (texto em `tutoriais/musica.html`, baixado só ao abrir; desenhos e som em `hub/tutorial-musica.js`)
- Tema claro/escuro, efeito lanterna, páginas **Sobre** e **Nos apoie**
- **PWA**: botão *Instalar* (Android/Chrome/Edge); aberto dentro de outro app (WhatsApp...), oferece *Abrir no Chrome* e *Copiar o link*; ou *Compartilhar → Adicionar à Tela de Início* (iPhone)
- Funciona offline depois do primeiro acesso (service worker)

## Como rodar localmente

Os jogos usam módulos JavaScript, então é preciso um servidor local (abrir o `index.html` direto não funciona para todos):

```bash
npm start          # ou: node server.js
# abra http://localhost:8080
```

Não há dependências para instalar — o `server.js` usa só o Node.js.

### Som sem estalos (assets/som.js)

Todos os jogos (menos o Siga o Dino, que tem o próprio tratamento, de onde vieram estas ideias) carregam
`assets/som.js` antes do script do jogo. Ele troca o `AudioContext` por um igual com: saída comum com um corte
suave na faixa mais estridente (~3 kHz), agudos arredondados, compressor e limitador; som parado no meio sai numa
rampa de 12 ms em vez de um corte seco; aba escondida, saída do jogo ou interrupção do sistema (ligação, alarme)
baixam a saída a zero antes e sobem devagar na volta; no celular, buffers maiores e um sinal grave inaudível para o
alto-falante não desligar no silêncio. `DinoSom.play(arquivo)` toca sons gravados (.wav/.mp3) pela mesma saída
(Labirinto e Space Invaders).

### Jogos online (Labirinto, Xadrez, Damas e AeroHockey)

O modo online desses jogos usa o próprio `server.js` (WebSocket em `/maze-ws`, `/xadrez-ws`, `/damas-ws` e `/aero-ws`,
sem dependências). Quem cria a partida recebe um código de 4 letras; na mesma rede, os amigos abrem
`http://<IP-do-anfitrião>:8080`, escolhem o jogo → **Online** e digitam o código.

Em cada um desses jogos, o botão **?** (no cartão Online, ou "❓ Como jogar online" no Labirinto) abre uma janela
que explica passo a passo como jogar online; no Xadrez ela tem também a aba **Por link (WhatsApp)**, que explica que
a cada lance se manda um link novo. O texto fica em `assets/online-help.js` (com `assets/online-help.css`).

No GitHub Pages (só arquivos estáticos) os modos locais funcionam, mas o online precisa de um servidor.
O servidor online do DinoGames roda no **Render**: **https://dinogames.onrender.com** (o mesmo `server.js`; a
porta vem da variável `PORT`). O endereço fica em `SERVER`, no `assets/online.js`:

- aberto pelo GitHub Pages (ou outro site só de arquivos), o online conecta em `SERVER`;
- aberto pelo próprio Render ou com `npm start` (localhost / IP da rede), conecta no endereço da página.

Para trocar de serviço (Fly.io, Railway…), basta mudar `SERVER`. Vazio = online só com `npm start`.

**Servidor dormindo e reconexão** (`DinoOnline.connect`, em `assets/online.js`, usado pelos quatro jogos):

- O plano grátis do Render "dorme" depois de ~15 min sem uso e leva até ~1 minuto para acordar. Ao criar ou
  entrar numa partida, o jogo continua tentando por até 90 s e mostra no topo o aviso
  **Acordando o servidor online… Ns** (com **Cancelar**). Esgotado o tempo: **↻ Tentar de novo** ou **✕**.
- Se a conexão cair no meio da partida, o jogo reconecta sozinho e volta para a mesma sala (aviso
  **A conexão caiu. Reconectando…**). A sala fica guardada 10 min no servidor depois que todos saem.
- Cada página aberta tem um identificador (`cid`, só na memória): quem volta recupera o próprio lugar (mesma cor),
  mesmo que o servidor ainda não tenha percebido a queda da conexão antiga (celular sem sinal).
- Enquanto conectado, o jogo manda um `ping` a cada 25 s para a conexão não ser derrubada por ficar parada.
- Se o servidor reiniciou (deploy novo ou ele dormiu), as salas se perdem: aparece
  "Não deu para voltar à partida" e é preciso criar outra.

**Xadrez por link (WhatsApp)** não usa servidor: a partida vai inteira no link (`?j=e2e4.e7e5&v=w`), montado com o
endereço da página aberta. Funciona pelo GitHub Pages, pelo Render ou no PC — mas mande o link a partir do site
publicado (um link de `localhost` não abre no celular do amigo).

## Testes

```bash
npm test
```

Conferem (só com o Node.js, sem instalar nada) se links, ids, lista offline e versão combinam entre os arquivos, a
sintaxe dos scripts, os acordes de violão e o que o servidor entrega ou bloqueia. Ficam em `tests/`.

## Nova versão

Antes de publicar, rode:

```bash
npm test                  # confere os arquivos
npm run versao            # 1.004 -> 1.005 (ou: npm run versao -- 1.100)
```

O script atualiza a versão mostrada no rodapé do menu (`hub/hub.js`), o cache do PWA (`sw.js`) e os
`?v=` dos arquivos `.js`/`.css` de cada página. Quem estiver com o app aberto vê o aviso
**Nova versão do DinoGames disponível → Atualizar**. Se algo ficar preso numa versão antiga, o botão
⟳ no topo (**Limpar o cache e carregar versão atual**) apaga os caches e o service worker do DinoGames (sem mexer nos outros apps) e recarrega.

## Publicar (GitHub Pages)

Todos os caminhos são relativos, então o app funciona em `https://<usuario>.github.io/DinoGames/`.
Ative em *Settings → Pages → Deploy from a branch → main / (root)*. O PWA exige HTTPS, que o GitHub Pages já fornece.

## Estrutura

```
index.html            # app principal (menu + janela dos jogos)
hub/                  # estilos, ícones, catálogo de jogos e lógica do menu
tutoriais/            # texto dos tutoriais, um arquivo por tutorial (carregado por hub/carregador.js)
assets/               # ícone do dinossauro e ícones do PWA
tests/                # testes (npm test)
manifest.webmanifest  # configuração do PWA
sw.js                 # service worker (offline)
Tetris/  SpaceInvaders/  BatalhaNaval/  DinoRally/  Maze/  Damas/  Domino/  Xadrez/  Memoria/  Palavra/  Paciencia/  Poker/  SigaDino/  PontosQuadrados/  CorridaDados/  AeroHockey/  Canhao/  CampoMinado/  Cobrinha/  Pingo/  EstouraBaloes/  Triangulos/
assets/combobox.js    # lista dos <select> no celular (modelo do PCF) e texto entre parênteses menor no combobox
Maze/maze-server.js   # partidas online do Labirinto (usado pelo server.js)
Xadrez/xadrez-server.js · Damas/damas-server.js · AeroHockey/aero-server.js  # partidas online (usados pelo server.js)
AeroHockey/aero-core.js  # física da mesa, usada pela tela e pelo servidor
assets/ranking.js     # placar pessoal: cada jogo avisa o resultado no fim da partida e o cartão aparece
assets/online.js      # endereço do servidor online (Render) e conexão com aviso de servidor acordando e reconexão
SigaDino/sounds.js    # opções de som do Siga o Dino (geradas ou arquivos)
SigaDino/music.js     # leitura do código de notas (Executar música)
SigaDino/musicas/     # músicas do jogo em .txt + lista.js (a lista 🎼 Músicas: para incluir uma, só o .txt e uma linha lá)
scripts/gen-sigadino-sounds.js  # gera os arquivos de SigaDino/sounds/ (sintetizados, livres de direitos)
```

Para adicionar um jogo, crie a pasta dele e inclua uma entrada em `hub/games.js`
(e os arquivos na lista do `sw.js` para funcionar offline).
