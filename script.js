const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

const resourcesBar = document.getElementById('resourcesBar');
const kingdomStats = document.getElementById('kingdomStats');
const handEl = document.getElementById('hand');
const yearLabel = document.getElementById('yearLabel');
const logFeed = document.getElementById('logFeed');
const selectionInfo = document.getElementById('selectionInfo');
const hintBox = document.getElementById('hintBox');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlayTitle');
const overlayText = document.getElementById('overlayText');
const restartBtn = document.getElementById('restartBtn');
const endTurnBtn = document.getElementById('endTurnBtn');

const GRID_W = 8;
const GRID_H = 8;
const TILE_W = 84;
const TILE_H = 42;
const ORIGIN_X = 640;
const ORIGIN_Y = 150;

const BUILDINGS = {
  hamlet: {
    id: 'hamlet', name: 'Hamlet', type: 'Insediamento', cost: 4,
    desc: '+2 Oro, +1 Stabilità. Bonus se vicino ad altri edifici civili.',
    color: '#917052', roof: '#6a2d2d', category: 'civil'
  },
  farm: {
    id: 'farm', name: 'Farm', type: 'Sostentamento', cost: 3,
    desc: '+4 Cibo. Bonus se vicino ad altra Farm o a un Hamlet.',
    color: '#6d8b54', roof: '#886a2b', category: 'food'
  },
  market: {
    id: 'market', name: 'Market', type: 'Economia', cost: 5,
    desc: '+4 Oro. Guadagna ancora di più vicino a civili.',
    color: '#85755c', roof: '#55637f', category: 'economy'
  },
  chapel: {
    id: 'chapel', name: 'Chapel', type: 'Fede', cost: 5,
    desc: '+3 Stabilità. Dissipa parte della corruzione del regno.',
    color: '#8f8a86', roof: '#5b2c39', category: 'faith'
  },
  barracks: {
    id: 'barracks', name: 'Barracks', type: 'Militare', cost: 6,
    desc: '+4 Difesa. Tiene lontane le incursioni.',
    color: '#69717f', roof: '#383d4d', category: 'military'
  },
  sawmill: {
    id: 'sawmill', name: 'Sawmill', type: 'Produzione', cost: 4,
    desc: '+2 Oro. Funziona meglio vicino ai boschi.',
    color: '#6c5742', roof: '#3d2f26', category: 'industry'
  },
  manor: {
    id: 'manor', name: 'Manor', type: 'Nobiltà', cost: 8,
    desc: '+5 Oro, +2 Stabilità. Costoso ma potente.',
    color: '#91887a', roof: '#4d2330', category: 'civil'
  },
  watchtower: {
    id: 'watchtower', name: 'Watchtower', type: 'Difesa', cost: 4,
    desc: '+2 Difesa. Bonus vicino ai bordi del regno.',
    color: '#6d6d72', roof: '#3e3b44', category: 'military'
  }
};

const DECK_ORDER = ['farm', 'hamlet', 'sawmill', 'market', 'chapel', 'barracks', 'watchtower', 'manor'];

let state;
let hoveredTile = null;
let selectedTile = null;
let mouseX = 0;
let mouseY = 0;
let particles = [];

function createInitialGrid() {
  const grid = [];
  for (let y = 0; y < GRID_H; y++) {
    const row = [];
    for (let x = 0; x < GRID_W; x++) {
      const dist = Math.abs(x - 3.5) + Math.abs(y - 3.5);
      let terrain = 'grass';
      if (dist > 5.7 && Math.random() < 0.6) terrain = 'forest';
      if (x === 0 && y > 4) terrain = 'water';
      if ((x === 0 && y === 5) || (x === 1 && y === 6)) terrain = 'water';
      row.push({
        x, y, terrain,
        building: null,
        level: 1,
        glow: Math.random() * Math.PI * 2,
      });
    }
    grid.push(row);
  }

  grid[3][3].terrain = 'plaza';
  grid[3][4].terrain = 'grass';
  grid[4][3].terrain = 'grass';
  grid[4][4].terrain = 'grass';
  grid[3][3].building = { id: 'keep', name: 'Keep', category: 'civil', roof: '#5a2435', color: '#7d756b', permanent: true };
  return grid;
}

