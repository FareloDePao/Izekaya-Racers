# IZAKAYA RACERS — Estado do projeto

## Implementado nesta versão
- Preservada a tela inicial de escolha de modo, abertura e menu principal.
- JOGAR abre a seleção de personagens em transição gradual.
- Grade de oito espaços (4×2): Lilly, Sofi, Yuki e Aeris nos quatro primeiros; os outros quatro seguem vazios e indisponíveis. O painel mostra nome, frase e descrição de cada uma. Após confirmar, clicar em outra personagem troca a escolha.
- Painel de descrição e confirmação de Lilly.
- Navegação somente por mouse e teclado (setas, Enter e Escape). O suporte a controle foi removido.
- Botão VOLTAR permanece oculto na confirmação de saída, inclusive durante o fade.
- Mantidos os painéis de opções e as preferências existentes.

## Botão CONTINUAR e estrutura da SELEÇÃO DE MAPAS
- Ao confirmar Lilly, o botão CONTINUAR aparece abaixo da descrição (roxo escuro → rosa vibrante no hover/seleção, contorno branco, inclinado). O espaço é reservado, sem salto de layout.
- Funciona por mouse e teclado. Enter confirma; Esc no botão volta à grade mantendo Lilly; Esc na grade volta ao menu.
- Não é possível avançar sem personagem confirmada (botão desabilitado e `MapSelect.open()` exige `GameState.character`).
- `src/js/screen-transition.js`: transição escurece → troca → clareia, com bloqueio de entrada durante o processo (respeita `prefers-reduced-motion`).
- `src/js/map-select.js` + `src/css/map-select.css` + `#map-screen`: **seleção de mapas com a arte aprovada** (`assets/backgrounds/map-select-background.jpg`, com o título embutido; `assets/maps/*.jpg`, recortes das artes enviadas). Palco 16:9 em unidades `cqw/cqh`, com fundo desfocado nas laterais de telas ultrawide.
- Mapas: Cidade de Tóquio, Vilarejo Rural, Campos de Arroz e **Aleatório** (sorteia um dos três com uma breve animação). A escolha fica em `GameState.map`; o evento `mapselect:confirm` é disparado. Ainda não há tela seguinte.
- Esc na seleção de mapas retorna à seleção de personagens, preservando a personagem confirmada.
- Ao confirmar um mapa (ou sortear o Aleatório) a tela escurece; o evento `mapselect:confirm` é o ponto de ligação para a futura tela e, por ora, a tela volta a clarear.
- A barra de dicas de controles foi removida desta tela.
- O mouse só muda a seleção quando se move (cursor parado não rouba o foco ao abrir a tela).
- Estado compartilhado: `window.GameState.character`; eventos `mapselect:open` / `mapselect:close`.

## Pendências de assets
O ZIP-base não contém as duas imagens de referência da seleção de personagens. A tela utiliza um fundo provisório em CSS, e o retrato de Lilly é um recorte da arte já existente no menu. Inserir as artes originais quando forem fornecidas.

## Fora do escopo
Corridas, pistas, física de veículos e gameplay não foram iniciados.

## Corrida (nova)
- Motor 3D próprio em WebGL, sem bibliotecas (`src/js/race/gfx.js`). Modelos procedurais das 4 pilotas e dos 4 carros (ver a seção "Modelos 3D refeitos" no fim deste arquivo; `models.js` guarda `Node`, `CHARACTERS` e `poseDriver`; novos carros: registrar em `Models.cars` e apontar `CHARACTERS[id].car`).
- 3 mapas grandes (7–7,7 km por volta, 3 voltas): `tracklayout.js` (traçado/relevo/consultas) e `tracks.js` (terreno, cenário, céu, turbos).
- `race.js`: física com drift e mini-turbos, IA (as outras 3 personagens, sem repetir a do jogador), câmera, HUD, minimapa, pausa.
- Fim de prova: piloto automático, câmera de frente, comemoração, classificação, recompensa em ¥ (salva em `localStorage` → `izakaya-yen`), botões CORRER DE NOVO e CONTINUAR.

