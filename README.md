# TADSgraça Adventure

Jogo 2D top-down desenvolvido em equipe como projeto acadêmico (2024) no curso de Análise e Desenvolvimento de Sistemas (UFRN), construído com HTML5 Canvas, CSS3, JavaScript puro e mapas exportados do Tiled.

## Jogue Online

- **Versão jogável (GitHub Pages):** https://alfredobsantos.github.io/AutoriaGame/
- **Vitrine no portfólio:** https://alfredobsantos.github.io/#jogo

## Créditos da Equipe

Projeto desenvolvido em equipe por:

- **[Leandro Moura](https://github.com/leandromoura017)** — sistema de vida, layout da interface, NPCs animados, diálogos e ajustes de combate;
- **[Allefe Felipe](https://github.com/allefe1)** — tela inicial, tela de game over, detecção de colisão, ajustes de inimigos e tela de vitória;
- **[Alfredo Santos](https://github.com/AlfredoBsantos)** — estrutura inicial do projeto, mapa principal e tilesets Tiled, modularização da lógica, efeitos de explosão e integração web;
- **[Lucas Emanoel](https://github.com/Lucas3ar)** — apoio e colaboração durante o desenvolvimento.

## Controles

| Ação | Teclado | Mobile / Touch |
| --- | --- | --- |
| Movimentação | Setas (`↑ ↓ ← →`) | Direcional na tela |
| Ataque | `Espaço` | Botão `ATK` |
| Interagir / Diálogo com NPC | `Q` | Botão `Q` |
| Pausar / Continuar | `P` | Botão `Pausar` na barra superior |
| Reiniciar (após Game Over/Vitória) | `R` | Botão `R` / `Reiniciar` |
| Ativar / Desativar som | Botão `Som` | Botão `Som` na barra superior |

## Funcionalidades

- Mapa 2D baseado em tiles (`Tiled`) com camada de colisão e câmera seguindo o personagem;
- Três NPCs animados com áreas de proximidade e sistema de diálogo interativo;
- Inimigos com perseguição, combate corpo a corpo, animação de explosão e respawn até a condição de vitória;
- Sistema de vidas com corações, invulnerabilidade temporária e telas de Game Over / Vitória;
- Renderização pixel art nítida (`image-rendering: pixelated`) responsiva sem distorcer a resolução lógica (`500x350`);
- Preloader de assets com tela de erro amigável e opção de tentar novamente;
- Auto-pausa ao trocar de aba ou sair da área visível (`visibilitychange` / `postMessage`);
- Trilha chiptune 8-bit procedural via Web Audio API (inicia somente após interação do usuário);
- Controles virtuais para dispositivos móveis.

## Tecnologias

- HTML5 & Canvas 2D API
- CSS3 responsivo com fonte pixel art (`Press Start 2P`)
- JavaScript Vanilla (ES6+)
- Tiled Map Editor (`js/mapaPrincipal.js`, `tileset/*.tsx`)
- Web Audio API

## Como Executar Localmente

Por carregar imagens e scripts locais, recomenda-se servir o diretório com um servidor estático simples:

```bash
# Usando Python 3
python -m http.server 8080

# Ou usando Node.js
npx serve .
```

Depois acesse `http://localhost:8080` no navegador.

## Licenças e Procedência de Recursos

- **Trilha sonora:** o arquivo `musicas/musica1.mp3` original não possuía licença pública confirmada e foi removido na integração para publicação, sendo substituído por uma trilha chiptune 8-bit procedural original gerada via Web Audio API.
- **Tilesets e sprites base** (`Overworld.png`, `character.png`, `objects.png`, `Heart.png`, `log.png`, `NPC_test.png`): compatíveis com o pacote *Zelda-like tilesets and sprites* (ArMM1998 / OpenGameArt, CC0).
- **Artes de tela e efeitos** (`TADSgraca.png`, `v.png`, `gameover.png`, `explosion.png`, `fundo.jpeg`): incluídos no repositório acadêmico original; recomenda-se confirmação formal de procedência/autoria pelos integrantes do grupo caso o projeto passe a ter uso comercial.