function makeState() {
  return {
    year: 1,
    gold: 14,
    food: 12,
    stability: 10,
    defense: 5,
    population: 8,
    score: 0,
    corruption: 0,
    threat: 1,
    grid: createInitialGrid(),
    hand: drawHand(4),
    selectedCardIndex: null,
    logs: [
      'Thornhold sorge nella bruma. Il Keep attende il primo anno di crescita.',
      'Le foreste antiche promettono legname, ma anche ombre.',
    ],
    gameOver: false,
    victory: false,
  };
}

function drawCard() {
  const id = DECK_ORDER[Math.floor(Math.random() * DECK_ORDER.length)];
  return structuredClone(BUILDINGS[id]);
}

function drawHand(amount) {
  return Array.from({ length: amount }, () => drawCard());
}

function addLog(text) {
  state.logs.unshift(text);
  state.logs = state.logs.slice(0, 12);
  renderPanels();
}

function getTile(x, y) {
  return state.grid[y]?.[x] ?? null;
}

function neighbors(x, y) {
  return [
    getTile(x - 1, y), getTile(x + 1, y), getTile(x, y - 1), getTile(x, y + 1),
    getTile(x - 1, y + 1), getTile(x + 1, y - 1),
  ].filter(Boolean);
}

function tileToScreen(x, y) {
  return {
    x: ORIGIN_X + (x - y) * TILE_W / 2,
    y: ORIGIN_Y + (x + y) * TILE_H / 2,
  };
}

function screenToTile(px, py) {
  const dx = px - ORIGIN_X;
  const dy = py - ORIGIN_Y;
  const tx = (dx / (TILE_W / 2) + dy / (TILE_H / 2)) / 2;
  const ty = (dy / (TILE_H / 2) - dx / (TILE_W / 2)) / 2;
  const x = Math.floor(tx + 0.5);
  const y = Math.floor(ty + 0.5);
  if (x >= 0 && x < GRID_W && y >= 0 && y < GRID_H) return { x, y };
  return null;
}

function canBuildOn(tile) {
  if (!tile) return false;
  if (tile.terrain === 'water' || tile.terrain === 'forest') return false;
  if (tile.building) return false;
  return true;
}

function hasAdjacentCivil(tile) {
  return neighbors(tile.x, tile.y).some(n => n.building && ['civil', 'economy', 'faith'].includes(n.building.category));
}

function calculateProduction() {
  let gold = 0, food = 0, stability = 0, defense = 0, population = 0, score = 0;
  let builtCount = 0;

  for (let y = 0; y < GRID_H; y++) {
    for (let x = 0; x < GRID_W; x++) {
      const tile = state.grid[y][x];
      if (!tile.building) continue;
      builtCount++;
      const n = neighbors(x, y);
      const adjacentBuildings = n.filter(t => t.building).length;
      const adjacentForests = n.filter(t => t.terrain === 'forest').length;
      const adjacentCivil = n.filter(t => t.building && ['civil', 'economy', 'faith'].includes(t.building.category)).length;

      switch (tile.building.id) {
        case 'keep':
          gold += 2;
          stability += 2;
          defense += 2;
          population += 2;
          score += 3;
          break;
        case 'hamlet':
          gold += 2 + Math.min(2, adjacentCivil);
          stability += 1;
          population += 2;
          score += 2 + adjacentBuildings;
          break;
        case 'farm':
          food += 4 + (adjacentBuildings > 0 ? 1 : 0) + (n.some(t => t.building?.id === 'hamlet') ? 1 : 0);
          score += 2;
          break;
        case 'market':
          gold += 4 + adjacentCivil;
          score += 3;
          break;
        case 'chapel':
          stability += 3 + Math.floor(adjacentCivil / 2);
          score += 3;
          break;
        case 'barracks':
          defense += 4 + Math.min(2, adjacentBuildings);
          population += 1;
          score += 4;
          break;
        case 'sawmill':
          gold += 2 + adjacentForests * 2;
          score += 2 + adjacentForests;
          break;
        case 'manor':
          gold += 5 + adjacentCivil;
          stability += 2;
          population += 2;
          score += 6;
          break;
        case 'watchtower':
          defense += 2 + ((x === 0 || y === 0 || x === GRID_W - 1 || y === GRID_H - 1) ? 2 : 0);
          score += 2;
          break;
      }
    }
  }

  return { gold, food, stability, defense, population, score, builtCount };
}

