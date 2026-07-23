import './style.css';

const state = {
  port: null, reader: null, writer: null, connected: false, reading: false,
  buffer: '', polling: null, printing: false, paused: false, cancelPrint: false,
  sentLines: 0, totalLines: 0, awaitingOk: null,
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
  if (/^(ok|error|resend)/i.test(line) && state.awaitingOk) {
    const resolve = state.awaitingOk; state.awaitingOk = null; resolve(line);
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
    if (state.connected) { log(`Leitura interrompida: ${error.message}`, 'error'); await disconnect(); }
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

async function disconnect() {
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
    state.awaitingOk = (line) => { clearTimeout(timer); resolve(line); };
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
  selectedFileLines = raw.split(/\r?\n/).map(l => l.replace(/;.*$/, '').trim()).filter(Boolean);
  if (!selectedFileLines.some(line => /^(G|M|T)\d+/i.test(line))) {
    selectedFileLines = [];
    $('#fileInfo').classList.add('hidden');
    toast('O arquivo não contém comandos G-code reconhecíveis.', 'warn');
    return;
  }
  $('#fileName').textContent = file.name;
  $('#fileMeta').textContent = `${selectedFileLines.length.toLocaleString('pt-BR')} comandos · ${(file.size/1024).toFixed(1)} KB`;
  $('#printStatus').textContent = 'Pronto para transmitir';
  $('#fileInfo').classList.remove('hidden'); $('#printBar').style.width = '0';
};

$('#startPrint').onclick = async () => {
  if (!connectedOnly() || !selectedFileLines.length || !confirm('Iniciar impressão USB? Mantenha este navegador aberto e observe a primeira camada.')) return;
  state.printing = true; state.paused = false; state.cancelPrint = false; state.sentLines = 0; state.totalLines = selectedFileLines.length;
  $('#startPrint').disabled = true; $('#pausePrint').disabled = false; $('#cancelPrint').disabled = false;
  try {
    for (const line of selectedFileLines) {
      if (state.cancelPrint) break;
      while (state.paused) await new Promise(r => setTimeout(r, 200));
      const progress = Math.round(state.sentLines / state.totalLines * 100);
      if (/^M109\b/i.test(line)) $('#printStatus').textContent = `Aguardando o bico atingir a temperatura · ${progress}%`;
      else if (/^M190\b/i.test(line)) $('#printStatus').textContent = `Aguardando a mesa atingir a temperatura · ${progress}%`;
      else if (/^G28\b/i.test(line)) $('#printStatus').textContent = `Executando Home dos eixos · ${progress}%`;
      else $('#printStatus').textContent = `Transmitindo comando ${state.sentLines + 1} de ${state.totalLines} · ${progress}%`;
      await sendAndWait(line);
      state.sentLines++;
      $('#printBar').style.width = `${state.sentLines / state.totalLines * 100}%`;
    }
    $('#printStatus').textContent = state.cancelPrint ? 'Impressão cancelada' : 'Transmissão concluída';
    toast(state.cancelPrint ? 'Impressão cancelada.' : 'Arquivo transmitido por completo.', state.cancelPrint ? 'warn' : 'ok');
  } catch (error) {
    $('#printStatus').textContent = `Interrompida: ${error.message}`;
    log(`IMPRESSÃO INTERROMPIDA: ${error.message}`, 'error');
    toast(`Impressão interrompida: ${error.message}`, 'warn');
  }
  finally { state.printing = false; $('#startPrint').disabled = false; $('#pausePrint').disabled = true; $('#cancelPrint').disabled = true; }
};
$('#pausePrint').onclick = async () => {
  state.paused = !state.paused; $('#pausePrint').textContent = state.paused ? 'Continuar' : 'Pausar';
  await send(state.paused ? 'M25' : 'M24');
};
$('#cancelPrint').onclick = async () => {
  if (!confirm('Cancelar, desligar aquecedores e parar os motores?')) return;
  state.cancelPrint = true; state.paused = false;
  await send('M104 S0'); await send('M140 S0'); await send('M107'); await send('M84');
};
$('#emergency').onclick = async () => {
  if (!connectedOnly() || !confirm('PARADA DE EMERGÊNCIA reinicia/trava o firmware e desliga aquecedores. Confirmar?')) return;
  await send('M112'); toast('Parada de emergência enviada.', 'warn');
};

navigator.serial?.addEventListener('disconnect', () => state.connected && disconnect());
renderConnection(); renderTemps();