## Ajustes da versão atual
- Botão direito, arrastar e seleção de texto bloqueados (o menu de contexto travava o jogo).
- Velocidade real aumentada (`CAR.vmax` 88, aceleração 34); o velocímetro marca no máximo 170 km/h (`CAR.dispMax`).
- Drift reescrito: entra acima de 30 u/s, curva mais suave e conserva velocidade (sem perda durante a derrapagem).
- HUD sem a legenda de teclas; nova aba CONTROLES em Opções. Tab dá zoom no minimapa, R olha para trás (respawn removido).
- Lilly e seu AE86 modelados em alta definição em `src/js/race/lilly-model.js` (carro aberto branco/preto, faróis retráteis, rodas de 8 raios, cabelo espetado, boina com fivela, blusa listrada). As demais personagens seguem com os modelos anteriores.

## Revisão: câmera, rivais, velocímetro e menu
- Câmera de perseguição mais próxima (6,6–7,9 u). Olhar para trás (R) afasta a câmera (+3,4 u).
- Velocímetro: 170 km/h só é atingido com turbo (`CAR.dispRef` = 124 u/s). Curvar gera arrasto (`stepRacer`), então a velocidade oscila nas curvas.
- Rivais: habilidade .985–1.025, `A_LAT` 92, rubber-banding forte quando ficam atrás (+8,5%) e fraco quando lideram (−2%); defendem a linha quando o jogador está colado atrás.
- Menu inicial: botões com subtítulo, painel CARTEIRA (¥, corridas, vitórias, pódios; `src/js/profile.js`, chaves `izakaya-yen` e `izakaya-stats`), pétalas animadas e créditos.
- Lilly e AE86 remodelados (`src/js/race/lilly-model.js`) seguindo a arte de referência: boina facetada com tira e fivela, franja recortada, olhos fechados, blusa listrada, carro aberto com faróis retráteis e vidros escuros.

## Modelos low poly lisos e correções de menu
- Carros e pilotas agora vivem em `src/js/race/lowpoly.js` (substitui `lilly-model.js`): carroceria por seções (poucas facetas grandes), cabine/para-brisa/cockpit simples e rodas de poucos raios, no mesmo estilo do cenário. Carros: AE86 (Lilly), Subaru WRX (Aeris), Challenger (Sofi), RX-7 (Yuki), registrados em `Models.cars`. Cada personagem aponta para o seu em `Models.CHARACTERS[id].car`.
- Cabeças, cabelos (lâminas triangulares), boina, fone, presilhas e roupas por personagem em `HEADS`/`OUTFIT`.
- Opções → Controles: só um botão VOLTAR.
- Botão de tela cheia atualiza ao vivo (`fullscreenchange` e redimensionamento) e reconhece a tela cheia por F11 do navegador.

## Estilo Nintendo 64 nas pilotas e câmera de distância fixa
- Pilotas refeitas com formas redondas e normais suaves (`ell` e `tube` em `lowpoly.js`): cabeça esférica, cabelo em massas lisas com mechas cônicas, boina/fone/laço arredondados. Os carros seguem em facetas.
- Câmera: a suavização agora é aplicada ao deslocamento em relação ao carro, então a distância é constante em qualquer velocidade (perseguição 6,8 u; olhar para trás 9 u; câmera de vitória 9,5 u).
- Saída da corrida: os painéis de fim/pausa são escondidos sem transição em `stop()`; o menu só reaparece depois do escurecimento e clareia em seguida.

## IA, volante e câmera traseira
- Volante: aro no plano XY girando no próprio eixo (rz), inclinado para o piloto (rx −2,57); antes girava como guidão.
- Câmera de olhar para trás: 10,6 u de distância.
- Rivais: linha de corrida (abrem na entrada da curva e fecham no ápice, usando a curvatura `T.K` da pista), perfil de velocidade com `A_LAT` 100, drift iniciado antes de curvas a partir de 1/150 de curvatura e velocidade 42 u/s.
- Rubber-banding: quando o jogador abre vantagem os rivais ganham até +22% de velocidade máxima (+9% até 300 m de diferença e mais +13% além de 120 m); nas curvas esse bônus vale 55%. Quando estão à frente do jogador perdem no máximo 3%.

## Economia e ajustes de IA
- Prêmio por corrida (valores com centavos): 1º ¥300–400, 2º ¥200–300, 3º ¥100–200, 4º abaixo de ¥100 (`REWARD_RANGE` em `race.js`). Sem bônus extras.
- Carteira zerada uma única vez por navegador (`izakaya-econ` = 2 em `profile.js`); estatísticas de corridas foram mantidas.
- Rivais: linha de corrida limitada a ±50% do meio da pista, mirada mais curta em curvas fechadas, drift só em curvas moderadas e perto do centro (solta o drift se passar de 55% da meia-largura), `A_LAT` 84.
- Câmera de olhar para trás: 12,4 u de distância.