function placeBuilding(tile, card) {
  if (!canBuildOn(tile) || state.gold < card.cost) return;
  tile.building = {
    id: card.id,
    name: card.name,
    category: card.category,
    roof: card.roof,
    color: card.color,
    level: 1,
  };
  state.gold -= card.cost;
  state.selectedCardIndex = null;
  state.hand.splice(state.hand.findIndex((_, i) => i === state.selectedCardIndex), 1);
}

function actuallyPlaceBuilding(tileIndex) {
  const card = state.hand[state.selectedCardIndex];
  if (!card) return;
  const tile = getTile(tileIndex.x, tileIndex.y);
  if (!canBuildOn(tile)) {
    hintBox.textContent = 'Quella casella non è valida. Serve terreno libero.';
    return;
  }
  if (state.gold < card.cost) {
    hintBox.textContent = 'Oro insufficiente per questa carta.';
    return;
  }
  tile.building = {
    id: card.id,
    name: card.name,
    category: card.category,
    roof: card.roof,
    color: card.color,
    level: 1,
  };
  state.gold -= card.cost;
  state.hand.splice(state.selectedCardIndex, 1);
  state.selectedCardIndex = null;
  burstParticles(tileIndex.x, tileIndex.y, '#d6b067', 18);
  addLog(`${card.name} eretto a (${tile.x + 1}, ${tile.y + 1}).`);
  hintBox.textContent = 'Edificio posato. Costruisci ancora o chiudi l’anno.';
  renderPanels();
}

function endTurn() {
  if (state.gameOver) return;
  const prod = calculateProduction();
  state.gold += prod.gold;
  state.food += prod.food;
  state.stability += prod.stability;
  state.defense += prod.defense;
  state.population = Math.max(1, state.population + prod.population - 1);
  state.score += prod.score + prod.builtCount;

  const upkeepFood = Math.max(4, Math.ceil(state.population / 2));
  state.food -= upkeepFood;

  const taxPressure = Math.max(0, Math.floor(state.year / 3) - 1);
  state.stability -= taxPressure;

  let raidPower = Math.max(0, Math.floor(state.year * 1.4) + Math.floor(Math.random() * 5) + state.threat);
  if (Math.random() < 0.28 + state.year * 0.015) {
    if (state.defense >= raidPower) {
      state.score += 6;
      addLog(`Incursione respinta. Difesa ${state.defense} contro minaccia ${raidPower}.`);
      burstParticles(6, 2, '#9cc3ff', 22);
    } else {
      const damage = raidPower - state.defense;
      state.gold = Math.max(0, state.gold - damage);
      state.stability -= Math.ceil(damage / 2);
      state.population = Math.max(1, state.population - Math.ceil(damage / 3));
      addLog(`Incursione riuscita. Perduti ${damage} oro e parte della popolazione.`);
      burstParticles(6, 2, '#c95a5a', 28);
    }
  }

  const eventRoll = Math.random();
  if (eventRoll < 0.18) {
    state.food += 4;
    addLog('Raccolto abbondante: +4 Cibo.');
  } else if (eventRoll < 0.31) {
    state.gold += 3;
    addLog('Mercanti notturni: +3 Oro.');
  } else if (eventRoll < 0.42) {
    state.stability += 2;
    addLog('Un sermone unisce il popolo: +2 Stabilità.');
  } else if (eventRoll < 0.51) {
    state.corruption += 2;
    state.stability -= 1;
    addLog('Intrighi di corte: +2 Corruzione, -1 Stabilità.');
  } else if (eventRoll < 0.58) {
    state.food = Math.max(0, state.food - 3);
    addLog('Parassiti nei granai: -3 Cibo.');
  }

  if (state.food < 0) {
    state.stability += state.food;
    state.population = Math.max(1, state.population + state.food);
    state.food = 0;
    addLog('Carestia. La fame ha divorato l’umore e il numero degli abitanti.');
  }

  state.corruption = Math.max(0, state.corruption - Math.floor(prod.stability / 5));
  state.stability -= state.corruption > 5 ? 1 : 0;
  state.threat += 1;
  state.year += 1;
  yearLabel.textContent = state.year;

  while (state.hand.length < 4) state.hand.push(drawCard());

  checkGameState();
  renderPanels();
}

