# IZAKAYA RACERS — Interface e seleção de personagens

Menu web em HTML, CSS e JavaScript puro. A nova arte enviada de cenário (com o logo já integrado) é usada diretamente como fundo; os elementos da interface são independentes e interativos.

## Como executar

1. Extraia o ZIP mantendo a estrutura de pastas.
2. Abra `index.html` no Google Chrome ou Microsoft Edge.
3. Para uma execução local mais consistente, inicie um servidor estático na pasta do projeto:
   - Python: `python -m http.server 8000`
   - Acesse `http://localhost:8000`.

A fonte Barlow Condensed é carregada do Google Fonts quando há conexão. O projeto tem fontes alternativas locais do sistema.

## Animação de abertura

Ao iniciar, o jogo exibe uma tela branca com os créditos “DEVELOPMENT BY ALKOÓLATRAS” e um pneu animado em CSS. Os créditos desaparecem, a tela escurece e o cenário do menu clareia gradualmente. A abertura aguarda o carregamento do cenário e respeita uma duração mínima para manter o ritmo visual. Não depende de imagens extras nem bibliotecas externas.

## Controles

- Mouse: passe sobre uma opção para selecioná-la e clique para confirmar.
- Teclado: setas para cima/baixo navegam; Enter confirma; Escape fecha painéis.
- Na tela inicial, as setas escolhem entre tela cheia e modo janela.

## Opções

Volume, qualidade e resolução são armazenados no `localStorage` do navegador. O volume fica salvo como preferência para integração futura com áudio; esta entrega não inclui trilha ou efeitos sonoros. Qualidade é registrada como preferência da interface. A opção de tela cheia utiliza a Fullscreen API do navegador. O botão SAIR tenta fechar a guia; navegadores normalmente bloqueiam o fechamento de guias que não foram abertas por script, então pode ser necessário fechá-la manualmente.

## Estrutura

- `assets/backgrounds`: cenário principal fornecido.
- `assets/logos`: logo vetorial da interface.
- `src/css`: estilos base, menu e responsividade.
- `src/js`: configurações, navegação, comportamento dos painéis e inicialização.
- `docs`: documentação complementar.
- `dist`: reservado para builds de distribuição.

## Escopo

Esta versão inclui corridas 3D (ver docs/PROJECT.md).


## Tela cheia

O menu ocupa toda a área disponível da janela desde o início. Para entrar no modo de tela cheia real (ocultando as barras do navegador), o jogo solicita essa permissão na primeira interação com mouse ou teclado, conforme as regras de segurança do Chrome e do Edge. Também é possível alternar o modo pela opção **TELA CHEIA** no painel de opções.

O **ESC não fecha mais a tela cheia** no Chrome e no Edge (o jogo pede ao navegador o controle da tecla): ele continua servindo para voltar e pausar. Para sair da tela cheia use o botão **TELA CHEIA** nas opções. Limites do navegador: segurar o ESC por cerca de 2 segundos ainda sai da tela cheia, e Firefox e Safari não permitem esse bloqueio.

## Escolha do modo de exibição

Ao abrir o jogo, escolha **TELA CHEIA** ou **MODO JANELA**. A animação de abertura e o carregamento do cenário começam somente depois dessa escolha. Se o navegador bloquear a tela cheia, o jogo continua em modo janela.


## Seleção de personagens

A opção **JOGAR** abre a tela de seleção com oito espaços em grade 4×2. Lilly, Sofi, Yuki e Aeris ocupam os quatro primeiros espaços; os outros quatro permanecem vazios e indisponíveis até receberem artes. A navegação aceita mouse e setas do teclado; Enter confirma e Escape retorna ao menu.

**Observação sobre os arquivos de referência:** o ZIP recebido contém somente a arte de fundo do menu principal. A arte específica “Seleção de Personagens em Sakura Neon.png” e a referência de grade “Seleção de Personagens Neon no Japão.png” não vieram no pacote. Para não substituir nem inventar essas artes, a tela nova usa um fundo gráfico provisório em CSS. O retrato provisório de Lilly foi recortado da personagem que já aparece na imagem original do menu; substitua `assets/characters/lilly-portrait.png` pela extração correta quando a referência original estiver disponível.

## Botão CONTINUAR e seleção de mapas

Depois de confirmar Lilly, aparece o botão **CONTINUAR**. Ele leva à tela **SELEÇÃO DE MAPAS** por uma transição de escurecimento e clareamento. Ela usa a arte de fundo e as miniaturas dos mapas fornecidas (Tóquio, Vilarejo, Campos de Arroz e Aleatório). Veja `docs/PROJECT.md` e `docs/CONTROLS.md`.

## Confirmação de saída

A confirmação de saída não mostra o botão **VOLTAR**. O botão permanece oculto durante o fechamento e só é restaurado depois do término da transição.

## Corrida
Controles: ↑↓←→ ou WASD dirigem, Espaço faz drift, Tab dá zoom no minimapa e R olha para trás. Consulte `docs/CONTROLS.md` ou OPÇÕES → CONTROLES.

## Efeitos da corrida

Sombra macia que segue a forma do carro e o relevo, fumaça e faíscas saindo das duas rodas traseiras durante o drift, e chamas de turbo que saem só dos escapamentos reais de cada carro (um na Lilly, dois nos outros) e mudam de cor com o nível do turbo: dourado (faixas de turbo e largada perfeita), azul, laranja e rosa (níveis do drift). Código em `src/js/race/fx.js` e `src/js/race/race.js`; detalhes em `docs/PROJECT.md`.

## Modelos 3D

Pilotas e carros em low poly estilo Nintendo 64 (`src/js/race/m64*.js`). Para rever qualquer combinação em cinco ângulos, abra `tools/model-sheet.html?char=lilly` (ou `sofi`, `yuki`, `aeris`) por um servidor local. Detalhes em `docs/PROJECT.md`.

## Desempenho

Partículas desenhadas como sprites, carros e efeitos fora da tela descartados, HUD escrito só quando muda e memória dos carros liberada entre corridas. As bordas são suavizadas por **FXAA** (mais leve que o MSAA; dá para desligar em OPÇÕES → ANTISSERRILHADO), a imagem tem um teto de pixels (monitores 1440p e 4K desenham no tamanho Full HD) e o céu é desenhado por último. Há também uma **qualidade automática**: se os quadros por segundo caírem, o jogo reduz primeiro a resolução e depois a densidade dos efeitos, e volta ao normal sozinho quando a máquina aguenta. A tecla **F3** mostra FPS, nível ("Q1/6" é o melhor), tamanho da imagem, FXAA e o nome da placa de vídeo; se o navegador estiver desenhando por software, o jogo avisa. O nível fica salvo no navegador. Detalhes em `docs/PROJECT.md`.
