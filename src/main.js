import './style.css';

const state = {
  port: null, reader: null, writer: null, connected: false, reading: false,
  buffer: '', polling: null, printing: false, paused: false, cancelPrint: false,
  sentLines: 0, totalLines: 0, awaitingOk: null, records: [], fileInfo: null,
  printStartedAt: 0, elapsedBeforeStart: 0, progressTimer: null,
  motion: { x: 0, y: 0, z: 0, e: 0, xyzRelative: false, eRelative: false, feed: 0 },
  checkpoint: null, lastLayer: null, lastConfirmedIndex: 0, interrupted: false,
  limits: JSON.parse(localStorage.getItem('anet-limits') || '{"x":200,"y":200,"z":250}'),
  temps: { hotend: null, hotendTarget: 0, bed: null, bedTarget: 0 }
};

const $ = (s) => document.querySelector(s);
const clamp = (n, min, max) => Math.min(max, Math.max(min, Number(n) || 0));
const connectedOnly = () => {
  if (!state.connected) { toast('Conecte a impressora primeiro.', 'warn'); return false; }
  return true;
};

document.querySelector('#app').innerHTML = `
  <header class="topbar">
    <a class="brand" href="#"><span class="brand-mark">A8</span><span>Anet Lab<small>USB CONTROL</small></span></a>
    <div class="connection">
      <span id="statusDot" class="status-dot"></span>
      <span><b id="statusText">Desconectada</b><small id="portText">Nenhuma porta</small></span>
      <button id="connectBtn" class="btn primary">Conectar USB</button>
    </div>
  </header>

  <main>
    <section class="hero">
      <div><span class="eyebrow">PAINEL LOCAL · RE­PETIER · 115200 BAUD</span>
        <h1>Controle preciso.<br><em>Sem adivinhação.</em></h1>
        <p>Calibre, aqueça e mova sua Anet A8 diretamente pelo USB. Os comandos saem deste navegador para a impressora.</p>
      </div>
      <div class="safety"><span>●</span><div><b>Modo seguro ativo</b><small>Limites de temperatura e deslocamento aplicados</small></div></div>
    </section>

    <section class="metrics">
      <article class="metric hotend">
        <div class="metric-head"><span class="icon">♨</span><span>EXTRUSOR</span><i id="hotendState">INATIVO</i></div>
        <div class="temp"><strong id="hotendTemp">--</strong><span>°C</span><small>/ <b id="hotendTarget">0</b>°</small></div>
        <div class="track"><span id="hotendBar"></span></div>
        <div class="set-row"><input id="hotendInput" type="number" min="0" max="260" value="200"><button data-heat="hotend" class="btn">Ajustar</button><button data-off="hotend" class="btn ghost">Desligar</button></div>
      </article>
      <article class="metric bed">
        <div class="metric-head"><span class="icon">▦</span><span>MESA AQUECIDA</span><i id="bedState">INATIVA</i></div>
        <div class="temp"><strong id="bedTemp">--</strong><span>°C</span><small>/ <b id="bedTarget">0</b>°</small></div>
        <div class="track"><span id="bedBar"></span></div>
        <div class="set-row"><input id="bedInput" type="number" min="0" max="110" value="60"><button data-heat="bed" class="btn">Ajustar</button><button data-off="bed" class="btn ghost">Desligar</button></div>
      </article>
      <article class="metric profile">
        <div class="metric-head"><span class="icon">⌁</span><span>PERFIL DA MÁQUINA</span><i>SALVO LOCALMENTE</i></div>
        <div class="dimensions">
          <label>X <input id="limitX" type="number" min="1" max="500"></label><span>×</span>
          <label>Y <input id="limitY" type="number" min="1" max="500"></label><span>×</span>
          <label>Z <input id="limitZ" type="number" min="1" max="500"></label><small>mm</small>
        </div>
        <p>Bico 0,4 mm · Filamento 1,75 mm · Origem frontal esquerda</p>
        <button id="saveProfile" class="btn full">Salvar dimensões</button>
      </article>
    </section>

    <section class="workspace">
      <article class="panel jog-panel">
        <div class="panel-title"><div><span class="eyebrow">CALIBRAÇÃO</span><h2>Movimento manual</h2></div><button id="homeAll" class="btn warning">⌂ Home XYZ</button></div>
        <div class="jog-body">
          <div class="xy-pad">
            <button data-move="Y+" aria-label="Mover Y positivo">↑<small>Y+</small></button>
            <button data-move="X-" aria-label="Mover X negativo">←<small>X−</small></button>
            <div class="home-dot">XY</div>
            <button data-move="X+" aria-label="Mover X positivo">→<small>X+</small></button>
            <button data-move="Y-" aria-label="Mover Y negativo">↓<small>Y−</small></button>
          </div>
          <div class="z-jog"><button data-move="Z+">＋ <small>Z subir</small></button><div>Z</div><button data-move="Z-">− <small>Z descer</small></button></div>
          <div class="steps"><span>DISTÂNCIA POR CLIQUE</span>
            <div class="step-presets">
              <button data-step="0.1">0,1</button><button data-step="1" class="active">1</button>
              <button data-step="5">5</button><button data-step="10">10</button>
              <button data-step="25">25</button><button data-step="50">50</button><small>mm</small>
            </div>
            <label class="custom-step"><span>Personalizada</span><div><input id="customStep" type="number" min="0.01" max="100" step="0.01" placeholder="Ex.: 12,5"><small>mm</small><button id="applyCustomStep" class="btn">Usar</button></div></label>
            <p class="selected-step">Selecionada: <b id="selectedStepValue">1 mm</b></p>
            <button id="motorsOff" class="btn ghost full">Desativar motores</button>
          </div>
        </div>
        <div class="level-guide"><b>Nivelamento manual</b><span>1. Home XYZ</span><span>2. Desative motores</span><span>3. Ajuste os 4 cantos com papel (≈0,1 mm)</span></div>
      </article>

      <article class="panel controls">
        <div class="panel-title"><div><span class="eyebrow">CONTROLES</span><h2>Ventilação e material</h2></div></div>
        <label class="range-label"><span>Ventoinha da peça <b id="fanValue">0%</b></span><input id="fanRange" type="range" min="0" max="100" value="0"></label>
        <div class="extrude">
          <label>Distância <div><input id="extrudeLength" type="number" min="1" max="100" value="10"><span>mm</span></div></label>
          <label>Velocidade <div><input id="extrudeSpeed" type="number" min="1" max="10" value="3"><span>mm/s</span></div></label>
        </div>
        <div class="button-grid"><button id="retractBtn" class="btn ghost">← Retrair</button><button id="extrudeBtn" class="btn">Extrusar →</button></div>
        <small class="note">Extrusão bloqueada abaixo de 170 °C para proteger o conjunto.</small>
      </article>
    </section>

    <section class="workspace lower">
      <article class="panel print-panel">
        <div class="panel-title"><div><span class="eyebrow">IMPRESSÃO USB</span><h2>Arquivo G-code</h2></div></div>
        <label class="dropzone" id="dropzone"><input id="gcodeFile" type="file" accept=".gcode,.gco,.gc"><span>＋</span><b>Escolher arquivo G-code</b><small>O arquivo será transmitido linha a linha pela COM13</small></label>
        <div id="fileInfo" class="file-info hidden"><span><b id="fileName"></b><small id="fileMeta"></small><small id="printStatus">Pronto para transmitir</small></span><button id="startPrint" class="btn primary">Iniciar</button><button id="pausePrint" class="btn ghost" disabled>Pausar</button><button id="cancelPrint" class="btn danger" disabled>Cancelar</button></div>
        <div class="print-progress"><span id="printBar"></span></div>
        <div id="printDashboard" class="print-dashboard hidden">
          <div><span>PROGRESSO</span><b id="progressValue">0%</b></div>
          <div><span>CAMADA</span><b id="layerValue">—</b></div>
          <div><span>DECORRIDO</span><b id="elapsedValue">00:00</b></div>
          <div><span>RESTANTE</span><b id="remainingValue">—</b></div>
          <div><span>PREVISÃO CURA</span><b id="estimateValue">—</b></div>
          <div><span>ALTURA Z</span><b id="zValue">0,00 mm</b></div>
        </div>
        <div id="recoveryCard" class="recovery-card hidden">
          <div><span class="recovery-icon">!</span><span><b>Impressão interrompida detectada</b><small id="recoverySummary">Checkpoint disponível</small></span></div>
          <p>A retomada exige inspeção da peça e confirmação de que o eixo Z não foi deslocado.</p>
          <div><button id="prepareRecovery" class="btn warning">Preparar retomada</button><button id="discardRecovery" class="btn ghost">Descartar checkpoint</button></div>
        </div>
      </article>
      <article class="panel console-panel">
        <div class="panel-title"><div><span class="eyebrow">DIAGNÓSTICO</span><h2>Terminal G-code</h2></div><button id="clearLog" class="link">Limpar</button></div>
        <pre id="console"><span class="muted">Aguardando conexão USB…</span></pre>
        <form id="commandForm"><span>›</span><input id="commandInput" autocomplete="off" placeholder="Ex.: M115, M105, M114"><button class="btn">Enviar</button></form>
      </article>
    </section>
  </main>

  <footer><span>Anet Lab v1.0 · comunicação local Web Serial</span><button id="emergency" class="emergency">■ PARADA DE EMERGÊNCIA</button></footer>
  <div id="toast" role="status"></div>
`;