function checkGameState() {
  if (state.stability <= 0 || state.population <= 0) {
    state.gameOver = true;
    overlayTitle.textContent = 'Il regno è crollato';
    overlayText.textContent = `Thornhold non ha resistito fino all'anno ${state.year}. Punteggio finale: ${state.score}.`;
    overlay.classList.remove('hidden');
    return;
  }
  if (state.year >= 15 && state.score >= 160) {
    state.gameOver = true;
    state.victory = true;
    overlayTitle.textContent = 'Thornhold prospera';
    overlayText.textContent = `Hai tenuto in piedi il regno fino all'anno ${state.year} con ${state.score} punti. Questa run ha davvero struttura.`;
    overlay.classList.remove('hidden');
  }
}

function renderPanels() {
  const prod = calculateProduction();
  const resourceCards = [
    ['Oro', state.gold],
    ['Cibo', state.food],
    ['Stabilità', state.stability],
    ['Difesa', state.defense],
    ['Popolo', state.population],
    ['Punti', state.score],
  ];

  resourcesBar.innerHTML = resourceCards.map(([label, value]) => `
    <div class="resource-card"><div class="label">${label}</div><div class="value">${value}</div></div>
  `).join('');

  const kingdomCards = [
    ['Entrate Oro', `+${prod.gold}`],
    ['Raccolto', `+${prod.food}`],
    ['Ordine', `+${prod.stability}`],
    ['Guarnigione', `+${prod.defense}`],
    ['Corruzione', state.corruption],
    ['Minaccia', state.threat],
  ];

  kingdomStats.innerHTML = kingdomCards.map(([label, value]) => `
    <div class="stat-card"><div class="label">${label}</div><div class="value">${value}</div></div>
  `).join('');

  handEl.innerHTML = '';
  state.hand.forEach((card, index) => {
    const div = document.createElement('div');
    const disabled = state.gold < card.cost;
    div.className = `card ${state.selectedCardIndex === index ? 'selected' : ''} ${disabled ? 'disabled' : ''}`;
    div.innerHTML = `
      <div class="card-cost">${card.cost}</div>
      <h3 class="card-title">${card.name}</h3>
      <div class="card-type">${card.type}</div>
      <div class="card-desc">${card.desc}</div>
    `;
    div.addEventListener('click', () => {
      if (disabled || state.gameOver) return;
      state.selectedCardIndex = state.selectedCardIndex === index ? null : index;
      hintBox.textContent = state.selectedCardIndex === null
        ? 'Selezione annullata.'
        : `Carta selezionata: ${card.name}. Ora clicca una casella libera.`;
      renderPanels();
    });
    handEl.appendChild(div);
  });

  logFeed.innerHTML = state.logs.map(entry => `<div class="log-entry">${entry}</div>`).join('');

  if (selectedTile) {
    const tile = getTile(selectedTile.x, selectedTile.y);
    selectionInfo.innerHTML = describeTile(tile);
  } else {
    selectionInfo.textContent = 'Nessuna casella selezionata.';
  }
}

