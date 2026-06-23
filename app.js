/* ═══════════════════════════════════════════════════════════
   APP.JS — UI məntiqi
   HTML interfeysi simulator.js mühərriki ilə birləşdirir
   ═══════════════════════════════════════════════════════════ */

let lastResult = null;
let chartInstances = {};

// ───── DOM hazır olduqda ─────
document.addEventListener("DOMContentLoaded", () => {
  setupSliders();
  setupTabs();
  setupPresets();
  setupNetworkEditor();
  document.getElementById("runBtn").addEventListener("click", runSim);
  document.getElementById("exportBtn").addEventListener("click", exportJSON);
  document.getElementById("source").addEventListener("change", redrawEditor);
  document.getElementById("frequency").addEventListener("change", redrawEditor);
  refreshSourceOptions();
  redrawEditor();
});

// ───── Slider value göstəriciləri ─────
function setupSliders() {
  const map = {
    multicast_prob: "multicast_val",
    prio_critical: "prio_c_val",
    prio_normal: "prio_n_val",
    prio_background: "prio_b_val",
  };
  for (const [slider, label] of Object.entries(map)) {
    const el = document.getElementById(slider);
    const lbl = document.getElementById(label);
    el.addEventListener("input", () => { lbl.textContent = parseFloat(el.value).toFixed(2); });
  }
}

// ───── Tablar ─────
function setupTabs() {
  document.querySelectorAll(".tab").forEach(tab => {
    tab.addEventListener("click", () => {
      document.querySelectorAll(".tab").forEach(t => t.classList.remove("active"));
      document.querySelectorAll(".tab-content").forEach(c => c.classList.remove("active"));
      tab.classList.add("active");
      document.getElementById("tab-" + tab.dataset.tab).classList.add("active");
      // Şəbəkə tabına keçəndə yenidən çək
      if (tab.dataset.tab === "network") {
        redrawEditor();
      }
    });
  });
}

// ───── Presetlər ─────
function setupPresets() {
  document.querySelectorAll(".btn-preset").forEach(btn => {
    btn.addEventListener("click", () => applyPreset(btn.dataset.preset));
  });
}

function applyPreset(name) {
  const presets = {
    "5g":    { n_packets: 300, rate: 5.0, frequency: "28", multicast: 0.3, pc: 0.4, pn: 0.5, pb: 0.1 },
    "6g":    { n_packets: 400, rate: 8.0, frequency: "100", multicast: 0.4, pc: 0.5, pn: 0.4, pb: 0.1 },
    "video": { n_packets: 250, rate: 4.0, frequency: "10", multicast: 0.8, pc: 0.5, pn: 0.4, pb: 0.1 },
    "voip":  { n_packets: 200, rate: 3.0, frequency: "10", multicast: 0.1, pc: 0.7, pn: 0.2, pb: 0.1 },
    "stress":{ n_packets: 800, rate: 10.0, frequency: "10", multicast: 0.3, pc: 0.2, pn: 0.6, pb: 0.2, sim_time: 500 },
  };
  const p = presets[name];
  if (!p) return;
  document.getElementById("n_packets").value = p.n_packets;
  document.getElementById("rate").value = p.rate;
  document.getElementById("frequency").value = p.frequency;
  if (p.sim_time) document.getElementById("sim_time").value = p.sim_time;
  setSlider("multicast_prob", "multicast_val", p.multicast);
  setSlider("prio_critical", "prio_c_val", p.pc);
  setSlider("prio_normal", "prio_n_val", p.pn);
  setSlider("prio_background", "prio_b_val", p.pb);
  setStatus(`✓ "${name.toUpperCase()}" ssenarisi yükləndi`);
}

function setSlider(id, labelId, val) {
  document.getElementById(id).value = val;
  document.getElementById(labelId).textContent = parseFloat(val).toFixed(2);
}