## IA de drift por análise de curvas e câmera
- `buildCorners()` analisa cada pista ao carregar: divide em curvas (curvatura > 1/190), com direção, comprimento, ângulo e curvatura máxima; marca como "driftável" as de ≥34 m, ≥0,55 rad e raio médio.
- Cada rival consulta `nextCorner()`: entra no drift pouco antes do início da curva, controla o ângulo seguindo a linha e solta antes do fim (para alinhar e ganhar o mini-turbo). Cancela o drift perto da borda (>55% da meia-largura), fora da pista ou lento.
- Câmera de perseguição: 8,8 u atrás e 4,3 u de altura; olhar para trás 13 u.

## IA — efeito elástico e drift longo
- **Elástico:** se o jogador abre mais de 80 m de vantagem sobre um rival, ele entra em modo "alcance" (velocidade máxima +16% a +56%, proporcional à distância, com mais aderência e giro para não sair nas curvas). Ao ficar a menos de 6 m do jogador ou ultrapassá-lo, volta à velocidade normal. Rivais à frente do jogador não são freados.
- **Drift:** o rival guarda o lado da curva ao entrar e só solta quando a estrada deixa de curvar para esse lado (olhando ~35 m à frente), com um mínimo de 0,6 s, ou se sair do centro, ficar lento ou fora da pista. Curvas longas deixam de ser cortadas em drifts curtos.

## Lilly remodelada e sombra dos carros
- Cabeça da Lilly refeita em unidades reais (escala 1,2): rosto pequeno com olhos fechados e bochechas, franja, mechas laterais e traseiras em lâminas, e boina facetada de oito lados com faixa, tira e fivela prateada.
- `ell()` ganhou a opção `flat` (facetas planas). `assemble()` aceita `hs` (escala) e `hz` (posição Z da cabeça) por carro.
- Sombra: malha 4x2 que lê a altura do chão em cada ponto (`groundAt`), então acompanha ladeiras e diminui um pouco quando o carro está no ar.

## Modelos 3D refeitos (pilotas e carros)
Todos os carros e pilotas foram refeitos do zero a partir das imagens de referência (cada pilota com o seu carro: Lilly → Toyota AE86 Trueno, Sofi → Dodge Challenger conversível, Yuki → Mazda RX-7 FD targa, Aeris → Subaru Impreza WRX STI). Os arquivos antigos (`lowpoly.js`, `lilly-model.js`) foram removidos.
- `src/js/race/m64.js`: biblioteca de malhas. `SM` (malha suave com grupos de suavização e arestas vivas por ângulo), superelipsoides (`ell`), tubos (`tube`), `loft` por seções, `rbox`, rodas (`wheelMesh`), volante, bancos, painel, para-brisa, vidro translúcido e a carroceria por estações (`bodyLoft`) com cavas de roda (`archZs`, `wheelWell`).
- `src/js/race/m64-chars.js`: cabeça grande com rosto liso (só os traços dos olhos fechados), cabelo feito de calota recortada + lâminas sobrepostas (`rows`), boina em cúpula (`beret`, `domeProf`), fone com "b", presilhas (X da Sofi e da Aeris, estrela da Yuki, barras "=" da Yuki), roupa e braços com cotovelo e mão fechada. Registra `Models.CHAR_LP`.
- `src/js/race/m64-cars.js`: os quatro carros completos, com cabine, banco, painel e volante, registrados em `Models.cars`. Cada piloto senta no banco (`drv`) e segura o volante (`steer`).
- `poseDriver` (`models.js`): braços com cinemática de dois ossos, as mãos acompanham o aro do volante; na vitória os braços abrem em "V" para fora da cabeça.
- Brilho: vértices com `emis` negativo viram verniz (especular + fresnel, uniform `uEye` em `gfx.js`); `emis` positivo brilha. Vidros ficam numa malha separada translúcida (`mesh.blend`).
- Em corrida: `CAR_SCALE` = 0,82 (carro + piloto), `CAR_TINT` baixo para não estourar o branco/rosa, sombra que acompanha o relevo. Cerca de 13–15 mil triângulos por carro com piloto.
- As cores de cabelo e boina foram calibradas pela mediana de cada render da referência (o motor clareia cerca de 20% as faces voltadas para cima).
- Folha de modelos (ferramenta de desenvolvimento): `tools/model-sheet.html?char=lilly|sofi|yuki|aeris` renderiza as 5 vistas (frente, 3/4 frontal, lateral, 3/4 traseira, elevada) com sombra de contato. Parâmetros: `sc` (escala de resolução), `v` (vista isolada 0–4), `cam=az,el,dist,x,y,z`, `fov`, `cel=1` (pose de vitória), `cb` (quanto dos braços e do corpo já entrou na pose de vitória, 0–1; sem ele vale o mesmo que `cel`), `steer`, `t`, `tint`. Precisa ser aberto por um servidor local (`python -m http.server`).

