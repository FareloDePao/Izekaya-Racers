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
- Folha de modelos (ferramenta de desenvolvimento): `tools/model-sheet.html?char=lilly|sofi|yuki|aeris` renderiza as 5 vistas (frente, 3/4 frontal, lateral, 3/4 traseira, elevada) com sombra de contato. Parâmetros: `sc` (escala de resolução), `v` (vista isolada 0–4), `cam=az,el,dist,x,y,z`, `fov`, `cel=1` (pose de vitória), `steer`, `t`, `tint`. Precisa ser aberto por um servidor local (`python -m http.server`).
