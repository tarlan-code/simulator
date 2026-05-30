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
  document.getElementById("runBtn").addEventListener("click", runSim);
  document.getElementById("exportBtn").addEventListener("click", exportJSON);
  drawNetwork(createNetwork(10), null);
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
      if (tab.dataset.tab === "network" && lastResult) {
        const g = Object.values(lastResult.results)[0].graph;
        drawNetwork(g, dijkstra(g, lastResult.config.source, "F"));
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

  const failures = document.getElementById("enable_failures").checked ? [
    { from: "C", to: "D", fail_at: 40, recovery_at: 70 },
    { from: "B", to: "E", fail_at: 80, recovery_at: 110 },
  ] : [];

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

  // Şəbəkə
  const g = firstR.graph;
  drawNetwork(g, dijkstra(g, result.config.source, "F"));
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
function drawNetwork(graph, optimalPath) {
  const canvas = document.getElementById("networkCanvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const pos = {
    A: [80, 225], B: [250, 90], C: [250, 360],
    D: [450, 90], E: [450, 360], F: [620, 225],
  };
  const colors = { "Optik lif": "#1E4E8C", "Dalğaötürücü": "#38BDF8", "Koaksial": "#94A3B8" };

  // Kanallar
  for (const e of graph.edges) {
    const [x1, y1] = pos[e.u], [x2, y2] = pos[e.v];
    ctx.beginPath();
    ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
    ctx.strokeStyle = colors[e.kind];
    ctx.lineWidth = 3;
    ctx.globalAlpha = e.channel.isFailed ? 0.15 : 0.5;
    ctx.stroke();
    ctx.globalAlpha = 1;
    // Çəki etiketi
    const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
    ctx.fillStyle = "#64748B";
    ctx.font = "11px JetBrains Mono";
    ctx.textAlign = "center";
    ctx.fillText(e.weight + "ms", mx, my - 5);
  }

  // Optimal marşrut (qırmızı)
  if (optimalPath && optimalPath.length > 1) {
    ctx.beginPath();
    ctx.moveTo(...pos[optimalPath[0]]);
    for (let i = 1; i < optimalPath.length; i++) ctx.lineTo(...pos[optimalPath[i]]);
    ctx.strokeStyle = "#EF4444";
    ctx.lineWidth = 5;
    ctx.stroke();
  }

  // Qovşaqlar
  for (const node of graph.nodes) {
    const [x, y] = pos[node];
    const isEndpoint = node === "A" || node === "F";
    ctx.beginPath();
    ctx.arc(x, y, 28, 0, 2 * Math.PI);
    ctx.fillStyle = isEndpoint ? "#38BDF8" : "#0A1F3D";
    ctx.fill();
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = "#fff";
    ctx.font = "bold 18px Sora";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(node, x, y);
  }
  ctx.textBaseline = "alphabetic";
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