function describeTile(tile) {
  if (!tile) return 'Nessuna casella selezionata.';
  const terrainMap = { grass: 'Terra', forest: 'Bosco', water: 'Acqua', plaza: 'Piazza' };
  let text = `<strong>Casella ${tile.x + 1}, ${tile.y + 1}</strong><br>Terreno: ${terrainMap[tile.terrain] || tile.terrain}`;
  if (tile.building) {
    text += `<br>Edificio: ${tile.building.name || tile.building.id}`;
  } else {
    text += '<br>Vuota.';
  }
  if (tile.terrain === 'forest') text += '<br>Gli alberi occupano la casella, ma favoriscono le segherie vicine.';
  if (tile.terrain === 'water') text += '<br>Acqua profonda. Non edificabile.';
  return text;
}

function burstParticles(tileX, tileY, color, count) {
  const p = tileToScreen(tileX, tileY);
  for (let i = 0; i < count; i++) {
    particles.push({
      x: p.x,
      y: p.y,
      vx: (Math.random() - 0.5) * 2.5,
      vy: -Math.random() * 2.2 - 0.4,
      life: 40 + Math.random() * 20,
      size: 2 + Math.random() * 4,
      color,
    });
  }
}

function updateParticles() {
  particles = particles.filter(p => p.life > 0);
  for (const p of particles) {
    p.x += p.vx;
    p.y += p.vy;
    p.vy += 0.04;
    p.life -= 1;
  }
}

function drawDiamond(x, y, fill, stroke) {
  ctx.beginPath();
  ctx.moveTo(x, y - TILE_H / 2);
  ctx.lineTo(x + TILE_W / 2, y);
  ctx.lineTo(x, y + TILE_H / 2);
  ctx.lineTo(x - TILE_W / 2, y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = stroke;
  ctx.stroke();
}

function drawTerrain(tile, screen, time) {
  let fill = '#3f5648';
  let stroke = 'rgba(255,255,255,0.06)';
  if (tile.terrain === 'forest') fill = '#294739';
  if (tile.terrain === 'water') fill = '#234a58';
  if (tile.terrain === 'plaza') fill = '#596160';

  drawDiamond(screen.x, screen.y, fill, stroke);

  ctx.fillStyle = 'rgba(0,0,0,0.14)';
  ctx.beginPath();
  ctx.moveTo(screen.x, screen.y + TILE_H / 2);
  ctx.lineTo(screen.x + TILE_W / 2, screen.y);
  ctx.lineTo(screen.x + TILE_W / 2, screen.y + 10);
  ctx.lineTo(screen.x, screen.y + TILE_H / 2 + 10);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(screen.x, screen.y + TILE_H / 2);
  ctx.lineTo(screen.x - TILE_W / 2, screen.y);
  ctx.lineTo(screen.x - TILE_W / 2, screen.y + 10);
  ctx.lineTo(screen.x, screen.y + TILE_H / 2 + 10);
  ctx.closePath();
  ctx.fill();

  if (tile.terrain === 'forest') drawForest(screen.x, screen.y - 8, time, tile.glow);
  if (tile.terrain === 'water') drawWater(screen.x, screen.y, time);
}

function drawForest(x, y, time, phase) {
  for (let i = 0; i < 4; i++) {
    const ox = [-18, 0, 16, -4][i];
    const oy = [6, -8, 4, 14][i];
    const sway = Math.sin(time * 0.0018 + phase + i) * 1.4;
    ctx.fillStyle = '#1e2d24';
    ctx.fillRect(x + ox - 2, y + oy + 10, 4, 18);
    ctx.beginPath();
    ctx.moveTo(x + ox, y + oy - 20 + sway);
    ctx.lineTo(x + ox - 15, y + oy + 10);
    ctx.lineTo(x + ox + 15, y + oy + 10);
    ctx.closePath();
    ctx.fillStyle = i % 2 === 0 ? '#284d39' : '#366446';
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x + ox, y + oy - 8 + sway);
    ctx.lineTo(x + ox - 12, y + oy + 16);
    ctx.lineTo(x + ox + 12, y + oy + 16);
    ctx.closePath();
    ctx.fillStyle = i % 2 === 0 ? '#2f5b43' : '#427451';
    ctx.fill();
  }
}