## Efeitos da corrida: sombra, fumaça, turbo, comemoração e tela cheia
- `src/js/race/fx.js`: só monta geometria de efeitos. Partículas macias viram *sprites* (`RaceFX.Spr`, 4 vértices por partícula; o círculo, o perfil de transparência e o contorno irregular são calculados no shader), e o resto vai num buffer de malha (`RaceFX.Buf`): faíscas em risco (`streak`), fitas de fogo com seção de 5 vértices (`ribbon`), a chama de escapamento (`flame`, `tipGlow`) e a sombra (`blob`). Tudo sem alocar objetos por quadro. Veja "Otimização e cores do turbo" no fim deste arquivo.
- `race.js` decide onde e quando cada efeito nasce. `carPose(r)` é a pose única do carro: é ela que posiciona o modelo e os efeitos, então nada fica solto. `emitFx(r, dt)` roda a cada passo da física:
  - **Fumaça do drift:** nasce do ponto de contato real das duas rodas traseiras (`car.wheels[2]` e `[3]` na pose atual), sempre as duas juntas. Ritmo por segundo (acumulador) e posição interpolada entre o passo anterior e o atual, então o rastro é contínuo em qualquer velocidade. Herda 36–55% da velocidade do carro, abre para fora, sobe um pouco, tem arrasto e turbulência lenta. Quanto mais derrapagem e velocidade, mais fumaça. As nuvens crescem com desaceleração suave, escurecem de leve com a idade, são ordenadas de trás para frente e desaparecem perto da câmera.
  - **Faíscas do drift:** risquinhos na cor do nível do turbo (branco, azul, laranja, rosa), saindo de cada pneu traseiro, com gravidade e velocidade herdada.
  - **Poeira fora da pista:** a mesma nuvem macia, em marrom, saindo das duas rodas traseiras.
  - **Turbo:** cada carro expõe `car.exhaust` (pontas reais dos canos, no espaço do modelo, as mesmas constantes usadas para modelar os tubos em `m64-cars.js`): AE86 da Lilly tem **um** cano no lado esquerdo; Challenger, RX-7 (dois canos do lado esquerdo) e WRX têm dois. A chama, as brasas e o rastro de brilho saem só daí, na pose atual do carro. A intensidade acende rápido, apaga suave e dá um estouro de ignição quando um turbo novo começa. Mistura normal com cores cheias (a pista é clara e luz somada lavaria tudo para branco); só o clarão da ponta do cano é aditivo.
- Sombra (`shadowOf`): três camadas macias coladas no chão, todas com borda que some aos poucos: sombra projetada pelo sol (deslocada para longe do sol de cada mapa), sombra de contato que segue a pegada do carro (calculada da carroceria em `car.foot`, afinando nas pontas) e uma mancha sob cada pneu. A altura do chão vem de uma grade de 7×3 amostras do terreno (interpolada), então acompanha rampas e curvas inclinadas. No ar fica mais fraca e mais espalhada.
- `gfx.drawDynamic(floats, count, { additive, offset })`: malha dinâmica com mistura aditiva opcional e deslocamento de profundidade para as sombras. `gfx.drawSprites(floats, n, { R, U, additive, glow })`: partículas macias (ver abaixo). O desenho é feito em passadas: sombras → fumaça/poeira → confete e faíscas → brasas e rastro → chamas → clarão aditivo.
- **Comemoração:** a cabeça segue como estava (`cel`, mesmo ritmo e mesma animação). Braços e corpo usam `celebrateBody`, calculado em `race.js` (`r.celBody`) com subida bem mais lenta e partida suave, e balançam em ritmo lento e redondo (aceno a 3,6 rad/s em vez de 9; o quique do tronco deixou de ser um valor absoluto de seno).
- **Tela cheia sem sair pelo ESC:** `src/js/fullscreen-lock.js` pede ao navegador o controle da tecla ESC (Keyboard Lock) enquanto a página está em tela cheia. No Chrome e no Edge o ESC passa a chegar ao jogo (voltar, pausar) e a tela cheia continua. Para sair: botão TELA CHEIA das Opções. Limites do navegador: segurar o ESC por cerca de 2 s ainda sai da tela cheia (trava de segurança que nenhuma página desliga), Firefox e Safari não oferecem o Keyboard Lock, e uma tela cheia aberta pelo F11 não é afetada.

