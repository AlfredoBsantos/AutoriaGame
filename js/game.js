(function () {
  'use strict';

  const startScreen = document.getElementById('start-screen');
  const pauseScreen = document.getElementById('pause-screen');
  const errorScreen = document.getElementById('error-screen');
  const errorMessageEl = document.getElementById('error-message');
  const loadingStatusEl = document.getElementById('loading-status');

  const startButton = document.getElementById('start-button');
  const pauseButton = document.getElementById('pause-button');
  const resumeButton = document.getElementById('resume-button');
  const pauseRestartButton = document.getElementById('pause-restart-button');
  const restartButton = document.getElementById('restart-button');
  const soundButton = document.getElementById('sound-button');
  const retryButton = document.getElementById('retry-button');

  const canvas = document.getElementById('gameCanvas');
  if (!canvas) {
    return;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return;
  }
  ctx.imageSmoothingEnabled = false;

  const mapData = typeof TileMaps !== 'undefined' ? TileMaps['mapaPrincipal'] : null;
  const tileSize = 16;
  const mapWidth = mapData ? mapData.width * tileSize : 0;
  const mapHeight = mapData ? mapData.height * tileSize : 0;

  // Assets do jogo com preloader e fallback de erro
  const assetSources = {
    tileset: './img/Overworld.png',
    victory: './img/v.png',
    gameOver: './img/gameover.png',
    character: './img/character.png',
    heart: './img/Heart.png',
    enemy: './img/log.png',
    explosion: './img/explosion.png',
    npc: './img/NPC_test.png',
  };

  const assets = {};
  let assetsLoaded = false;

  function loadAssets() {
    loadingStatusEl.textContent = 'Carregando recursos...';
    startButton.disabled = true;
    errorScreen.classList.add('hidden');

    if (!mapData || !Array.isArray(mapData.layers)) {
      showError('Mapa principal não encontrado ou inválido.');
      return;
    }

    const entries = Object.entries(assetSources);
    const promises = entries.map(([key, src]) => {
      return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => {
          assets[key] = img;
          resolve();
        };
        img.onerror = () => {
          reject(new Error(`Falha ao carregar imagem: ${src}`));
        };
        img.src = src;
      });
    });

    Promise.all(promises)
      .then(() => {
        assetsLoaded = true;
        loadingStatusEl.textContent = 'Pronto para jogar!';
        startButton.disabled = false;
      })
      .catch((err) => {
        assetsLoaded = false;
        showError(err.message || 'Falha ao carregar recursos do jogo.');
      });
  }

  function showError(message) {
    errorMessageEl.textContent = message;
    errorScreen.classList.remove('hidden');
  }

  // Sintetizador chiptune 8-bit original via Web Audio API (substitui MP3 sem licença confirmada)
  const chiptune = {
    ctx: null,
    enabled: false,
    timerId: null,
    step: 0,
    melody: [261.63, 329.63, 392.0, 523.25, 392.0, 329.63, 293.66, 349.23, 440.0, 349.23, 329.63, 293.66],
    init() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          this.ctx = new AudioCtx();
        }
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    },
    playNote(freq, duration = 0.16, type = 'square', volume = 0.035) {
      if (!this.ctx || !this.enabled) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(volume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + duration);
    },
    playSfx(kind) {
      if (!this.enabled) return;
      this.init();
      if (kind === 'attack') this.playNote(520, 0.08, 'sawtooth', 0.05);
      if (kind === 'hit') this.playNote(180, 0.14, 'triangle', 0.06);
      if (kind === 'victory') this.playNote(659.25, 0.25, 'square', 0.05);
    },
    start() {
      if (!this.enabled) return;
      this.init();
      if (this.timerId) return;
      this.timerId = window.setInterval(() => {
        if (!this.enabled || isPaused || isGameOver || isVictory || !gameStarted) return;
        const freq = this.melody[this.step % this.melody.length];
        this.playNote(freq, 0.17, 'square', 0.025);
        this.step++;
      }, 240);
    },
    stop() {
      if (this.timerId) {
        window.clearInterval(this.timerId);
        this.timerId = null;
      }
    },
    toggle() {
      this.enabled = !this.enabled;
      soundButton.textContent = this.enabled ? 'Som: ON' : 'Som: OFF';
      soundButton.setAttribute('aria-pressed', String(this.enabled));
      if (this.enabled) {
        this.start();
      } else {
        this.stop();
      }
    },
  };

  // Estado principal do jogo
  let gameStarted = false;
  let isPaused = false;
  let isGameOver = false;
  let isVictory = false;
  let animationFrameId = null;
  let respawnTimerId = null;
  let lastFrameTime = 0;

  const targetFPS = 60;
  const frameDuration = 1000 / targetFPS;
  const totalEnemies = 3;
  let defeatedEnemies = 0;
  let attackHitRegistered = false;

  const player = {
    x: 100,
    y: 100,
    width: 16,
    height: 32,
    frameX: 0,
    frameY: 0,
    attackFrameX: 0,
    attackFrameY: 4,
    speed: 1.4,
    direction: 'down',
    isMoving: false,
    isAttacking: false,
    animationSpeed: 100,
    lastAnimationUpdate: 0,
    lives: 3,
    maxLives: 5,
    invulnerable: false,
    invulnerabilityDuration: 2200,
    lastDamageTime: 0,
  };

  const enemy = {
    x: 200,
    y: 400,
    width: 32,
    height: 32,
    frameX: 0,
    frameY: 0,
    speed: 0.7,
    animationSpeed: 200,
    lastAnimationUpdate: 0,
    lastAttackTime: 0,
    life: 100,
    isAlive: true,
    isExploding: false,
    explosionStartTime: 0,
    deathCount: 0,
  };

  const camera = {
    x: 0,
    y: 0,
    width: canvas.width,
    height: canvas.height,
  };

  function createInitialNPCs() {
    return [
      {
        x: 350,
        y: 37,
        width: 16,
        height: 32,
        frameX: 0,
        frameY: 0,
        lastAnimationUpdate: 0,
        animationSpeed: 200,
        dialogue: [
          { speaker: 'npc', text: 'Olá, viajante! Você está perdido?' },
          { speaker: 'player', text: 'Não estou perdido, só explorando o local.' },
          { speaker: 'npc', text: 'Bem, cuidado! Há perigos à frente.' },
          { speaker: 'player', text: 'Obrigado pelo aviso! Vou me preparar.' },
        ],
        dialogueIndex: 0,
        dialogueCompleted: false,
        visible: false,
        dialogueStarted: false,
      },
      {
        x: 113,
        y: 242,
        width: 16,
        height: 32,
        frameX: 0,
        frameY: 0,
        lastAnimationUpdate: 0,
        animationSpeed: 200,
        dialogue: [
          { speaker: 'npc', text: 'O sol está forte hoje, não acha?' },
          { speaker: 'player', text: 'Sim, vou buscar sombra logo.' },
          { speaker: 'npc', text: 'Boa ideia, tome cuidado com os inimigos.' },
        ],
        dialogueIndex: 0,
        dialogueCompleted: false,
        visible: false,
        dialogueStarted: false,
      },
      {
        x: 738,
        y: 325,
        width: 16,
        height: 32,
        frameX: 0,
        frameY: 0,
        lastAnimationUpdate: 0,
        animationSpeed: 200,
        dialogue: [
          { speaker: 'npc', text: 'Você já ouviu as histórias deste lugar?' },
          { speaker: 'player', text: 'Ainda não, o que há para saber?' },
          { speaker: 'npc', text: 'Dizem que há um tesouro escondido aqui perto.' },
          { speaker: 'player', text: 'Interessante! Vou procurar por ele.' },
        ],
        dialogueIndex: 0,
        dialogueCompleted: false,
        visible: false,
        dialogueStarted: false,
      },
    ];
  }

  let npcs = createInitialNPCs();

  const keys = Object.create(null);

  function calculateDistance(x1, y1, x2, y2) {
    return Math.hypot(x2 - x1, y2 - y1);
  }

  function checkCollision(x, y) {
    if (!mapData || !mapData.layers) return false;
    const collisionLayer = mapData.layers.find((layer) => layer.name === 'colisao');
    if (!collisionLayer || !collisionLayer.data) return false;

    const tileX = Math.floor(x / tileSize);
    const tileY = Math.floor(y / tileSize);
    if (tileX < 0 || tileY < 0 || tileX >= mapData.width || tileY >= mapData.height) {
      return true;
    }
    const tileIndex = tileY * mapData.width + tileX;
    return collisionLayer.data[tileIndex] === 1441;
  }

  function takeDamage(amount) {
    const now = Date.now();
    if (!player.invulnerable && player.lives > 0) {
      player.lives = Math.max(0, player.lives - amount);
      player.invulnerable = true;
      player.lastDamageTime = now;
      chiptune.playSfx('hit');
      if (player.lives <= 0) {
        isGameOver = true;
      }
    }
  }

  function updatePlayerState() {
    if (player.invulnerable && Date.now() - player.lastDamageTime > player.invulnerabilityDuration) {
      player.invulnerable = false;
    }
  }

  function respawnEnemy() {
    if (respawnTimerId) {
      window.clearTimeout(respawnTimerId);
      respawnTimerId = null;
    }
    if (enemy.deathCount < totalEnemies - 1 && !isGameOver && !isVictory) {
      respawnTimerId = window.setTimeout(() => {
        if (isGameOver || isVictory) return;
        enemy.x = 200 + Math.random() * 200;
        enemy.y = 320 + Math.random() * 140;
        enemy.life = 100;
        enemy.isAlive = true;
        enemy.isExploding = false;
        enemy.deathCount++;
        respawnTimerId = null;
      }, 2500);
    }
  }

  function triggerPlayerAttack() {
    if (player.isAttacking || isPaused || isGameOver || isVictory) return;
    player.isAttacking = true;
    player.attackFrameX = 0;
    attackHitRegistered = false;
    if (player.direction === 'down') player.attackFrameY = 4;
    if (player.direction === 'up') player.attackFrameY = 5;
    if (player.direction === 'right') player.attackFrameY = 6;
    if (player.direction === 'left') player.attackFrameY = 7;
    chiptune.playSfx('attack');
  }

  function processPlayerAttackHit() {
    if (!player.isAttacking || attackHitRegistered || !enemy.isAlive) return;
    const attackRange = 46;
    const distance = calculateDistance(
      player.x + player.width / 2,
      player.y + player.height / 2,
      enemy.x + enemy.width / 2,
      enemy.y + enemy.height / 2
    );

    if (distance <= attackRange) {
      attackHitRegistered = true;
      enemy.life -= 50;
      if (enemy.life <= 0) {
        defeatedEnemies++;
        enemy.isAlive = false;
        enemy.isExploding = true;
        enemy.explosionStartTime = performance.now();
        if (defeatedEnemies >= totalEnemies) {
          isVictory = true;
          chiptune.playSfx('victory');
        }
      }
    }
  }

  function movePlayer() {
    player.isMoving = false;
    const maxX = Math.max(0, mapWidth - player.width);
    const maxY = Math.max(0, mapHeight - player.height);

    if (!player.isAttacking) {
      if (keys['ArrowUp'] && player.y > 0 && !checkCollision(player.x + 8, player.y - player.speed)) {
        player.y -= player.speed;
        player.frameY = 2;
        player.direction = 'up';
        player.isMoving = true;
      }
      if (keys['ArrowDown'] && player.y < maxY && !checkCollision(player.x + 8, player.y + player.height + player.speed)) {
        player.y += player.speed;
        player.frameY = 0;
        player.direction = 'down';
        player.isMoving = true;
      }
      if (keys['ArrowLeft'] && player.x > 0 && !checkCollision(player.x - player.speed, player.y + 16)) {
        player.x -= player.speed;
        player.frameY = 3;
        player.direction = 'left';
        player.isMoving = true;
      }
      if (keys['ArrowRight'] && player.x < maxX && !checkCollision(player.x + player.width + player.speed, player.y + 16)) {
        player.x += player.speed;
        player.frameY = 1;
        player.direction = 'right';
        player.isMoving = true;
      }
    }

    if (keys[' ']) {
      triggerPlayerAttack();
    }
  }

  function updateAnimation() {
    const now = Date.now();
    if (now - player.lastAnimationUpdate >= player.animationSpeed) {
      player.lastAnimationUpdate = now;
      if (player.isAttacking) {
        player.attackFrameX = (player.attackFrameX + 1) % 4;
        if (player.attackFrameX === 0) {
          player.isAttacking = false;
          attackHitRegistered = false;
        }
      } else if (player.isMoving) {
        player.frameX = (player.frameX + 1) % 4;
      } else {
        player.frameX = 0;
      }
    }
  }

  function moveEnemy() {
    if (!enemy.isAlive) return;
    if (!npcs[0].dialogueCompleted) return;

    const dx = player.x - enemy.x;
    const dy = player.y - enemy.y;
    const distance = Math.hypot(dx, dy);

    if (distance > 12) {
      enemy.x += (dx / distance) * enemy.speed;
      enemy.y += (dy / distance) * enemy.speed;

      const now = Date.now();
      if (now - enemy.lastAnimationUpdate >= enemy.animationSpeed) {
        enemy.lastAnimationUpdate = now;
        enemy.frameX = (enemy.frameX + 1) % 3;
      }
    } else {
      const now = Date.now();
      if (now - enemy.lastAttackTime >= 1000) {
        enemy.lastAttackTime = now;
        takeDamage(1);
      }
    }
  }

  function checkEnemyCollision() {
    if (!enemy.isAlive) return;
    const hit =
      player.x + player.width > enemy.x &&
      player.x < enemy.x + enemy.width &&
      player.y + player.height > enemy.y &&
      player.y < enemy.y + enemy.height;

    if (hit) {
      takeDamage(1);
    }
  }

  function updateCamera() {
    camera.x = Math.max(0, Math.min(player.x - camera.width / 2, mapWidth - camera.width));
    camera.y = Math.max(0, Math.min(player.y - camera.height / 2, mapHeight - camera.height));
  }

  function updateNPCs() {
    const now = Date.now();
    npcs.forEach((n) => {
      if (now - n.lastAnimationUpdate >= n.animationSpeed) {
        n.lastAnimationUpdate = now;
        n.frameX = (n.frameX + 1) % 4;
      }
      const distance = calculateDistance(player.x, player.y, n.x, n.y);
      n.visible = distance <= 55;
      if (!n.visible) {
        n.dialogueStarted = false;
      }
    });
  }

  function interactWithNPC() {
    if (isPaused || isGameOver || isVictory || !gameStarted) return;
    npcs.forEach((n) => {
      if (!n.visible || n.dialogueCompleted) return;
      if (!n.dialogueStarted) {
        n.dialogueStarted = true;
        n.dialogueIndex = 0;
      } else {
        n.dialogueIndex++;
        if (n.dialogueIndex >= n.dialogue.length) {
          n.dialogueCompleted = true;
          n.dialogueStarted = false;
        }
      }
    });
  }

  function drawMap() {
    const { layers, width } = mapData;
    layers.forEach((layer) => {
      if (!layer.data) return;
      const { data } = layer;
      for (let index = 0; index < data.length; index++) {
        const tile = data[index];
        if (tile !== 0) {
          const sourceX = ((tile - 1) % 40) * tileSize;
          const sourceY = Math.floor((tile - 1) / 40) * tileSize;
          const destX = (index % width) * tileSize - camera.x;
          const destY = Math.floor(index / width) * tileSize - camera.y;
          if (
            destX + tileSize > 0 &&
            destX < camera.width &&
            destY + tileSize > 0 &&
            destY < camera.height
          ) {
            ctx.drawImage(
              assets.tileset,
              sourceX,
              sourceY,
              tileSize,
              tileSize,
              Math.floor(destX),
              Math.floor(destY),
              tileSize,
              tileSize
            );
          }
        }
      }
    });
  }

  function drawPlayer() {
    const drawX = Math.floor(player.x - camera.x);
    const drawY = Math.floor(player.y - camera.y);

    if (player.invulnerable && Math.floor(Date.now() / 120) % 2 === 0) {
      ctx.globalAlpha = 0.5;
    }

    if (player.isAttacking) {
      ctx.drawImage(
        assets.character,
        player.attackFrameX * player.width * 2,
        player.attackFrameY * player.height,
        player.width * 2,
        player.height,
        drawX - player.width / 2,
        drawY,
        player.width * 2,
        player.height
      );
    } else {
      ctx.drawImage(
        assets.character,
        player.frameX * player.width,
        player.frameY * player.height,
        player.width,
        player.height,
        drawX,
        drawY,
        player.width,
        player.height
      );
    }
    ctx.globalAlpha = 1;
  }

  function drawNPCs() {
    npcs.forEach((n) => {
      const drawX = Math.floor(n.x - camera.x);
      const drawY = Math.floor(n.y - camera.y);
      ctx.drawImage(
        assets.npc,
        n.frameX * n.width,
        n.frameY * n.height,
        n.width,
        n.height,
        drawX,
        drawY,
        n.width,
        n.height
      );

      if (n.visible && !n.dialogueCompleted && !n.dialogueStarted) {
        ctx.fillStyle = 'rgba(11, 18, 32, 0.88)';
        ctx.fillRect(drawX - 18, drawY - 18, 52, 14);
        ctx.fillStyle = '#e0f878';
        ctx.font = '8px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('[Q] Falar', drawX + 8, drawY - 8);
      }
    });
  }

  function drawDialogues() {
    npcs.forEach((n) => {
      if (n.visible && !n.dialogueCompleted && n.dialogueStarted) {
        const currentDialogue = n.dialogue[n.dialogueIndex];
        if (!currentDialogue) return;

        const boxW = canvas.width * 0.88;
        const boxH = 82;
        const boxX = (canvas.width - boxW) / 2;
        const boxY = canvas.height - boxH - 10;

        ctx.fillStyle = 'rgba(8, 13, 26, 0.92)';
        ctx.fillRect(boxX, boxY, boxW, boxH);
        ctx.strokeStyle = '#e0f878';
        ctx.lineWidth = 2;
        ctx.strokeRect(boxX, boxY, boxW, boxH);

        ctx.textAlign = 'left';
        ctx.font = 'bold 12px monospace';
        ctx.fillStyle = currentDialogue.speaker === 'npc' ? '#e0f878' : '#38bdf8';
        ctx.fillText(currentDialogue.speaker.toUpperCase(), boxX + 12, boxY + 22);

        ctx.fillStyle = '#f8fafc';
        ctx.font = '13px sans-serif';
        ctx.fillText(currentDialogue.text, boxX + 12, boxY + 46);

        ctx.fillStyle = '#94a3b8';
        ctx.font = '10px monospace';
        ctx.fillText('Pressione Q para continuar...', boxX + 12, boxY + 68);
      }
    });
  }

  function drawEnemy() {
    if (enemy.isAlive) {
      ctx.drawImage(
        assets.enemy,
        enemy.frameX * enemy.width,
        enemy.frameY * enemy.height,
        enemy.width,
        enemy.height,
        Math.floor(enemy.x - camera.x),
        Math.floor(enemy.y - camera.y),
        enemy.width,
        enemy.height
      );
    } else if (enemy.isExploding) {
      const explosionDuration = 900;
      const frameDuration = explosionDuration / 12;
      const elapsed = performance.now() - enemy.explosionStartTime;
      const frameIndex = Math.floor(elapsed / frameDuration);

      if (elapsed < explosionDuration) {
        const columns = 4;
        const frameX = frameIndex % columns;
        const frameY = Math.floor(frameIndex / columns);
        ctx.drawImage(
          assets.explosion,
          frameX * 180,
          frameY * 180,
          180,
          180,
          Math.floor(enemy.x - camera.x),
          Math.floor(enemy.y - camera.y),
          enemy.width,
          enemy.height
        );
      } else {
        enemy.isExploding = false;
        respawnEnemy();
      }
    }
  }

  function drawHUD() {
    const heartSize = 20;
    const startX = 10;
    const startY = 10;
    const spacing = 4;

    for (let i = 0; i < player.lives; i++) {
      ctx.drawImage(assets.heart, startX + (heartSize + spacing) * i, startY, heartSize, heartSize);
    }

    ctx.fillStyle = 'rgba(8, 13, 26, 0.78)';
    ctx.fillRect(canvas.width - 138, 8, 130, 22);
    ctx.fillStyle = '#e0f878';
    ctx.font = '10px monospace';
    ctx.textAlign = 'right';
    ctx.fillText(`Inimigos: ${defeatedEnemies}/${totalEnemies}`, canvas.width - 14, 23);
  }

  function drawEndOverlay(image, caption) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    ctx.fillStyle = 'rgba(8, 13, 26, 0.84)';
    ctx.fillRect(0, canvas.height - 34, canvas.width, 34);
    ctx.fillStyle = '#e0f878';
    ctx.font = '11px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(caption, canvas.width / 2, canvas.height - 13);
  }

  function stopLoop() {
    if (animationFrameId !== null) {
      window.cancelAnimationFrame(animationFrameId);
      animationFrameId = null;
    }
  }

  function scheduleLoop() {
    stopLoop();
    lastFrameTime = performance.now();
    animationFrameId = window.requestAnimationFrame(gameLoop);
  }

  function gameLoop(currentTime) {
    if (!gameStarted || isPaused) {
      animationFrameId = null;
      return;
    }

    const deltaTime = currentTime - lastFrameTime;
    if (deltaTime < frameDuration) {
      animationFrameId = window.requestAnimationFrame(gameLoop);
      return;
    }
    lastFrameTime = currentTime;

    if (isVictory) {
      drawEndOverlay(assets.victory, 'Vitória! Pressione R ou clique em Reiniciar.');
      animationFrameId = null;
      return;
    }

    if (isGameOver) {
      drawEndOverlay(assets.gameOver, 'Game Over — Pressione R ou clique em Reiniciar.');
      animationFrameId = null;
      return;
    }

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingEnabled = false;

    updateCamera();
    drawMap();
    movePlayer();
    updateAnimation();
    processPlayerAttackHit();
    drawPlayer();

    updateNPCs();
    drawNPCs();
    moveEnemy();
    drawEnemy();
    updatePlayerState();
    checkEnemyCollision();
    drawHUD();
    drawDialogues();

    animationFrameId = window.requestAnimationFrame(gameLoop);
  }

  function setPaused(paused) {
    if (!gameStarted || isGameOver || isVictory) return;
    isPaused = paused;
    pauseButton.textContent = isPaused ? 'Continuar' : 'Pausar';
    pauseButton.setAttribute('aria-pressed', String(isPaused));
    pauseScreen.classList.toggle('hidden', !isPaused);

    if (isPaused) {
      stopLoop();
    } else {
      canvas.focus();
      scheduleLoop();
    }
  }

  function resetGame() {
    if (!assetsLoaded) return;
    stopLoop();
    if (respawnTimerId) {
      window.clearTimeout(respawnTimerId);
      respawnTimerId = null;
    }

    isGameOver = false;
    isVictory = false;
    isPaused = false;
    defeatedEnemies = 0;
    attackHitRegistered = false;

    player.x = 100;
    player.y = 100;
    player.lives = 3;
    player.direction = 'down';
    player.frameX = 0;
    player.frameY = 0;
    player.isMoving = false;
    player.isAttacking = false;
    player.invulnerable = false;

    enemy.x = 200;
    enemy.y = 400;
    enemy.life = 100;
    enemy.isAlive = true;
    enemy.isExploding = false;
    enemy.deathCount = 0;

    npcs = createInitialNPCs();

    camera.x = 0;
    camera.y = 0;

    pauseScreen.classList.add('hidden');
    pauseButton.textContent = 'Pausar';
    pauseButton.setAttribute('aria-pressed', 'false');

    Object.keys(keys).forEach((k) => {
      keys[k] = false;
    });

    canvas.focus();
    scheduleLoop();
  }

  function startGame() {
    if (!assetsLoaded) return;
    gameStarted = true;
    startScreen.classList.add('hidden');
    pauseButton.disabled = false;
    restartButton.disabled = false;
    resetGame();
  }

  // Controles de teclado com prevenção de scroll nas setas e Espaço
  const preventedKeys = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' ']);

  window.addEventListener('keydown', (e) => {
    if (gameStarted && preventedKeys.has(e.key)) {
      e.preventDefault();
    }

    if (e.key === 'p' || e.key === 'P') {
      if (gameStarted && !isGameOver && !isVictory) {
        setPaused(!isPaused);
      }
      return;
    }

    if ((e.key === 'r' || e.key === 'R') && (isGameOver || isVictory)) {
      resetGame();
      return;
    }

    if (e.key === 'q' || e.key === 'Q') {
      if (!e.repeat) {
        interactWithNPC();
      }
      return;
    }

    keys[e.key] = true;
  });

  window.addEventListener('keyup', (e) => {
    keys[e.key] = false;
  });

  // Auto-pausa quando aba fica oculta ou iframe perde visibilidade via postMessage
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && gameStarted && !isPaused) {
      setPaused(true);
    }
  });

  window.addEventListener('message', (event) => {
    if (!event.data || typeof event.data !== 'object') return;
    if (event.data.type === 'AUTORIA_PAUSE' && gameStarted && !isPaused) {
      setPaused(true);
    }
    if (event.data.type === 'AUTORIA_RESUME' && gameStarted && isPaused) {
      setPaused(false);
    }
  });

  // Botões da interface
  startButton.addEventListener('click', startGame);
  pauseButton.addEventListener('click', () => setPaused(!isPaused));
  resumeButton.addEventListener('click', () => setPaused(false));
  pauseRestartButton.addEventListener('click', resetGame);
  restartButton.addEventListener('click', resetGame);
  soundButton.addEventListener('click', () => chiptune.toggle());
  retryButton.addEventListener('click', loadAssets);

  // Controles móveis / touch
  document.querySelectorAll('.touch-btn').forEach((btn) => {
    const key = btn.getAttribute('data-key');
    if (!key) return;

    const press = (e) => {
      e.preventDefault();
      btn.classList.add('is-pressed');
      if (key === 'q') {
        interactWithNPC();
      } else if (key === 'r') {
        if (isGameOver || isVictory) resetGame();
      } else {
        keys[key] = true;
      }
    };

    const release = (e) => {
      e.preventDefault();
      btn.classList.remove('is-pressed');
      if (key !== 'q' && key !== 'r') {
        keys[key] = false;
      }
    };

    btn.addEventListener('pointerdown', press);
    btn.addEventListener('pointerup', release);
    btn.addEventListener('pointerleave', release);
    btn.addEventListener('pointercancel', release);
  });

  loadAssets();
})();