function drawWater(x, y, time) {
  ctx.strokeStyle = 'rgba(157, 219, 255, 0.28)';
  for (let i = 0; i < 3; i++) {
    const w = 10 + i * 8;
    ctx.beginPath();
    ctx.ellipse(x, y + 8 + i * 4, w, 4, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawBuilding(tile, screen, time) {
  if (!tile.building) return;
  const b = tile.building;
  const baseX = screen.x;
  const baseY = screen.y - 6;

  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath();
  ctx.ellipse(baseX + 12, baseY + 26, 24, 10, 0, 0, Math.PI * 2);
  ctx.fill();

  if (b.id === 'keep' || b.id === 'manor') {
    drawCastle(baseX, baseY - 18, b.color, b.roof, b.id === 'keep');
  } else if (b.id === 'farm') {
    drawFarm(baseX, baseY - 6, b.color, b.roof);
  } else if (b.id === 'market') {
    drawMarket(baseX, baseY - 4, b.color, b.roof);
  } else if (b.id === 'chapel') {
    drawChapel(baseX, baseY - 16, b.color, b.roof, time);
  } else if (b.id === 'barracks') {
    drawBarracks(baseX, baseY - 4, b.color, b.roof);
  } else if (b.id === 'sawmill') {
    drawSawmill(baseX, baseY - 5, b.color, b.roof);
  } else if (b.id === 'watchtower') {
    drawWatchtower(baseX, baseY - 18, b.color, b.roof, time);
  } else if (b.id === 'hamlet') {
    drawHamlet(baseX, baseY - 6, b.color, b.roof, time);
  }
}

function drawCastle(x, y, wall, roof, keep) {
  ctx.fillStyle = wall;
  ctx.fillRect(x - 28, y + 12, 56, 34);
  ctx.fillRect(x - 40, y, 18, 46);
  ctx.fillRect(x + 22, y, 18, 46);
  ctx.fillStyle = roof;
  drawRoof(x - 31, y - 10, 22, 18);
  drawRoof(x + 31, y - 10, 22, 18);
  drawRoof(x, y - 4, 42, 22);
  ctx.fillStyle = '#2d2630';
  ctx.fillRect(x - 8, y + 24, 16, 22);
  if (keep) {
    ctx.fillStyle = '#c8a15b';
    ctx.fillRect(x - 1, y - 20, 2, 18);
    ctx.beginPath();
    ctx.moveTo(x + 1, y - 20);
    ctx.lineTo(x + 16, y - 14);
    ctx.lineTo(x + 1, y - 8);
    ctx.closePath();
    ctx.fill();
  }
}

function drawRoof(x, y, w, h) {
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x - w / 2, y + h);
  ctx.lineTo(x + w / 2, y + h);
  ctx.closePath();
  ctx.fill();
}

function drawHamlet(x, y, wall, roof, time) {
  ctx.fillStyle = wall;
  ctx.fillRect(x - 22, y + 14, 24, 18);
  ctx.fillRect(x + 2, y + 8, 20, 24);
  ctx.fillStyle = roof;
  drawRoof(x - 10, y + 2, 30, 16);
  drawRoof(x + 12, y - 6, 24, 16);
  drawTorch(x + 20, y + 18, time);
}

function drawFarm(x, y, wall, roof) {
  ctx.fillStyle = wall;
  ctx.fillRect(x - 20, y + 10, 38, 20);
  ctx.fillStyle = roof;
  drawRoof(x - 1, y - 4, 44, 16);
  ctx.fillStyle = '#8ba25d';
  for (let i = 0; i < 4; i++) ctx.fillRect(x - 34 + i * 8, y + 28 + (i % 2), 6, 10);
}

function drawMarket(x, y, wall, roof) {
  ctx.fillStyle = wall;
  ctx.fillRect(x - 20, y + 12, 40, 16);
  ctx.fillStyle = roof;
  ctx.beginPath();
  ctx.moveTo(x - 24, y + 12);
  ctx.lineTo(x, y - 2);
  ctx.lineTo(x + 24, y + 12);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#cfb36e';
  ctx.fillRect(x - 10, y + 12, 20, 4);
}

function drawChapel(x, y, wall, roof, time) {
  ctx.fillStyle = wall;
  ctx.fillRect(x - 16, y + 8, 32, 34);
  ctx.fillRect(x - 6, y - 8, 12, 18);
  ctx.fillStyle = roof;
  drawRoof(x, y - 16, 20, 16);
  drawRoof(x, y, 38, 18);
  drawTorch(x - 18, y + 24, time);
  drawTorch(x + 18, y + 24, time);
}

function drawBarracks(x, y, wall, roof) {
  ctx.fillStyle = wall;
  ctx.fillRect(x - 24, y + 12, 48, 20);
  ctx.fillStyle = roof;
  drawRoof(x, y - 2, 54, 18);
  ctx.fillStyle = '#7a8794';
  ctx.fillRect(x - 18, y + 18, 6, 12);
  ctx.fillRect(x - 4, y + 18, 6, 12);
  ctx.fillRect(x + 10, y + 18, 6, 12);
}

function drawSawmill(x, y, wall, roof) {
  ctx.fillStyle = wall;
  ctx.fillRect(x - 18, y + 14, 36, 16);
  ctx.fillStyle = roof;
  drawRoof(x, y + 2, 40, 16);
  ctx.fillStyle = '#7a5336';
  ctx.fillRect(x + 18, y + 4, 5, 26);
  ctx.fillStyle = '#b28b5f';
  ctx.fillRect(x - 30, y + 26, 14, 4);
  ctx.fillRect(x - 22, y + 30, 16, 4);
}

function drawWatchtower(x, y, wall, roof, time) {
  ctx.fillStyle = wall;
  ctx.fillRect(x - 8, y, 16, 42);
  ctx.fillStyle = roof;
  drawRoof(x, y - 16, 24, 18);
  drawTorch(x, y - 4, time);
}

function drawTorch(x, y, time) {
  ctx.fillStyle = '#4a2e1d';
  ctx.fillRect(x - 1, y, 2, 10);
  const flicker = 4 + Math.sin(time * 0.016 + x) * 1.2 + Math.random() * 0.4;
  const g = ctx.createRadialGradient(x, y, 0, x, y, 18);
  g.addColorStop(0, 'rgba(255,214,115,0.9)');
  g.addColorStop(0.4, 'rgba(255,151,61,0.35)');
  g.addColorStop(1, 'rgba(255,151,61,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, 18, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffce69';
  ctx.beginPath();
  ctx.moveTo(x, y - flicker);
  ctx.lineTo(x - 4, y + 2);
  ctx.lineTo(x + 4, y + 2);
  ctx.closePath();
  ctx.fill();
}

function drawCursor() {
  if (!hoveredTile) return;
  const tile = getTile(hoveredTile.x, hoveredTile.y);
  const s = tileToScreen(hoveredTile.x, hoveredTile.y);
  const valid = state.selectedCardIndex !== null && canBuildOn(tile) && state.gold >= state.hand[state.selectedCardIndex].cost;
  ctx.lineWidth = 2;
  drawDiamond(s.x, s.y, valid ? 'rgba(195, 225, 157, 0.12)' : 'rgba(188, 90, 90, 0.12)', valid ? 'rgba(208, 240, 161, 0.8)' : 'rgba(230, 95, 95, 0.8)');
  ctx.lineWidth = 1;
}

function drawSelectedTile() {
  if (!selectedTile) return;
  const s = tileToScreen(selectedTile.x, selectedTile.y);
  drawDiamond(s.x, s.y, 'rgba(235, 203, 135, 0.08)', 'rgba(235, 203, 135, 0.8)');
}

function drawParticles() {
  for (const p of particles) {
    ctx.fillStyle = p.color.replace(')', `, ${Math.max(0, p.life / 60)})`).replace('rgb', 'rgba');
    ctx.globalAlpha = Math.max(0, p.life / 60);
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
}

function drawBackground(time) {
  const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
  grad.addColorStop(0, '#101821');
  grad.addColorStop(0.45, '#101716');
  grad.addColorStop(1, '#0a0c10');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const moonX = 1010;
  const moonY = 90;
  const moonGlow = ctx.createRadialGradient(moonX, moonY, 0, moonX, moonY, 120);
  moonGlow.addColorStop(0, 'rgba(190,220,255,0.18)');
  moonGlow.addColorStop(1, 'rgba(190,220,255,0)');
  ctx.fillStyle = moonGlow;
  ctx.beginPath();
  ctx.arc(moonX, moonY, 120, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#d8e3ef';
  ctx.beginPath();
  ctx.arc(moonX, moonY, 36, 0, Math.PI * 2);
  ctx.fill();

  for (let i = 0; i < 60; i++) {
    const x = (i * 197) % canvas.width;
    const y = (i * 137) % 220;
    const a = 0.15 + (Math.sin(time * 0.001 + i) + 1) * 0.08;
    ctx.fillStyle = `rgba(255,255,255,${a})`;
    ctx.fillRect(x, y, 2, 2);
  }

  ctx.fillStyle = 'rgba(12,16,18,0.66)';
  for (let i = 0; i < 4; i++) {
    const yy = 430 + i * 40;
    ctx.beginPath();
    ctx.moveTo(0, yy + Math.sin(time * 0.001 + i) * 8);
    for (let x = 0; x <= canvas.width; x += 40) {
      ctx.lineTo(x, yy + Math.sin(x * 0.01 + i * 1.7) * 14);
    }
    ctx.lineTo(canvas.width, canvas.height);
    ctx.lineTo(0, canvas.height);
    ctx.closePath();
    ctx.fill();
  }
}

function render(time = 0) {
  drawBackground(time);

  const tiles = [];
  for (let y = 0; y < GRID_H; y++) {
    for (let x = 0; x < GRID_W; x++) {
      tiles.push({ tile: state.grid[y][x], screen: tileToScreen(x, y) });
    }
  }

  tiles.sort((a, b) => (a.tile.x + a.tile.y) - (b.tile.x + b.tile.y));

  for (const item of tiles) drawTerrain(item.tile, item.screen, time);
  drawSelectedTile();
  drawCursor();
  for (const item of tiles) drawBuilding(item.tile, item.screen, time);

  updateParticles();
  drawParticles();

  requestAnimationFrame(render);
}

canvas.addEventListener('mousemove', (e) => {
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;
  mouseX = (e.clientX - rect.left) * scaleX;
  mouseY = (e.clientY - rect.top) * scaleY;
  hoveredTile = screenToTile(mouseX, mouseY);
});

canvas.addEventListener('mouseleave', () => {
  hoveredTile = null;
});

canvas.addEventListener('click', () => {
  if (state.gameOver) return;
  const tileIndex = screenToTile(mouseX, mouseY);
  if (!tileIndex) return;
  selectedTile = tileIndex;
  const tile = getTile(tileIndex.x, tileIndex.y);
  selectionInfo.innerHTML = describeTile(tile);

  if (state.selectedCardIndex !== null) {
    actuallyPlaceBuilding(tileIndex);
  } else if (tile.building) {
    hintBox.textContent = `${tile.building.name || tile.building.id}: valuta i suoi vicini per massimizzare i bonus.`;
  } else {
    hintBox.textContent = canBuildOn(tile)
      ? 'Casella libera. Seleziona una carta per costruire qui.'
      : 'Casella non edificabile.';
  }
  renderPanels();
});

endTurnBtn.addEventListener('click', endTurn);
restartBtn.addEventListener('click', () => {
  overlay.classList.add('hidden');
  state = makeState();
  selectedTile = null;
  hoveredTile = null;
  particles = [];
  yearLabel.textContent = state.year;
  hintBox.textContent = 'Piazza una carta sulla griglia per far crescere Thornhold.';
  renderPanels();
});

state = makeState();
renderPanels();
requestAnimationFrame(render);