## Otimização e cores do turbo
**Por que o jogo ficava pesado.** A versão anterior montava toda nuvem de fumaça como um disco de várias dezenas de vértices, no processador, e reenviava tudo à placa de vídeo a cada quadro (até cerca de 56 mil vértices dinâmicos). Cada nuvem era grande e translúcida, então sobrepunha-se muito (em média ~1,6 telas de área cobertas, até ~4 telas), o que pesa na placa de vídeo, principalmente em notebooks com vídeo integrado e telas de alta densidade. Além disso, o jogo escrevia no HUD (DOM) a cada quadro, desenhava carros fora da tela e não liberava a memória dos carros da corrida anterior.

**O que mudou**
- **Partículas como sprites** (`gfx.drawSprites`, segundo programa de shader em `gfx.js`): cada nuvem ou brilho é um quadrado de 4 vértices; o disco macio, a borda irregular e a neblina de distância saem do shader. A cor já vem iluminada pelo processador. Isso baixou a geometria da fumaça de ~100 mil para ~19 mil vértices por quadro nos testes.
- **Menos sobreposição:** o raio de cada nuvem tem teto proporcional ao tamanho na tela, a cauda fraquinha some mais cedo (`a < 0,01` não é desenhado, com rampa suave de entrada), nuvens fora do campo de visão ou muito perto/longe são descartadas e a ordem é de trás para frente.
- **Cortes de visibilidade:** carros fora do campo de visão não são desenhados (`frustum()` devolve `vis(x,y,z,raio)`), sombras e chamas deles também não.
- **Sombra:** a sombra projetada só é desenhada com densidade de efeitos acima de 50% e as manchas dos pneus acima de 35%.
- **HUD:** os textos e cores do HUD só são escritos no DOM quando mudam (cache `hc`); tempo e minimapa atualizam a cada 2 quadros. A medida da tela (`resize`) usa um `ResizeObserver`, sem forçar layout todo quadro.
- **Memória:** `disposeCar()` libera as malhas dos carros da corrida anterior ao montar uma nova (antes ficavam na placa de vídeo a cada "correr de novo").
- **Qualidade automática** (`GOV_LV` em `race.js`): o jogo mede o tempo dos quadros em janelas de 20. Abaixo de ~25 FPS desce de nível na primeira janela, abaixo de ~43 FPS desce se durar duas janelas. A resolução cai primeiro (com o FXAA quase não se nota) e só depois a densidade dos efeitos (fumaça, faíscas, chama):

| Nível | Efeitos | Resolução |
|---|---|---|
| Q1 | 100% | 100% |
| Q2 | 100% | 88% |
| Q3 | 85% | 78% |
| Q4 | 70% | 70% |
| Q5 | 55% | 62% |
| Q6 | 40% | 55% |

  Só sobe de volta depois de segurar ~60 FPS por 8 janelas e passado um tempo de espera (12 s; dobra, até 120 s, se cair logo depois de subir). Engasgos de mais de 250 ms (carregamento, aba em segundo plano) e os primeiros ~90 quadros não contam. O nível fica salvo no navegador (`localStorage`, chave `izakaya-perf2`; a versão anterior usava `izakaya-perf` e é ignorada). **F3** liga/desliga um contador no canto da corrida: FPS, nível (Qx/6), tamanho da imagem, FXAA ligado ou não, nome da placa de vídeo e um alerta se o navegador estiver desenhando por software. Para voltar ao Q1 na mão: apague `izakaya-perf2` do armazenamento local do site.
- Medidas (só Chromium sem placa de vídeo real, então servem de comparação e não de valor absoluto): com a resolução reduzida ao mínimo, onde o gargalo é geometria e processador, 37,6 ms → 21,4 ms por quadro (26,6 → 46,7 FPS, 1,76× mais rápido). Em resolução cheia, a fumaça continua custando por preenchimento de tela (igual na versão antiga); aí quem ajuda são o teto de tamanho, os cortes e a qualidade automática.