let selectedStep = 1;
let selectedFileLines = [];

const RECOVERY_KEY = 'anet-print-checkpoint-v1';
const CURSOR_KEY = 'anet-print-last-confirmed-v1';
const DB_NAME = 'anet-lab-print-storage';
let lastCursorWriteAt = 0;

function openPrintDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore('files');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function storeActiveFile(fileData) {
  const db = await openPrintDb();
  await new Promise((resolve, reject) => {
    const tx = db.transaction('files', 'readwrite');
    tx.objectStore('files').put(fileData, 'active');
    tx.oncomplete = resolve; tx.onerror = () => reject(tx.error);
  });
  db.close();
}

async function readActiveFile() {
  const db = await openPrintDb();
  const value = await new Promise((resolve, reject) => {
    const request = db.transaction('files').objectStore('files').get('active');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  db.close();
  return value;
}

async function clearActiveFile() {
  const db = await openPrintDb();
  await new Promise((resolve, reject) => {
    const tx = db.transaction('files', 'readwrite');
    tx.objectStore('files').delete('active');
    tx.oncomplete = resolve; tx.onerror = () => reject(tx.error);
  });
  db.close();
}

function parseGcode(raw, name = 'arquivo.gcode', size = raw.length) {
  const records = [];
  let layer = -1, layerCount = null, estimatedTime = null, lastCuraElapsed = null;
  for (const rawLine of raw.split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    let match;
    if ((match = trimmed.match(/^;TIME:(\d+(?:\.\d+)?)/i))) estimatedTime = +match[1];
    if ((match = trimmed.match(/^;LAYER_COUNT:(\d+)/i))) layerCount = +match[1];
    if ((match = trimmed.match(/^;LAYER:(-?\d+)/i))) layer = +match[1];
    if ((match = trimmed.match(/^;TIME_ELAPSED:(\d+(?:\.\d+)?)/i))) lastCuraElapsed = +match[1];
    const command = rawLine.replace(/;.*$/, '').trim();
    if (command) records.push({ command, layer, curaElapsed: lastCuraElapsed });
  }
  if (!layerCount) {
    const maxLayer = records.reduce((max, record) => Math.max(max, record.layer), -1);
    if (maxLayer >= 0) layerCount = maxLayer + 1;
  }
  return { name, size, raw, records, layerCount, estimatedTime };
}

function formatDuration(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '—';
  const total = Math.round(seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  return hours ? `${hours}h ${String(minutes).padStart(2, '0')}min` : `${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function currentElapsedSeconds() {
  return state.elapsedBeforeStart + (state.printing && state.printStartedAt ? (Date.now() - state.printStartedAt) / 1000 : 0);
}

function progressForRecord(index = state.sentLines) {
  const record = state.records[Math.max(0, Math.min(index, state.records.length - 1))];
  if (state.fileInfo?.estimatedTime && record?.curaElapsed != null) {
    return clamp(record.curaElapsed / state.fileInfo.estimatedTime, 0, 1);
  }
  return state.totalLines ? clamp(index / state.totalLines, 0, 1) : 0;
}

function renderPrintProgress() {
  const progress = progressForRecord();
  const elapsed = currentElapsedSeconds();
  const record = state.records[Math.max(0, state.sentLines - 1)];
  let remaining = state.fileInfo?.estimatedTime != null ? Math.max(0, state.fileInfo.estimatedTime - (record?.curaElapsed || 0)) : null;
  if (progress > 0.02 && elapsed > 5) remaining = elapsed * (1 - progress) / progress;
  $('#printBar').style.width = `${progress * 100}%`;
  $('#progressValue').textContent = `${Math.round(progress * 100)}%`;
  $('#layerValue').textContent = record?.layer >= 0
    ? `${record.layer + 1}${state.fileInfo?.layerCount ? ` / ${state.fileInfo.layerCount}` : ''}` : 'Preparação';
  $('#elapsedValue').textContent = formatDuration(elapsed);
  $('#remainingValue').textContent = formatDuration(remaining);
  $('#estimateValue').textContent = formatDuration(state.fileInfo?.estimatedTime);
  $('#zValue').textContent = `${state.motion.z.toFixed(2).replace('.', ',')} mm`;
}

function trackMachineState(command) {
  const code = command.toUpperCase();
  if (/^G90\b/.test(code)) state.motion.xyzRelative = false;
  else if (/^G91\b/.test(code)) state.motion.xyzRelative = true;
  else if (/^M82\b/.test(code)) state.motion.eRelative = false;
  else if (/^M83\b/.test(code)) state.motion.eRelative = true;
  else if (/^G92\b/.test(code)) {
    for (const axis of ['X', 'Y', 'Z', 'E']) {
      const match = code.match(new RegExp(`${axis}(-?\\d+(?:\\.\\d+)?)`));
      if (match) state.motion[axis.toLowerCase()] = +match[1];
    }
  } else if (/^G[01]\b/.test(code)) {
    for (const axis of ['X', 'Y', 'Z']) {
      const match = code.match(new RegExp(`${axis}(-?\\d+(?:\\.\\d+)?)`));
      if (match) state.motion[axis.toLowerCase()] = state.motion.xyzRelative
        ? state.motion[axis.toLowerCase()] + +match[1] : +match[1];
    }
    const extrusion = code.match(/E(-?\d+(?:\.\d+)?)/);
    if (extrusion) state.motion.e = state.motion.eRelative ? state.motion.e + +extrusion[1] : +extrusion[1];
    const feed = code.match(/F(\d+(?:\.\d+)?)/);
    if (feed) state.motion.feed = +feed[1];
  }
  for (const [key, commandCode] of [['hotendTarget', /^(?:M104|M109)\b.*?S(-?\d+(?:\.\d+)?)/], ['bedTarget', /^(?:M140|M190)\b.*?S(-?\d+(?:\.\d+)?)/]]) {
    const match = code.match(commandCode);
    if (match) state.temps[key] = +match[1];
  }
}

function persistCheckpoint(status, nextIndex = state.sentLines) {
  const record = state.records[Math.max(0, nextIndex - 1)];
  const checkpoint = {
    version: 1, status, fileName: state.fileInfo?.name, nextIndex,
    totalLines: state.totalLines, layer: record?.layer ?? -1, lastConfirmedIndex: state.lastConfirmedIndex,
    layerCount: state.fileInfo?.layerCount, estimatedTime: state.fileInfo?.estimatedTime,
    elapsedSec: currentElapsedSeconds(), motion: { ...state.motion },
    temps: { ...state.temps }, savedAt: Date.now()
  };
  state.checkpoint = checkpoint;
  localStorage.setItem(RECOVERY_KEY, JSON.stringify(checkpoint));
  return checkpoint;
}

function persistLastConfirmed(command) {
  const now = Date.now();
  if (now - lastCursorWriteAt < 500 && state.sentLines < state.totalLines) return;
  lastCursorWriteAt = now;
  localStorage.setItem(CURSOR_KEY, JSON.stringify({
    fileName: state.fileInfo?.name, index: state.sentLines, command,
    layer: state.records[Math.max(0, state.sentLines - 1)]?.layer ?? -1,
    savedAt: now
  }));
}

function markInterrupted() {
  const base = state.checkpoint || persistCheckpoint('printing', 0);
  const checkpoint = {
    ...base, status: 'interrupted', lastConfirmedIndex: state.lastConfirmedIndex,
    elapsedSec: currentElapsedSeconds(), savedAt: Date.now()
  };
  state.checkpoint = checkpoint;
  state.interrupted = true;
  localStorage.setItem(RECOVERY_KEY, JSON.stringify(checkpoint));
  return checkpoint;
}

function showRecovery(checkpoint) {
  if (!checkpoint || !['interrupted', 'printing'].includes(checkpoint.status) || checkpoint.nextIndex <= 0) return;
  state.checkpoint = checkpoint;
  $('#recoverySummary').textContent = `Camada ${checkpoint.layer >= 0 ? checkpoint.layer + 1 : '—'} de ${checkpoint.layerCount || '—'} · Z ${Number(checkpoint.motion?.z || 0).toFixed(2)} mm · ${Math.round(checkpoint.nextIndex / checkpoint.totalLines * 100)}% dos comandos`;
  $('#recoveryCard').classList.remove('hidden');
}

async function restoreRecoveryState() {
  let checkpoint;
  try { checkpoint = JSON.parse(localStorage.getItem(RECOVERY_KEY) || 'null'); } catch { return; }
  if (!checkpoint || !['interrupted', 'printing'].includes(checkpoint.status)) return;
  try {
    const cursor = JSON.parse(localStorage.getItem(CURSOR_KEY) || 'null');
    if (cursor?.fileName === checkpoint.fileName) checkpoint.lastConfirmedIndex = cursor.index;
  } catch {}
  try {
    const stored = await readActiveFile();
    if (!stored?.raw || stored.name !== checkpoint.fileName) return;
    const parsed = parseGcode(stored.raw, stored.name, stored.size);
    state.fileInfo = parsed; state.records = parsed.records;
    state.totalLines = parsed.records.length; state.sentLines = checkpoint.nextIndex;
    state.lastConfirmedIndex = checkpoint.lastConfirmedIndex || checkpoint.nextIndex;
    state.motion = { ...state.motion, ...(checkpoint.motion || {}) };
    state.temps = { ...state.temps, ...(checkpoint.temps || {}) };
    state.elapsedBeforeStart = checkpoint.elapsedSec || 0;
    state.checkpoint = checkpoint;
    $('#fileName').textContent = stored.name;
    $('#fileMeta').textContent = `${parsed.records.length.toLocaleString('pt-BR')} comandos · recuperação armazenada`;
    $('#printStatus').textContent = 'Interrompida — recuperação disponível';
    $('#fileInfo').classList.remove('hidden');
    $('#startPrint').disabled = true;
    $('#printDashboard').classList.remove('hidden');
    renderPrintProgress(); showRecovery(checkpoint);
  } catch (error) {
    log(`Falha ao restaurar checkpoint: ${error.message}`, 'error');
  }
}

async function generateRecoveryGcode() {
  const checkpoint = state.checkpoint;
  if (!checkpoint || checkpoint.nextIndex <= 0) {
    toast('Ainda não existe uma camada concluída com checkpoint seguro.', 'warn'); return;
  }
  const stored = await readActiveFile();
  if (!stored?.raw) { toast('O arquivo original não está mais armazenado neste navegador.', 'warn'); return; }
  const parsed = parseGcode(stored.raw, stored.name, stored.size);
  const cp = checkpoint.motion || {};
  const hotend = clamp(checkpoint.temps?.hotendTarget || 0, 0, 260);
  const bed = clamp(checkpoint.temps?.bedTarget || 0, 0, 110);
  const safeLift = 5;
  const remaining = parsed.records.slice(checkpoint.nextIndex).map(record => record.command);
  const header = [
    '; GERADO PELO ANET LAB — RECUPERACAO ASSISTIDA',
    `; Arquivo original: ${stored.name}`,
    `; Checkpoint: camada ${checkpoint.layer + 1}, Z ${Number(cp.z || 0).toFixed(3)}`,
    '; ATENCAO: confirme que o Z nao se moveu desde a queda de energia.',
    'M107',
    `M140 S${bed}`,
    `M104 S${hotend}`,
    ...(bed > 0 ? [`M190 S${bed}`] : []),
    ...(hotend > 0 ? [`M109 S${hotend}`] : []),
    'G91',
    `G1 Z${safeLift} F120`,
    'G90',
    'G28 X Y',
    `G92 Z${(Number(cp.z || 0) + safeLift).toFixed(3)}`,
    `G1 X${Number(cp.x || 0).toFixed(3)} Y${Number(cp.y || 0).toFixed(3)} F1800`,
    `G1 Z${Number(cp.z || 0).toFixed(3)} F120`,
    cp.eRelative ? 'M83' : 'M82',
    `G92 E${Number(cp.e || 0).toFixed(5)}`,
    '; CONTINUACAO DO ARQUIVO ORIGINAL'
  ];
  const blob = new Blob([[...header, ...remaining].join('\n') + '\n'], { type: 'text/x-gcode' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  const baseName = stored.name.replace(/\.(gcode|gco|gc)$/i, '');
  anchor.href = url; anchor.download = `${baseName}_RECUPERACAO_CAMADA_${checkpoint.layer + 1}.gcode`;
  anchor.click(); URL.revokeObjectURL(url);
  toast('G-code de recuperação gerado. Inspecione a máquina antes de utilizá-lo.');
}

function log(text, type = 'rx') {
  const c = $('#console');
  if (c.querySelector('.muted')) c.innerHTML = '';
  const line = document.createElement('div');
  line.className = type;
  line.textContent = `${type === 'tx' ? '→' : '←'} ${text}`;
  c.append(line);
  while (c.children.length > 250) c.firstChild.remove();
  c.scrollTop = c.scrollHeight;
}

function toast(message, type = 'ok') {
  const t = $('#toast'); t.textContent = message; t.className = `show ${type}`;
  clearTimeout(t._timer); t._timer = setTimeout(() => t.className = '', 3200);
}

function renderConnection() {
  $('#statusDot').classList.toggle('online', state.connected);
  $('#statusText').textContent = state.connected ? 'Conectada' : 'Desconectada';
  $('#portText').textContent = state.connected ? 'USB serial · 115200' : 'Nenhuma porta';
  $('#connectBtn').textContent = state.connected ? 'Desconectar' : 'Conectar USB';
}

function renderTemps() {
  const { hotend, hotendTarget, bed, bedTarget } = state.temps;
  $('#hotendTemp').textContent = hotend == null ? '--' : hotend.toFixed(1);
  $('#bedTemp').textContent = bed == null ? '--' : bed.toFixed(1);
  $('#hotendTarget').textContent = Math.round(hotendTarget);
  $('#bedTarget').textContent = Math.round(bedTarget);
  $('#hotendBar').style.width = `${clamp((hotend || 0) / 260 * 100, 0, 100)}%`;
  $('#bedBar').style.width = `${clamp((bed || 0) / 110 * 100, 0, 100)}%`;
  $('#hotendState').textContent = hotendTarget > 0 ? 'AQUECENDO' : 'INATIVO';
  $('#bedState').textContent = bedTarget > 0 ? 'AQUECENDO' : 'INATIVA';
}

function parseLine(line) {
  const temp = line.match(/T:([-\d.]+)\s*\/\s*([-\d.]+).*?B:([-\d.]+)\s*\/\s*([-\d.]+)/i);
  if (temp) {
    state.temps = { hotend: +temp[1], hotendTarget: +temp[2], bed: +temp[3], bedTarget: +temp[4] };
    renderTemps();
  }
  if (/^ok\b/i.test(line) && state.awaitingOk) {
    const pending = state.awaitingOk; state.awaitingOk = null;
    clearTimeout(pending.timer); pending.resolve(line);
  } else if (/^(error|resend)/i.test(line) && state.awaitingOk) {
    const pending = state.awaitingOk; state.awaitingOk = null;
    clearTimeout(pending.timer); pending.reject(new Error(line));
  }
  if (line.trim()) log(line);
}

async function readLoop() {
  const decoder = new TextDecoder();
  state.reading = true;
  try {
    while (state.port?.readable && state.reading) {
      state.reader = state.port.readable.getReader();
      try {
        while (true) {
          const { value, done } = await state.reader.read();
          if (done) break;
          state.buffer += decoder.decode(value, { stream: true });
          const lines = state.buffer.split(/\r?\n/);
          state.buffer = lines.pop();
          lines.forEach(parseLine);
        }
      } finally { state.reader.releaseLock(); state.reader = null; }
    }
  } catch (error) {
    if (state.connected) { log(`Leitura interrompida: ${error.message}`, 'error'); await disconnect(true); }
  }
}

async function connect() {
  if (!('serial' in navigator)) {
    toast('Use Chrome ou Edge no computador; este navegador não oferece Web Serial.', 'warn'); return;
  }
  try {
    state.port = await navigator.serial.requestPort({ filters: [{ usbVendorId: 0x1A86, usbProductId: 0x7523 }] });
    await state.port.open({ baudRate: 115200, dataBits: 8, stopBits: 1, parity: 'none', flowControl: 'none', bufferSize: 8192 });
    state.writer = state.port.writable.getWriter();
    state.connected = true; renderConnection(); readLoop();
    toast('Impressora conectada.');
    setTimeout(() => send('M115'), 2600);
    state.polling = setInterval(() => { if (!state.printing) send('M105', false); }, 2500);
  } catch (error) { toast(error.name === 'NotFoundError' ? 'Nenhuma porta foi escolhida.' : error.message, 'warn'); }
}

async function disconnect(unexpected = false) {
  if (state.printing) {
    state.cancelPrint = true;
    const checkpoint = markInterrupted();
    showRecovery(checkpoint);
    $('#printStatus').textContent = unexpected ? 'Interrompida: conexão USB perdida' : 'Interrompida: USB desconectado';
  }
  if (state.awaitingOk) {
    const pending = state.awaitingOk; state.awaitingOk = null;
    clearTimeout(pending.timer); pending.reject(new Error('Conexão USB perdida'));
  }
  clearInterval(state.polling); state.polling = null; state.reading = false;
  try { if (state.reader) await state.reader.cancel(); } catch {}
  try { if (state.writer) { state.writer.releaseLock(); state.writer = null; } } catch {}
  try { if (state.port) await state.port.close(); } catch {}
  state.port = null; state.connected = false; renderConnection(); toast('USB desconectado.', 'warn');
}

async function send(command, show = true) {
  if (!state.writer || !state.connected) return;
  if (show) log(command, 'tx');
  await state.writer.write(new TextEncoder().encode(`${command.trim()}\n`));
}

function waitForOk(timeout = 30000, command = '') {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      state.awaitingOk = null;
      reject(new Error(`Sem confirmação para: ${command} (${Math.round(timeout / 1000)} s)`));
    }, timeout);
    state.awaitingOk = { resolve, reject, timer, command };
  });
}

async function sendAndWait(command) {
  // Aquecimento com espera e homing levam muito mais que um comando comum.
  const timeout = /^(M109|M190)\b/i.test(command) ? 15 * 60 * 1000
    : /^(G28|G29|G30)\b/i.test(command) ? 3 * 60 * 1000
    : 30 * 1000;
  const pending = waitForOk(timeout, command);
  await send(command, true);
  return pending;
}

$('#connectBtn').onclick = () => state.connected ? disconnect() : connect();

document.querySelectorAll('[data-heat]').forEach(btn => btn.onclick = async () => {
  if (!connectedOnly()) return;
  const isHotend = btn.dataset.heat === 'hotend';
  const value = clamp($(isHotend ? '#hotendInput' : '#bedInput').value, 0, isHotend ? 260 : 110);
  if (value > (isHotend ? 240 : 90) && !confirm(`Temperatura alta: ${value} °C. Confirma?`)) return;
  await send(`${isHotend ? 'M104' : 'M140'} S${value}`);
  state.temps[isHotend ? 'hotendTarget' : 'bedTarget'] = value; renderTemps();
});

document.querySelectorAll('[data-off]').forEach(btn => btn.onclick = async () => {
  if (!connectedOnly()) return;
  const isHotend = btn.dataset.off === 'hotend';
  await send(`${isHotend ? 'M104' : 'M140'} S0`);
  state.temps[isHotend ? 'hotendTarget' : 'bedTarget'] = 0; renderTemps();
});

for (const axis of ['X','Y','Z']) $(`#limit${axis}`).value = state.limits[axis.toLowerCase()];
$('#saveProfile').onclick = () => {
  state.limits = { x: clamp($('#limitX').value,1,500), y: clamp($('#limitY').value,1,500), z: clamp($('#limitZ').value,1,500) };
  localStorage.setItem('anet-limits', JSON.stringify(state.limits)); toast('Perfil 200 × 200 × 250 salvo neste navegador.');
};

document.querySelectorAll('[data-step]').forEach(btn => btn.onclick = () => {
  selectedStep = +btn.dataset.step;
  document.querySelectorAll('[data-step]').forEach(b => b.classList.toggle('active', b === btn));
  $('#customStep').value = '';
  $('#selectedStepValue').textContent = `${String(selectedStep).replace('.', ',')} mm`;
});

function applyCustomStep() {
  const raw = String($('#customStep').value).replace(',', '.');
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 0.01 || value > 100) {
    toast('Informe uma distância entre 0,01 e 100 mm.', 'warn'); return;
  }
  selectedStep = Math.round(value * 100) / 100;
  document.querySelectorAll('[data-step]').forEach(b => b.classList.remove('active'));
  $('#selectedStepValue').textContent = `${String(selectedStep).replace('.', ',')} mm`;
  toast(`Distância personalizada: ${String(selectedStep).replace('.', ',')} mm.`);
}
$('#applyCustomStep').onclick = applyCustomStep;
$('#customStep').onkeydown = (event) => {
  if (event.key === 'Enter') { event.preventDefault(); applyCustomStep(); }
};

document.querySelectorAll('[data-move]').forEach(btn => btn.onclick = async () => {
  if (!connectedOnly()) return;
  const m = btn.dataset.move, axis = m[0], sign = m[1] === '+' ? 1 : -1;
  if (axis === 'Z' && sign < 0 && !confirm('Mover Z para baixo pode aproximar o bico da mesa. Continuar?')) return;
  if (selectedStep > 50 && !confirm(`Confirmar deslocamento de ${selectedStep} mm no eixo ${axis}?`)) return;
  await send('G91'); await send(`G1 ${axis}${sign * selectedStep} F${axis === 'Z' ? 300 : 1800}`); await send('G90'); await send('M114');
});

$('#homeAll').onclick = async () => {
  if (!connectedOnly() || !confirm('A mesa e os eixos estão livres para executar Home XYZ?')) return;
  await send('G28');
};
$('#motorsOff').onclick = () => connectedOnly() && send('M84');

let fanTimer;
$('#fanRange').oninput = (e) => {
  $('#fanValue').textContent = `${e.target.value}%`;
  clearTimeout(fanTimer); fanTimer = setTimeout(() => {
    if (connectedOnly()) send(+e.target.value ? `M106 S${Math.round(+e.target.value * 2.55)}` : 'M107');
  }, 180);
};

async function extrude(direction) {
  if (!connectedOnly()) return;
  if ((state.temps.hotend || 0) < 170) { toast('Aqueça o bico acima de 170 °C antes de extrusar.', 'warn'); return; }
  const length = clamp($('#extrudeLength').value,1,100) * direction;
  const feed = clamp($('#extrudeSpeed').value,1,10) * 60;
  await send('M83'); await send(`G1 E${length} F${feed}`); await send('M82');
}
$('#extrudeBtn').onclick = () => extrude(1);
$('#retractBtn').onclick = () => extrude(-1);

$('#commandForm').onsubmit = async (e) => {
  e.preventDefault(); if (!connectedOnly()) return;
  const input = $('#commandInput'), command = input.value.trim().toUpperCase();
  if (!command) return;
  const blocked = /^(M112|M500|M501|M502|M303|M997|M999|G28|G29|G30)\b/.test(command);
  if (blocked && !confirm(`O comando ${command} pode alterar ou movimentar a máquina. Confirmar?`)) return;
  await send(command); input.value = '';
};
$('#clearLog').onclick = () => $('#console').innerHTML = '<span class="muted">Terminal limpo.</span>';

$('#gcodeFile').onchange = async (e) => {
  const file = e.target.files[0]; if (!file) return;
  const raw = await file.text();
  if (/^\s*(solid\b|PK\x03\x04)/i.test(raw)) {
    selectedFileLines = [];
    $('#fileInfo').classList.add('hidden');
    toast('Este arquivo é um modelo STL/3MF. Fatie-o no Cura e envie o G-code gerado.', 'warn');
    return;
  }
  const parsed = parseGcode(raw, file.name, file.size);
  selectedFileLines = parsed.records.map(record => record.command);
  if (!parsed.records.some(record => /^(G|M|T)\d+/i.test(record.command))) {
    selectedFileLines = [];
    $('#fileInfo').classList.add('hidden');
    toast('O arquivo não contém comandos G-code reconhecíveis.', 'warn');
    return;
  }
  state.fileInfo = parsed;
  state.records = parsed.records;
  state.totalLines = parsed.records.length;
  state.sentLines = 0;
  state.motion = { x: 0, y: 0, z: 0, e: 0, xyzRelative: false, eRelative: false, feed: 0 };
  state.checkpoint = null;
  localStorage.removeItem(RECOVERY_KEY);
  $('#recoveryCard').classList.add('hidden');
  try {
    await storeActiveFile({ name: file.name, size: file.size, raw, storedAt: Date.now() });
  } catch (error) {
    log(`Não foi possível armazenar o arquivo para recuperação: ${error.message}`, 'error');
    toast('Arquivo carregado, mas não foi possível salvá-lo para recuperação.', 'warn');
  }
  $('#fileName').textContent = file.name;
  const details = [`${selectedFileLines.length.toLocaleString('pt-BR')} comandos`, `${(file.size/1024).toFixed(1)} KB`];
  if (parsed.layerCount) details.push(`${parsed.layerCount} camadas`);
  if (parsed.estimatedTime) details.push(`Cura: ${formatDuration(parsed.estimatedTime)}`);
  $('#fileMeta').textContent = details.join(' · ');
  $('#printStatus').textContent = 'Pronto para transmitir';
  $('#fileInfo').classList.remove('hidden');
  $('#printDashboard').classList.remove('hidden');
  renderPrintProgress();
};

$('#startPrint').onclick = async () => {
  if (!connectedOnly() || !state.records.length || !confirm('Iniciar impressão USB? Mantenha este navegador aberto e observe a primeira camada.')) return;
  state.printing = true; state.paused = false; state.cancelPrint = false; state.interrupted = false;
  state.sentLines = 0; state.totalLines = state.records.length; state.lastLayer = null;
  state.lastConfirmedIndex = 0;
  state.printStartedAt = Date.now(); state.elapsedBeforeStart = 0;
  state.motion = { x: 0, y: 0, z: 0, e: 0, xyzRelative: false, eRelative: false, feed: 0 };
  persistCheckpoint('printing', 0);
  clearInterval(state.progressTimer);
  state.progressTimer = setInterval(renderPrintProgress, 1000);
  $('#startPrint').disabled = true; $('#pausePrint').disabled = false; $('#cancelPrint').disabled = false;
  try {
    for (let index = 0; index < state.records.length; index++) {
      const record = state.records[index], line = record.command;
      if (state.cancelPrint) break;
      while (state.paused) await new Promise(r => setTimeout(r, 200));
      if (record.layer >= 0 && state.lastLayer != null && record.layer !== state.lastLayer) {
        $('#printStatus').textContent = `Confirmando conclusão da camada ${state.lastLayer + 1}…`;
        await sendAndWait('M400');
        persistCheckpoint('printing', index);
        log(`CHECKPOINT SEGURO · camada ${state.lastLayer + 1} concluída · Z ${state.motion.z.toFixed(2)}`, 'rx');
      }
      if (record.layer >= 0) state.lastLayer = record.layer;
      const progress = Math.round(progressForRecord(index) * 100);
      if (/^M109\b/i.test(line)) $('#printStatus').textContent = `Aguardando o bico atingir a temperatura · ${progress}%`;
      else if (/^M190\b/i.test(line)) $('#printStatus').textContent = `Aguardando a mesa atingir a temperatura · ${progress}%`;
      else if (/^G28\b/i.test(line)) $('#printStatus').textContent = `Executando Home dos eixos · ${progress}%`;
      else $('#printStatus').textContent = `Transmitindo comando ${state.sentLines + 1} de ${state.totalLines} · ${progress}%`;
      await sendAndWait(line);
      state.sentLines++;
      state.lastConfirmedIndex = state.sentLines;
      trackMachineState(line);
      persistLastConfirmed(line);
      renderPrintProgress();
    }
    $('#printStatus').textContent = state.cancelPrint ? 'Impressão cancelada' : 'Transmissão concluída';
    persistCheckpoint(state.interrupted ? 'interrupted' : state.cancelPrint ? 'cancelled' : 'complete');
    if (!state.cancelPrint && !state.interrupted) {
      localStorage.removeItem(RECOVERY_KEY);
      localStorage.removeItem(CURSOR_KEY);
      state.checkpoint = null;
      $('#recoveryCard').classList.add('hidden');
    }
    toast(state.cancelPrint ? 'Impressão cancelada.' : 'Arquivo transmitido por completo.', state.cancelPrint ? 'warn' : 'ok');
  } catch (error) {
    const checkpoint = markInterrupted();
    showRecovery(checkpoint);
    $('#printStatus').textContent = `Interrompida: ${error.message}`;
    log(`IMPRESSÃO INTERROMPIDA: ${error.message}`, 'error');
    toast(`Impressão interrompida: ${error.message}`, 'warn');
  }
  finally {
    state.elapsedBeforeStart = currentElapsedSeconds(); state.printStartedAt = 0; state.printing = false;
    clearInterval(state.progressTimer); state.progressTimer = null; renderPrintProgress();
    $('#startPrint').disabled = false; $('#pausePrint').disabled = true; $('#cancelPrint').disabled = true;
  }
};
$('#pausePrint').onclick = async () => {
  state.paused = !state.paused; $('#pausePrint').textContent = state.paused ? 'Continuar' : 'Pausar';
  $('#printStatus').textContent = state.paused ? 'Pausada — aguardando comandos já enviados terminarem' : 'Retomando transmissão';
};
$('#cancelPrint').onclick = async () => {
  if (!confirm('Cancelar, desligar aquecedores e parar os motores?')) return;
  state.cancelPrint = true; state.paused = false;
  await send('M104 S0'); await send('M140 S0'); await send('M107'); await send('M84');
  persistCheckpoint('cancelled');
};
$('#emergency').onclick = async () => {
  if (!connectedOnly() || !confirm('PARADA DE EMERGÊNCIA reinicia/trava o firmware e desliga aquecedores. Confirmar?')) return;
  await send('M112'); toast('Parada de emergência enviada.', 'warn');
};

$('#prepareRecovery').onclick = async () => {
  const accepted = confirm(
    'A retomada pressupõe que o eixo Z não se deslocou após a queda. Antes de usar o arquivo gerado:\n\n' +
    '1. Inspecione se a peça continua presa.\n2. Confirme que o pórtico Z não caiu nem foi girado.\n' +
    '3. Garanta caminho livre para Home X/Y.\n4. Acompanhe presencialmente toda a aproximação.\n\nGerar o arquivo de recuperação?'
  );
  if (accepted) await generateRecoveryGcode();
};

$('#discardRecovery').onclick = async () => {
  if (!confirm('Descartar o checkpoint e o arquivo armazenado para recuperação?')) return;
  localStorage.removeItem(RECOVERY_KEY); state.checkpoint = null;
  localStorage.removeItem(CURSOR_KEY);
  await clearActiveFile().catch(() => {});
  $('#recoveryCard').classList.add('hidden');
  $('#startPrint').disabled = !state.records.length;
  toast('Checkpoint descartado.', 'warn');
};

navigator.serial?.addEventListener('disconnect', () => state.connected && disconnect(true));
window.addEventListener('beforeunload', () => { if (state.printing) markInterrupted(); });
renderConnection(); renderTemps();
restoreRecoveryState();