// ───── Konfiqurasiya topla ─────
function gatherConfig() {
  const algorithms = [];
  if (document.getElementById("algo_dijkstra").checked) algorithms.push("dijkstra");
  if (document.getElementById("algo_bellman").checked) algorithms.push("bellman-ford");
  if (document.getElementById("algo_qlearning").checked) algorithms.push("qlearning");
  if (!algorithms.length) algorithms.push("dijkstra");

  // Failures yalnız mövcud kanallar üçün
  let failures = document.getElementById("enable_failures").checked ? [
    { from: "C", to: "D", fail_at: 40, recovery_at: 70 },
    { from: "B", to: "E", fail_at: 80, recovery_at: 110 },
  ] : [];
  // Şəbəkədə olmayan kanalları çıxar
  failures = failures.filter(f =>
    activeTopology.edges.some(e =>
      (e.u === f.from && e.v === f.to) || (e.u === f.to && e.v === f.from)));

  let pw = [
    parseFloat(document.getElementById("prio_critical").value),
    parseFloat(document.getElementById("prio_normal").value),
    parseFloat(document.getElementById("prio_background").value),
  ];
  if (pw.reduce((a, b) => a + b, 0) === 0) pw = [0.2, 0.6, 0.2];

  return {
    n_packets: parseInt(document.getElementById("n_packets").value),
    rate: parseFloat(document.getElementById("rate").value),
    sim_time: parseInt(document.getElementById("sim_time").value),
    source: document.getElementById("source").value,
    seed: parseInt(document.getElementById("seed").value),
    algorithms,
    multicast_prob: parseFloat(document.getElementById("multicast_prob").value),
    priority_weights: pw,
    frequency_ghz: parseFloat(document.getElementById("frequency").value),
    qlearning_episodes: parseInt(document.getElementById("ql_episodes").value),
    failures,
    qkd: document.getElementById("enable_qkd").checked,
    topology: JSON.parse(JSON.stringify(activeTopology)),
  };
}

// ───── Simulyasiyanı işə sal ─────
function runSim() {
  const btn = document.getElementById("runBtn");
  btn.disabled = true;
  btn.textContent = "⏳ İŞLƏYİR...";
  setStatus("⏳ Simulyasiya işləyir...");
  document.getElementById("progressBar").classList.add("active");

  const logLines = [];
  const logFn = (msg) => logLines.push(msg);

  // setTimeout ilə UI yenilənsin
  setTimeout(() => {
    try {
      const config = gatherConfig();
      const t0 = performance.now();
      const result = runSimulation(config, logFn);
      const elapsed = ((performance.now() - t0) / 1000).toFixed(2);
      lastResult = result;

      logLines.unshift(`═══ SİMULYASİYA TAMAMLANDI (${elapsed}s) ═══\n`);
      renderResults(result);
      renderLog(result, logLines);

      setStatus(`✓ Simulyasiya tamamlandı (${elapsed}s)`);
      // Xülasə tabına keç
      document.querySelector('.tab[data-tab="summary"]').click();
    } catch (e) {
      setStatus("✗ Xəta: " + e.message);
      console.error(e);
      document.getElementById("logOutput").textContent = "XƏTA:\n" + e.stack;
    } finally {
      btn.disabled = false;
      btn.textContent = "▶ SİMULYASİYANI BAŞLAT";
      document.getElementById("progressBar").classList.remove("active");
    }
  }, 50);
}