**Cores do turbo.** A chama dos escapamentos agora segue o nível do turbo, não é mais sempre amarela. `emitFx` lê `r.boostLv` e mistura suavemente a paleta atual até a do nível novo (`F.pal`). `boostLv` é gravado quando o turbo começa: `endDrift` usa o nível do drift (1 azul, 2 laranja, 3 rosa), e faixas de turbo da pista e largada perfeita usam o nível 0 (dourado, a chama de antes). Paletas em `RaceFX.PALS` (`PAL_LV` indexa por nível; cada uma tem 4 paradas: núcleo claro → cor cheia → cor profunda → borda):

| Nível | Origem | Cor da chama | HUD |
|---|---|---|---|
| 0 | faixa de turbo, largada perfeita | dourado → laranja → rosa | amarelo |
| 1 | drift curto | azul-claro → azul | `#5ad0ff` |
| 2 | drift médio | laranja → vermelho | `#ffa13a` |
| 3 | drift longo | rosa-claro → magenta → violeta | `#ff4fd8` |

O clarão da ponta, as brasas e o rastro de brilho usam a mesma paleta. O número e a posição dos escapamentos continuam vindo de `car.exhaust`.

## Antisserrilhado FXAA, teto de pixels e ordem de desenho
**Por que mudou.** O MSAA do navegador (`antialias: true`) multiplica o trabalho de memória e de preenchimento da placa de vídeo, e pesa justamente em placas integradas e telas grandes. Além disso o jogo desligava o MSAA sozinho quando a qualidade automática descia, o que deixava as bordas serrilhadas e a imagem borrada ao mesmo tempo. Agora o contexto WebGL nasce sem MSAA e as bordas são suavizadas por pós-processamento.

- **FXAA** (`gfx.js`, shader `PFS`): a cena é desenhada numa textura (`pp`: cor RGBA + profundidade/stencil, do mesmo tamanho do canvas) e um passe de tela cheia suaviza as bordas por contraste de luminância (algoritmo de Timothy Lottes, versão enxuta: acha a borda, mede até onde ela vai e mistura com o vizinho certo; pixels sem borda saem direto). `gfx.post` liga/desliga (Opções → ANTISSERRILHADO, valor salvo em `GameSettings` como `aa`: `on` ou `off`; troca ao vivo). `gfx.begin(vp, eye)` escolhe o destino e `gfx.end()` faz o passe FXAA; fora da corrida (`tools/model-sheet.html`) o desenho continua direto no canvas. Se a placa não aceitar o framebuffer (`checkFramebufferStatus`), o jogo cai sozinho para o desenho direto.
- **Teto de pixels** (`PIX_MAX` em `race.js`): a imagem é desenhada com no máximo 2,3 milhões de pixels (alta), 1,4 (média) ou 0,8 (baixa), além da escala por qualidade e do nível automático. Uma janela Full HD (2,07 milhões) fica no tamanho real; 1440p e 4K são desenhados no tamanho de uma tela Full HD e esticados pelo navegador, com as bordas já suavizadas.
- **Céu por último** (`gfx.draw(..., { sky: true })`): o céu vai para o fundo da profundidade (`z = w` no vertex shader, `depthFunc(LEQUAL)`, sem gravar profundidade) e é desenhado depois do cenário, então a placa descarta todo pixel de céu que o chão já cobriu.
- **Cenário de perto para longe:** os chunks visíveis são ordenados por distância antes de desenhar, para o que está na frente cobrir o que vem atrás cedo.
- **Aviso de renderização por software:** `gfx.info` lê o nome da placa (`WEBGL_debug_renderer_info`). Se for SwiftShader, llvmpipe ou equivalente, a corrida mostra por 12 s um aviso para ligar a aceleração de hardware do navegador, porque nenhum ajuste do jogo compensa isso.
- **Medidas** (Chromium com renderizador por software, 960×540, grade de largada com 4 carros; servem só de comparação): MSAA 4x 106,9 ms por quadro, versão nova com FXAA 54,6 ms, versão nova sem antisserrilhado 37,4 ms. O custo do MSAA é muito maior em software do que numa placa de vídeo real, então o ganho real tende a ser menor.