// ───── Nəticələri göstər ─────
function renderResults(result) {
  document.getElementById("summaryEmpty").style.display = "none";
  document.getElementById("summaryResults").style.display = "block";
  document.getElementById("chartsEmpty").style.display = "none";
  document.getElementById("chartsGrid").style.display = "grid";

  // Cədvəl
  const tbody = document.getElementById("resultsBody");
  tbody.innerHTML = "";
  for (const method in result.results) {
    const r = result.results[method];
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td class="algo-name">${r.name}</td>
      <td>${r.delivered}</td>
      <td>${r.lost}</td>
      <td>${r.rerouted}</td>
      <td>${r.droppedTB}</td>
      <td>${r.avgDelay.toFixed(2)}</td>
      <td>${r.p95Delay.toFixed(2)}</td>`;
    tbody.appendChild(tr);
  }

  // Statistika
  const firstR = Object.values(result.results)[0];
  const mc = firstR.allPackets.filter(p => p.isMulticast).length;
  const uc = firstR.allPackets.filter(p => !p.isMulticast).length;
  document.getElementById("stat_multicast").textContent = mc;
  document.getElementById("stat_unicast").textContent = uc;
  document.getElementById("stat_failures").textContent = firstR.failures.length;

  const qkdStat = document.getElementById("stat_qkd");
  if (result.qkdEve && result.qkdEve.eveDetected) {
    qkdStat.textContent = "BƏLİ ✓"; qkdStat.style.color = "var(--success)";
  } else if (!result.qkdEve) {
    qkdStat.textContent = "—"; qkdStat.style.color = "var(--navy)";
  } else {
    qkdStat.textContent = "XEYR"; qkdStat.style.color = "var(--warning)";
  }

  // QKD bloklar
  if (result.qkdNormal) {
    document.getElementById("qkd_secure").textContent =
      `BER: ${(result.qkdNormal.errorRate*100).toFixed(2)}%\nAçar: ${result.qkdNormal.sharedKey.length} bit`;
  }
  if (result.qkdEve) {
    document.getElementById("qkd_eve").textContent =
      `BER: ${(result.qkdEve.errorRate*100).toFixed(2)}%\n${result.qkdEve.eveDetected ? "✓ Eve aşkarlandı!" : "Aşkarlanmadı"}`;
  }

  // Qrafiklər
  try {
    renderCharts(result);
  } catch (e) {
    console.error("Qrafik xətası:", e);
  }

  // Şəbəkə — redaktor görünüşünü yenilə
  redrawEditor();
}

// ───── Qrafiklər (Chart.js) ─────
function renderCharts(result) {
  // Chart.js yüklənməyibsə, qrafikləri ötür
  if (typeof Chart === "undefined") {
    const grid = document.getElementById("chartsGrid");
    if (grid) grid.innerHTML = '<p style="padding:20px;color:var(--text-muted)">Qrafik kitabxanası (Chart.js) yüklənmədi. İnternet bağlantısını yoxlayın.</p>';
    return;
  }
  Object.values(chartInstances).forEach(c => c && c.destroy());
  chartInstances = {};

  const methods = Object.keys(result.results);
  const names = methods.map(m => result.results[m].name);

  // 1. Alqoritm müqayisəsi
  chartInstances.algo = new Chart(document.getElementById("chartAlgo"), {
    type: "bar",
    data: {
      labels: names,
      datasets: [
        { label: "Orta gecikmə", data: methods.map(m => result.results[m].avgDelay.toFixed(2)), backgroundColor: "#1E4E8C" },
        { label: "P95 gecikmə", data: methods.map(m => result.results[m].p95Delay.toFixed(2)), backgroundColor: "#38BDF8" },
      ],
    },
    options: chartOpts("Gecikmə (ms)"),
  });

  // 2. WFQ prioritet
  const firstR = Object.values(result.results)[0];
  const priCounts = { kritik: 0, normal: 0, background: 0 };
  for (const { pkt, dst } of firstR.deliveredList) {
    if (!pkt.lost && pkt.deliveryTimes[dst] !== undefined) priCounts[pkt.priority]++;
  }
  chartInstances.wfq = new Chart(document.getElementById("chartWFQ"), {
    type: "bar",
    data: {
      labels: ["Kritik", "Normal", "Background"],
      datasets: [{ label: "Çatdırılan paket", data: [priCounts.kritik, priCounts.normal, priCounts.background],
        backgroundColor: ["#EF4444", "#38BDF8", "#94A3B8"] }],
    },
    options: chartOpts("Paket sayı"),
  });

  // 3. QKD
  if (result.qkdNormal && result.qkdEve) {
    chartInstances.qkd = new Chart(document.getElementById("chartQKD"), {
      type: "bar",
      data: {
        labels: ["Təhlükəsiz", "Eve müdaxilə"],
        datasets: [{ label: "Bit Error Rate (%)",
          data: [(result.qkdNormal.errorRate*100).toFixed(2), (result.qkdEve.errorRate*100).toFixed(2)],
          backgroundColor: ["#10B981", "#EF4444"] }],
      },
      options: {
        ...chartOpts("BER (%)"),
        plugins: {
          legend: { display: false },
          annotation: {},
        },
      },
    });
  }

  // 4. Trafik
  const mc = firstR.allPackets.filter(p => p.isMulticast).length;
  const uc = firstR.allPackets.filter(p => !p.isMulticast).length;
  const mcDel = firstR.deliveredList.filter(d => d.pkt.isMulticast).length;
  const ucDel = firstR.deliveredList.filter(d => !d.pkt.isMulticast).length;
  chartInstances.traffic = new Chart(document.getElementById("chartTraffic"), {
    type: "bar",
    data: {
      labels: ["Unicast", "Multicast"],
      datasets: [
        { label: "Göndərilən", data: [uc, mc], backgroundColor: "#94A3B8" },
        { label: "Çatdırılan", data: [ucDel, mcDel], backgroundColor: "#38BDF8" },
      ],
    },
    options: chartOpts("Paket sayı"),
  });
}

function chartOpts(yTitle) {
  return {
    responsive: true,
    plugins: { legend: { labels: { font: { family: "Sora" } } } },
    scales: {
      y: { beginAtZero: true, title: { display: true, text: yTitle, font: { family: "Sora" } } },
      x: { ticks: { font: { family: "Sora" } } },
    },
  };
}

// ───── Şəbəkə çəkimi (Canvas) ─────
function drawNetwork(graph, optimalPath, opts = {}) {
  const canvas = document.getElementById("networkCanvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Pozisiyalar topologiyadan
  const pos = graph.positions || {};
  const colors = { "Optik lif": "#1E4E8C", "Dalğaötürücü": "#38BDF8", "Koaksial": "#94A3B8" };
  const srcNode = opts.source;
  const selectedNode = opts.selectedNode;

  // Kanallar
  for (const e of graph.edges) {
    if (!pos[e.u] || !pos[e.v]) continue;
    const [x1, y1] = pos[e.u], [x2, y2] = pos[e.v];
    ctx.beginPath();
    ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
    ctx.strokeStyle = colors[e.kind] || "#94A3B8";
    ctx.lineWidth = 3;
    ctx.globalAlpha = e.channel && e.channel.isFailed ? 0.15 : 0.5;
    ctx.stroke();
    ctx.globalAlpha = 1;
    // Çəki etiketi
    const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
    ctx.fillStyle = "#475569";
    ctx.font = "bold 11px JetBrains Mono";
    ctx.textAlign = "center";
    // Fon ki, oxunaqlı olsun
    const txt = e.weight + "ms";
    const w = ctx.measureText(txt).width;
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    ctx.fillRect(mx - w/2 - 3, my - 13, w + 6, 16);
    ctx.fillStyle = "#475569";
    ctx.fillText(txt, mx, my - 1);
  }

  // Optimal marşrut (qırmızı)
  if (optimalPath && optimalPath.length > 1) {
    ctx.beginPath();
    ctx.moveTo(...pos[optimalPath[0]]);
    for (let i = 1; i < optimalPath.length; i++) {
      if (pos[optimalPath[i]]) ctx.lineTo(...pos[optimalPath[i]]);
    }
    ctx.strokeStyle = "#EF4444";
    ctx.lineWidth = 5;
    ctx.stroke();
  }

  // Qovşaqlar
  for (const node of graph.nodes) {
    if (!pos[node]) continue;
    const [x, y] = pos[node];
    const isSource = node === srcNode;
    const isSelected = node === selectedNode;
    ctx.beginPath();
    ctx.arc(x, y, 26, 0, 2 * Math.PI);
    ctx.fillStyle = isSource ? "#38BDF8" : "#0A1F3D";
    ctx.fill();
    // Seçilmiş qovşaq sarı halqa
    ctx.strokeStyle = isSelected ? "#F59E0B" : "#fff";
    ctx.lineWidth = isSelected ? 4 : 3;
    ctx.stroke();
    // Ad
    ctx.fillStyle = "#fff";
    const fontSize = node.length > 3 ? 11 : 16;
    ctx.font = `bold ${fontSize}px Sora`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(node, x, y);
  }
  ctx.textBaseline = "alphabetic";
}

// ═══════════════════════════════════════════════════════════
//  ŞƏBƏKƏ REDAKTORU
// ═══════════════════════════════════════════════════════════

let editorState = {
  selectedNode: null,   // kanal çəkmək üçün seçilmiş ilk qovşaq
  draggingNode: null,   // sürüklənən qovşaq
  dragOffset: [0, 0],
};

function setupNetworkEditor() {
  const canvas = document.getElementById("networkCanvas");

  // Şablon yüklə
  document.getElementById("loadTemplate").addEventListener("click", () => {
    const tpl = document.getElementById("templateSelect").value;
    activeTopology = JSON.parse(JSON.stringify(NETWORK_TEMPLATES[tpl]));
    editorState.selectedNode = null;
    refreshSourceOptions();
    redrawEditor();
    setStatus(`✓ "${NETWORK_TEMPLATES[tpl].name}" şablonu yükləndi`);
  });

  // Qovşaq əlavə et
  document.getElementById("addNodeBtn").addEventListener("click", addNode);
  // Hamısını sil
  document.getElementById("clearNetBtn").addEventListener("click", () => {
    if (confirm("Bütün şəbəkəni silmək istədiyinizə əminsiniz?")) {
      activeTopology = { name: "Boş", nodes: [], edges: [] };
      editorState.selectedNode = null;
      refreshSourceOptions();
      redrawEditor();
      setStatus("Şəbəkə təmizləndi");
    }
  });

  // Kanal əlavə et (form)
  document.getElementById("addEdgeBtn").addEventListener("click", addEdgeFromForm);

  // Şəbəkə ixrac/idxal
  document.getElementById("exportNetBtn").addEventListener("click", exportNetwork);
  document.getElementById("importNetBtn").addEventListener("click", () => {
    document.getElementById("importNetFile").click();
  });
  document.getElementById("importNetFile").addEventListener("change", importNetwork);

  // Canvas hadisələri (qovşaq sürükləmə + kanal çəkmə)
  canvas.addEventListener("mousedown", onCanvasMouseDown);
  canvas.addEventListener("mousemove", onCanvasMouseMove);
  canvas.addEventListener("mouseup", onCanvasMouseUp);
}

function getCanvasPos(e) {
  const canvas = document.getElementById("networkCanvas");
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;
  return [(e.clientX - rect.left) * scaleX, (e.clientY - rect.top) * scaleY];
}

function nodeAt(x, y) {
  for (const n of activeTopology.nodes) {
    const dx = n.x - x, dy = n.y - y;
    if (Math.sqrt(dx*dx + dy*dy) <= 28) return n;
  }
  return null;
}

function onCanvasMouseDown(e) {
  const [x, y] = getCanvasPos(e);
  const node = nodeAt(x, y);
  if (node) {
    editorState.draggingNode = node;
    editorState.dragOffset = [x - node.x, y - node.y];
    editorState.movedDuringDrag = false;
  }
}

function onCanvasMouseMove(e) {
  if (!editorState.draggingNode) return;
  const [x, y] = getCanvasPos(e);
  editorState.draggingNode.x = Math.max(30, Math.min(670, x - editorState.dragOffset[0]));
  editorState.draggingNode.y = Math.max(30, Math.min(440, y - editorState.dragOffset[1]));
  editorState.movedDuringDrag = true;
  redrawEditor();
}

function onCanvasMouseUp(e) {
  const dragged = editorState.draggingNode;
  editorState.draggingNode = null;

  // Əgər sürükləmə olmadısa (sadəcə klik) — kanal çəkmə rejimi
  if (dragged && !editorState.movedDuringDrag) {
    if (!editorState.selectedNode) {
      editorState.selectedNode = dragged.id;
      setStatus(`"${dragged.id}" seçildi — kanal çəkmək üçün ikinci qovşağa klikləyin`);
    } else if (editorState.selectedNode === dragged.id) {
      editorState.selectedNode = null;
      setStatus("Seçim ləğv edildi");
    } else {
      // İki qovşaq arası kanal yarat
      createEdgeBetween(editorState.selectedNode, dragged.id);
      editorState.selectedNode = null;
    }
    redrawEditor();
  }
}

function createEdgeBetween(u, v) {
  // Artıq varsa, xəbər ver
  const exists = activeTopology.edges.some(e =>
    (e.u === u && e.v === v) || (e.u === v && e.v === u));
  if (exists) {
    setStatus(`${u}—${v} kanalı artıq mövcuddur`);
    return;
  }
  const kind = document.getElementById("edgeKind").value;
  const delay = parseInt(document.getElementById("edgeDelay").value) || 10;
  activeTopology.edges.push({ u, v, kind, length: delay / 4, weight: delay });
  redrawEditor();
  setStatus(`✓ ${u}—${v} kanalı əlavə edildi (${delay}ms, ${kind})`);
}

function addNode() {
  // Növbəti boş ad tap (A, B, C... sonra N1, N2...)
  const used = new Set(activeTopology.nodes.map(n => n.id));
  let name = null;
  for (let i = 0; i < 26; i++) {
    const c = String.fromCharCode(65 + i);
    if (!used.has(c)) { name = c; break; }
  }
  if (!name) { let i = 1; while (used.has("N" + i)) i++; name = "N" + i; }

  // Mərkəzə yaxın təsadüfi mövqe
  const x = 250 + Math.random() * 200;
  const y = 150 + Math.random() * 170;
  activeTopology.nodes.push({ id: name, x, y });
  refreshSourceOptions();
  redrawEditor();
  setStatus(`✓ "${name}" qovşağı əlavə edildi`);
}

function deleteNode(id) {
  activeTopology.nodes = activeTopology.nodes.filter(n => n.id !== id);
  activeTopology.edges = activeTopology.edges.filter(e => e.u !== id && e.v !== id);
  if (editorState.selectedNode === id) editorState.selectedNode = null;
  refreshSourceOptions();
  redrawEditor();
  setStatus(`"${id}" qovşağı silindi`);
}

function renameNode(oldId, newId) {
  newId = newId.trim();
  if (!newId || newId === oldId) return;
  if (activeTopology.nodes.some(n => n.id === newId)) {
    setStatus(`"${newId}" adı artıq mövcuddur`);
    redrawEditor();
    return;
  }
  activeTopology.nodes.forEach(n => { if (n.id === oldId) n.id = newId; });
  activeTopology.edges.forEach(e => {
    if (e.u === oldId) e.u = newId;
    if (e.v === oldId) e.v = newId;
  });
  if (editorState.selectedNode === oldId) editorState.selectedNode = newId;
  refreshSourceOptions();
  redrawEditor();
  setStatus(`"${oldId}" → "${newId}" adı dəyişdirildi`);
}

function addEdgeFromForm() {
  const u = document.getElementById("edgeFrom").value;
  const v = document.getElementById("edgeTo").value;
  if (!u || !v) { setStatus("Qovşaqları seçin"); return; }
  if (u === v) { setStatus("Eyni qovşaq seçilə bilməz"); return; }
  createEdgeBetween(u, v);
}

function deleteEdge(idx) {
  const e = activeTopology.edges[idx];
  activeTopology.edges.splice(idx, 1);
  redrawEditor();
  setStatus(`${e.u}—${e.v} kanalı silindi`);
}

function updateEdgeDelay(idx, delay) {
  const d = parseInt(delay);
  if (d > 0) {
    activeTopology.edges[idx].weight = d;
    activeTopology.edges[idx].length = d / 4;
    redrawEditor();
  }
}

function updateEdgeKind(idx, kind) {
  activeTopology.edges[idx].kind = kind;
  redrawEditor();
}

// Mənbə select-i yenilə (sol panel)
function refreshSourceOptions() {
  const sel = document.getElementById("source");
  const cur = sel.value;
  sel.innerHTML = "";
  for (const n of activeTopology.nodes) {
    const opt = document.createElement("option");
    opt.value = n.id; opt.textContent = n.id;
    sel.appendChild(opt);
  }
  // Köhnə seçimi saxla, yoxsa birinci
  if (activeTopology.nodes.some(n => n.id === cur)) sel.value = cur;

  // Edge form select-ləri də yenilə
  for (const selId of ["edgeFrom", "edgeTo"]) {
    const s = document.getElementById(selId);
    if (!s) continue;
    const prev = s.value;
    s.innerHTML = "";
    for (const n of activeTopology.nodes) {
      const opt = document.createElement("option");
      opt.value = n.id; opt.textContent = n.id;
      s.appendChild(opt);
    }
    if (activeTopology.nodes.some(n => n.id === prev)) s.value = prev;
  }
}

// Bütün redaktoru yenidən çək (canvas + siyahılar)
function redrawEditor() {
  const graph = createNetwork(getFreq(), activeTopology);
  const src = document.getElementById("source").value;
  let optimalPath = null;
  if (activeTopology.nodes.length >= 2) {
    // Mənbədən şəbəkədəki sonuncu qovşağa optimal yol
    const dst = activeTopology.nodes[activeTopology.nodes.length - 1].id;
    if (src && dst && src !== dst) {
      try { optimalPath = dijkstra(graph, src, dst); } catch (e) {}
    }
  }
  drawNetwork(graph, optimalPath, { source: src, selectedNode: editorState.selectedNode });
  renderNodeList();
  renderEdgeList();
}

function getFreq() {
  const f = document.getElementById("frequency");
  return f ? parseFloat(f.value) : 10;
}

function renderNodeList() {
  const list = document.getElementById("nodeList");
  document.getElementById("nodeCount").textContent = activeTopology.nodes.length;
  list.innerHTML = "";
  for (const n of activeTopology.nodes) {
    const div = document.createElement("div");
    div.className = "node-item";
    div.innerHTML = `
      <span class="node-badge">${n.id.slice(0,3)}</span>
      <input type="text" value="${n.id}" data-old="${n.id}">
      <button class="btn-del" title="Sil">✕</button>`;
    const input = div.querySelector("input");
    input.addEventListener("change", () => renameNode(input.dataset.old, input.value));
    div.querySelector(".btn-del").addEventListener("click", () => deleteNode(n.id));
    list.appendChild(div);
  }
}

function renderEdgeList() {
  const list = document.getElementById("edgeList");
  document.getElementById("edgeCount").textContent = activeTopology.edges.length;
  list.innerHTML = "";
  const kindClass = { "Optik lif": "optik", "Dalğaötürücü": "dalga", "Koaksial": "koaksial" };
  activeTopology.edges.forEach((e, idx) => {
    const w = e.weight !== undefined ? e.weight : Math.round(e.length * 4);
    const div = document.createElement("div");
    div.className = "edge-item";
    div.innerHTML = `
      <span class="edge-route">${e.u}→${e.v}</span>
      <select class="edge-kind-sel">
        <option ${e.kind==='Optik lif'?'selected':''}>Optik lif</option>
        <option ${e.kind==='Dalğaötürücü'?'selected':''}>Dalğaötürücü</option>
        <option ${e.kind==='Koaksial'?'selected':''}>Koaksial</option>
      </select>
      <input type="number" value="${w}" min="1" max="100" title="Gecikmə (ms)">
      <span style="color:var(--text-muted);font-size:11px;">ms</span>
      <button class="btn-del" title="Sil">✕</button>`;
    div.querySelector("input").addEventListener("change", (ev) => updateEdgeDelay(idx, ev.target.value));
    div.querySelector(".edge-kind-sel").addEventListener("change", (ev) => updateEdgeKind(idx, ev.target.value));
    div.querySelector(".btn-del").addEventListener("click", () => deleteEdge(idx));
    list.appendChild(div);
  });
}

// Şəbəkəni JSON ixrac
function exportNetwork() {
  const blob = new Blob([JSON.stringify(activeTopology, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "sebeke.json";
  a.click();
  setStatus("✓ Şəbəkə JSON faylına saxlandı");
}

// Şəbəkə JSON idxal
function importNetwork(e) {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (ev) => {
    try {
      const topo = JSON.parse(ev.target.result);
      if (!topo.nodes || !topo.edges) throw new Error("Yanlış format");
      activeTopology = topo;
      editorState.selectedNode = null;
      refreshSourceOptions();
      redrawEditor();
      setStatus("✓ Şəbəkə yükləndi: " + file.name);
    } catch (err) {
      setStatus("✗ Fayl oxunmadı: " + err.message);
    }
  };
  reader.readAsText(file);
  e.target.value = "";
}

// ───── Log ─────
function renderLog(result, logLines) {
  let out = logLines.join("\n") + "\n\n";
  out += "═".repeat(60) + "\n  ALQORİTM MÜQAYİSƏSİ\n" + "═".repeat(60) + "\n\n";
  out += "Alqoritm".padEnd(16) + "Çatd.".padEnd(8) + "İtki".padEnd(8) +
         "Yen-Mar.".padEnd(10) + "Orta".padEnd(10) + "P95\n";
  out += "─".repeat(58) + "\n";
  for (const m in result.results) {
    const r = result.results[m];
    out += r.name.padEnd(16) + String(r.delivered).padEnd(8) + String(r.lost).padEnd(8) +
           String(r.rerouted).padEnd(10) + r.avgDelay.toFixed(2).padEnd(10) + r.p95Delay.toFixed(2) + "\n";
  }

  if (result.qkdNormal && result.qkdEve) {
    out += "\n" + "═".repeat(60) + "\n  KVANT AÇAR PAYLAŞIMI (QKD) — BB84\n" + "═".repeat(60) + "\n\n";
    out += `Təhlükəsiz kanal:  BER = ${(result.qkdNormal.errorRate*100).toFixed(2)}%  →  ${result.qkdNormal.eveDetected ? "Eve var" : "təhlükəsiz"}\n`;
    out += `Eve müdaxilə:      BER = ${(result.qkdEve.errorRate*100).toFixed(2)}%  →  ${result.qkdEve.eveDetected ? "Eve AŞKARLANDI ✓" : "aşkarlanmadı"}\n`;
  }

  // Fiziki parametrlər
  out += "\n" + "═".repeat(60) + "\n  KANAL FİZİKİ PARAMETRLƏRİ\n" + "═".repeat(60) + "\n\n";
  const g = Object.values(result.results)[0].graph;
  const seen = new Set();
  for (const e of g.edges) {
    if (seen.has(e.kind)) continue;
    seen.add(e.kind);
    const z0 = e.channel.characteristicImpedance();
    out += `${e.kind.padEnd(16)} Z₀≈${z0.toFixed(1)} Ω,  α=${e.channel.alpha} dB/km\n`;
  }

  document.getElementById("logOutput").textContent = out;
}

// ───── JSON ixrac ─────
function exportJSON() {
  if (!lastResult) { alert("Əvvəlcə simulyasiyanı işə salın!"); return; }
  const out = { config: lastResult.config, results: {}, qkd: {} };
  for (const m in lastResult.results) {
    const r = lastResult.results[m];
    out.results[m] = {
      delivered: r.delivered, lost: r.lost, rerouted: r.rerouted,
      droppedTB: r.droppedTB, avgDelay_ms: +r.avgDelay.toFixed(3), p95Delay_ms: +r.p95Delay.toFixed(3),
    };
  }
  if (lastResult.qkdNormal) out.qkd.secure = { ber: +(lastResult.qkdNormal.errorRate*100).toFixed(3), eveDetected: lastResult.qkdNormal.eveDetected };
  if (lastResult.qkdEve) out.qkd.eve = { ber: +(lastResult.qkdEve.errorRate*100).toFixed(3), eveDetected: lastResult.qkdEve.eveDetected };

  const blob = new Blob([JSON.stringify(out, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "simulyasiya_neticeler.json";
  a.click();
  setStatus("✓ Nəticələr JSON faylına ixrac olundu");
}

// ───── Status ─────
function setStatus(text) {
  document.getElementById("statusText").textContent = text;
}
