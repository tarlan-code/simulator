/* ═══════════════════════════════════════════════════════════
   ŞƏBƏKƏ SİMULYATORU — JavaScript Mühərriki
   Python simulasiya_pro.py-nin tam JS portu
   ═══════════════════════════════════════════════════════════ */

// ───── Seeded random (reproducibility üçün) ─────
class SeededRandom {
  constructor(seed) { this.seed = seed % 2147483647; if (this.seed <= 0) this.seed += 2147483646; }
  next() { this.seed = (this.seed * 16807) % 2147483647; return (this.seed - 1) / 2147483646; }
  expovariate(lambda) { return -Math.log(1 - this.next()) / lambda; }
  choice(arr) { return arr[Math.floor(this.next() * arr.length)]; }
  sample(arr, k) {
    const copy = [...arr], result = [];
    for (let i = 0; i < k && copy.length; i++) {
      const idx = Math.floor(this.next() * copy.length);
      result.push(copy.splice(idx, 1)[0]);
    }
    return result;
  }
  weighted(items, weights) {
    const total = weights.reduce((a, b) => a + b, 0);
    let r = this.next() * total;
    for (let i = 0; i < items.length; i++) { r -= weights[i]; if (r <= 0) return items[i]; }
    return items[items.length - 1];
  }
}

// ───── Dalğaötürücü kanal (fiziki model) ─────
const CHANNEL_PARAMS = {
  "Optik lif":     { R: 0.001, L: 5e-7,   C: 9e-11, G: 1e-12, alpha: 0.2 },
  "Dalğaötürücü":  { R: 0.01,  L: 2.5e-7, C: 1e-10, G: 1e-9,  alpha: 1.5 },
  "Koaksial":      { R: 0.1,   L: 2.5e-7, C: 1e-10, G: 1e-7,  alpha: 5.0 },
};

class WaveguideChannel {
  constructor(kind, lengthKm, freqGhz = 10) {
    this.kind = kind;
    this.length = lengthKm;
    this.frequency = freqGhz;
    this.omega = 2 * Math.PI * freqGhz * 1e9;
    const p = CHANNEL_PARAMS[kind];
    Object.assign(this, p);
    this.isFailed = false;
  }
  // Kompleks impedans modulu: |Z0| = |sqrt((R+jwL)/(G+jwC))|
  characteristicImpedance() {
    const wL = this.omega * this.L, wC = this.omega * this.C;
    // numerator = R + j wL ; denominator = G + j wC
    const numMag = Math.hypot(this.R, wL), numAng = Math.atan2(wL, this.R);
    const denMag = Math.hypot(this.G, wC), denAng = Math.atan2(wC, this.G);
    const mag = Math.sqrt(numMag / denMag);
    return mag; // modul kifayətdir
  }
  totalAttenuationDb() { return this.alpha * this.length; }
  lossProbability() {
    if (this.isFailed) return 1.0;
    return Math.min(0.05, this.totalAttenuationDb() / 200);
  }
}

// ───── Şəbəkə şablonları (hazır nümunələr) ─────
const NETWORK_TEMPLATES = {
  default: {
    name: "Standart (6 qovşaq)",
    nodes: [
      { id: "A", x: 80,  y: 225 },
      { id: "B", x: 250, y: 90 },
      { id: "C", x: 250, y: 360 },
      { id: "D", x: 450, y: 90 },
      { id: "E", x: 450, y: 360 },
      { id: "F", x: 620, y: 225 },
    ],
    edges: [
      { u: "A", v: "B", kind: "Optik lif",    length: 2.0 },
      { u: "A", v: "C", kind: "Koaksial",     length: 1.5 },
      { u: "B", v: "D", kind: "Dalğaötürücü", length: 1.0 },
      { u: "C", v: "D", kind: "Optik lif",    length: 2.5 },
      { u: "C", v: "E", kind: "Koaksial",     length: 1.8 },
      { u: "D", v: "F", kind: "Optik lif",    length: 1.2 },
      { u: "E", v: "F", kind: "Dalğaötürücü", length: 1.5 },
      { u: "B", v: "E", kind: "Koaksial",     length: 2.2 },
    ],
  },
  ring: {
    name: "Halqa (Ring) — 6 qovşaq",
    nodes: [
      { id: "A", x: 350, y: 70 },
      { id: "B", x: 560, y: 180 },
      { id: "C", x: 560, y: 360 },
      { id: "D", x: 350, y: 410 },
      { id: "E", x: 150, y: 360 },
      { id: "F", x: 150, y: 180 },
    ],
    edges: [
      { u: "A", v: "B", kind: "Optik lif",    length: 1.5 },
      { u: "B", v: "C", kind: "Optik lif",    length: 1.5 },
      { u: "C", v: "D", kind: "Optik lif",    length: 1.5 },
      { u: "D", v: "E", kind: "Optik lif",    length: 1.5 },
      { u: "E", v: "F", kind: "Optik lif",    length: 1.5 },
      { u: "F", v: "A", kind: "Optik lif",    length: 1.5 },
    ],
  },
  star: {
    name: "Ulduz (Star) — mərkəzi qovşaq",
    nodes: [
      { id: "Mərkəz", x: 350, y: 225 },
      { id: "A", x: 350, y: 60 },
      { id: "B", x: 560, y: 150 },
      { id: "C", x: 560, y: 340 },
      { id: "D", x: 350, y: 400 },
      { id: "E", x: 140, y: 340 },
      { id: "F", x: 140, y: 150 },
    ],
    edges: [
      { u: "Mərkəz", v: "A", kind: "Optik lif", length: 1.0 },
      { u: "Mərkəz", v: "B", kind: "Optik lif", length: 1.0 },
      { u: "Mərkəz", v: "C", kind: "Optik lif", length: 1.0 },
      { u: "Mərkəz", v: "D", kind: "Optik lif", length: 1.0 },
      { u: "Mərkəz", v: "E", kind: "Optik lif", length: 1.0 },
      { u: "Mərkəz", v: "F", kind: "Optik lif", length: 1.0 },
    ],
  },
  mesh: {
    name: "Tam bağlı (Mesh) — 5 qovşaq",
    nodes: [
      { id: "A", x: 350, y: 70 },
      { id: "B", x: 580, y: 200 },
      { id: "C", x: 490, y: 400 },
      { id: "D", x: 210, y: 400 },
      { id: "E", x: 120, y: 200 },
    ],
    edges: [
      { u: "A", v: "B", kind: "Optik lif",    length: 1.5 },
      { u: "A", v: "C", kind: "Koaksial",     length: 2.0 },
      { u: "A", v: "D", kind: "Koaksial",     length: 2.0 },
      { u: "A", v: "E", kind: "Optik lif",    length: 1.5 },
      { u: "B", v: "C", kind: "Optik lif",    length: 1.5 },
      { u: "B", v: "D", kind: "Dalğaötürücü", length: 2.5 },
      { u: "B", v: "E", kind: "Dalğaötürücü", length: 2.5 },
      { u: "C", v: "D", kind: "Optik lif",    length: 1.5 },
      { u: "C", v: "E", kind: "Dalğaötürücü", length: 2.5 },
      { u: "D", v: "E", kind: "Optik lif",    length: 1.5 },
    ],
  },
  large: {
    name: "Böyük şəbəkə (8 qovşaq)",
    nodes: [
      { id: "A", x: 80,  y: 130 },
      { id: "B", x: 80,  y: 320 },
      { id: "C", x: 250, y: 60 },
      { id: "D", x: 250, y: 225 },
      { id: "E", x: 250, y: 390 },
      { id: "F", x: 450, y: 130 },
      { id: "G", x: 450, y: 320 },
      { id: "H", x: 620, y: 225 },
    ],
    edges: [
      { u: "A", v: "C", kind: "Optik lif",    length: 1.5 },
      { u: "A", v: "D", kind: "Koaksial",     length: 1.8 },
      { u: "B", v: "D", kind: "Optik lif",    length: 1.5 },
      { u: "B", v: "E", kind: "Koaksial",     length: 1.8 },
      { u: "C", v: "F", kind: "Optik lif",    length: 2.0 },
      { u: "D", v: "F", kind: "Dalğaötürücü", length: 1.0 },
      { u: "D", v: "G", kind: "Dalğaötürücü", length: 1.2 },
      { u: "E", v: "G", kind: "Optik lif",    length: 2.0 },
      { u: "F", v: "H", kind: "Optik lif",    length: 1.5 },
      { u: "G", v: "H", kind: "Optik lif",    length: 1.5 },
      { u: "C", v: "D", kind: "Koaksial",     length: 1.6 },
      { u: "F", v: "G", kind: "Koaksial",     length: 1.9 },
    ],
  },
};

// Cari aktiv şəbəkə təsviri (redaktə oluna bilər)
let activeTopology = JSON.parse(JSON.stringify(NETWORK_TEMPLATES.default));

// ───── Şəbəkə qrafiki ─────
// topology verilməsə, aktiv topologiyadan qurur
function createNetwork(freqGhz = 10, topology = null) {
  const topo = topology || activeTopology;
  const nodes = topo.nodes.map(n => n.id);
  const adj = {};
  nodes.forEach(n => adj[n] = {});
  const edges = [];
  for (const e of topo.edges) {
    const len = e.length;
    // İstifadəçi birbaşa gecikmə təyin edibsə onu istifadə et, yoxsa uzunluqdan hesabla
    const weight = (e.weight !== undefined && e.weight !== null)
      ? e.weight
      : len * 4 + (e.kind === "Koaksial" ? 5 : 2);
    const channel = new WaveguideChannel(e.kind, len, freqGhz);
    adj[e.u][e.v] = { weight, kind: e.kind, channel };
    adj[e.v][e.u] = { weight, kind: e.kind, channel };
    edges.push({ u: e.u, v: e.v, weight, kind: e.kind, channel });
  }
  // Pozisiyaları da əlavə et (vizuallaşdırma üçün)
  const positions = {};
  topo.nodes.forEach(n => positions[n.id] = [n.x, n.y]);
  return { nodes, adj, edges, positions };
}

// ───── Dijkstra ─────
function dijkstra(graph, src, dst, healthyOnly = true) {
  const dist = {}, prev = {}, visited = {};
  graph.nodes.forEach(n => { dist[n] = Infinity; });
  dist[src] = 0;
  const pq = [[0, src]];
  while (pq.length) {
    pq.sort((a, b) => a[0] - b[0]);
    const [d, u] = pq.shift();
    if (visited[u]) continue;
    visited[u] = true;
    if (u === dst) break;
    for (const v in graph.adj[u]) {
      const edge = graph.adj[u][v];
      if (healthyOnly && edge.channel.isFailed) continue;
      const nd = d + edge.weight;
      if (nd < dist[v]) { dist[v] = nd; prev[v] = u; pq.push([nd, v]); }
    }
  }
  if (dist[dst] === Infinity) return null;
  const path = [];
  let cur = dst;
  while (cur !== undefined) { path.unshift(cur); cur = prev[cur]; }
  return path[0] === src ? path : null;
}

// ───── Bellman-Ford ─────
function bellmanFord(graph, src, dst, healthyOnly = true) {
  const dist = {}, prev = {};
  graph.nodes.forEach(n => { dist[n] = Infinity; });
  dist[src] = 0;
  for (let i = 0; i < graph.nodes.length - 1; i++) {
    for (const e of graph.edges) {
      if (healthyOnly && e.channel.isFailed) continue;
      for (const [u, v] of [[e.u, e.v], [e.v, e.u]]) {
        if (dist[u] + e.weight < dist[v]) { dist[v] = dist[u] + e.weight; prev[v] = u; }
      }
    }
  }
  if (dist[dst] === Infinity) return null;
  const path = [];
  let cur = dst;
  while (cur !== undefined) { path.unshift(cur); cur = prev[cur]; }
  return path[0] === src ? path : null;
}

// ───── Q-Learning Router ─────
class QLearningRouter {
  constructor(graph, rng, alpha = 0.1, gamma = 0.9, epsilon = 0.2) {
    this.graph = graph;
    this.rng = rng;
    this.alpha = alpha; this.gamma = gamma; this.epsilon = epsilon;
    this.Q = {}; // key: "state|dest" -> {action: value}
    this.episodes = 0;
  }
  _key(s, d) { return s + "|" + d; }
  _getQ(s, d, a) {
    const k = this._key(s, d);
    if (!this.Q[k]) this.Q[k] = {};
    return this.Q[k][a] || 0;
  }
  _setQ(s, d, a, val) {
    const k = this._key(s, d);
    if (!this.Q[k]) this.Q[k] = {};
    this.Q[k][a] = val;
  }
  chooseAction(state, dest, actions) {
    if (!actions.length) return null;
    if (this.rng.next() < this.epsilon) return this.rng.choice(actions);
    let best = actions[0], bestQ = this._getQ(state, dest, actions[0]);
    for (const a of actions) {
      const q = this._getQ(state, dest, a);
      if (q > bestQ) { bestQ = q; best = a; }
    }
    return best;
  }
  update(s, a, reward, sNext, dest) {
    const cur = this._getQ(s, dest, a);
    const nextNeighbors = Object.keys(this.graph.adj[sNext]).filter(
      n => !this.graph.adj[sNext][n].channel.isFailed);
    let maxNext = 0;
    if (nextNeighbors.length && sNext !== dest) {
      maxNext = Math.max(...nextNeighbors.map(n => this._getQ(sNext, dest, n)));
    }
    this._setQ(s, dest, a, cur + this.alpha * (reward + this.gamma * maxNext - cur));
  }
  trainEpisode(src, dst, maxSteps = 8) {
    let cur = src, steps = 0;
    const visited = new Set([src]);
    while (cur !== dst && steps < maxSteps) {
      const neighbors = Object.keys(this.graph.adj[cur]).filter(
        n => !this.graph.adj[cur][n].channel.isFailed && !visited.has(n));
      if (!neighbors.length) break;
      const action = this.chooseAction(cur, dst, neighbors);
      let reward = -this.graph.adj[cur][action].weight;
      if (action === dst) reward += 100;
      this.update(cur, action, reward, action, dst);
      cur = action; visited.add(cur); steps++;
    }
    this.episodes++;
  }
  getRoute(src, dst, maxHops = 8) {
    if (this.episodes < 30) return dijkstra(this.graph, src, dst);
    const path = [src];
    let cur = src;
    const visited = new Set([src]);
    for (let i = 0; i < maxHops; i++) {
      if (cur === dst) return path;
      const neighbors = Object.keys(this.graph.adj[cur]).filter(
        n => !visited.has(n) && !this.graph.adj[cur][n].channel.isFailed);
      if (!neighbors.length) return dijkstra(this.graph, src, dst);
      const qvals = neighbors.map(a => [this._getQ(cur, dst, a), a]);
      if (qvals.every(([q]) => q === 0)) return dijkstra(this.graph, src, dst);
      cur = qvals.reduce((m, c) => c[0] > m[0] ? c : m)[1];
      path.push(cur); visited.add(cur);
    }
    return path[path.length - 1] === dst ? path : dijkstra(this.graph, src, dst);
  }
}

// ───── Token Bucket (CIR/PIR) ─────
class TokenBucket {
  constructor(cir, pir) { this.cir = cir; this.pir = pir; this.tokens = pir; this.lastUpdate = 0; }
  refill(now) {
    const elapsed = now - this.lastUpdate;
    this.tokens = Math.min(this.pir, this.tokens + elapsed * this.cir);
    this.lastUpdate = now;
  }
  consume(now, size = 1) {
    this.refill(now);
    if (this.tokens >= size) { this.tokens -= size; return true; }
    return false;
  }
}

// ───── WFQ ─────
const WFQ_PRIORITIES = {
  "kritik":     { weight: 4, color: "#EF4444" },
  "normal":     { weight: 2, color: "#38BDF8" },
  "background": { weight: 1, color: "#94A3B8" },
};

// ───── QKD BB84 ─────
class QuantumKeyDistribution {
  constructor(rng, keyLength = 128) { this.rng = rng; this.keyLength = keyLength; this.errorRate = 0; this.eveDetected = false; this.sharedKey = []; }
  generateKey(channelKind, eavesdropping = false) {
    if (channelKind !== "Optik lif") return { key: null, error: "Kvant rabitəsi yalnız optik liflə mümkündür" };
    const nRaw = this.keyLength * 4;
    const aliceBits = [], aliceBases = [], bobBases = [], bobBits = [];
    for (let i = 0; i < nRaw; i++) {
      aliceBits.push(Math.floor(this.rng.next() * 2));
      aliceBases.push(Math.floor(this.rng.next() * 2));
      bobBases.push(Math.floor(this.rng.next() * 2));
    }
    for (let i = 0; i < nRaw; i++) {
      let bobBit;
      if (eavesdropping) {
        // Intercept-resend hücumu: Eve hər fotonu öz təsadüfi bazisi ilə ölçür
        const eveBasis = Math.floor(this.rng.next() * 2);
        // Eve-in ölçdüyü bit
        let eveMeasured = (eveBasis === aliceBases[i]) ? aliceBits[i] : Math.floor(this.rng.next() * 2);
        // Eve fotonu yenidən göndərir, Bob öz bazisi ilə ölçür
        bobBit = (bobBases[i] === eveBasis) ? eveMeasured : Math.floor(this.rng.next() * 2);
      } else {
        bobBit = (bobBases[i] === aliceBases[i]) ? aliceBits[i] : Math.floor(this.rng.next() * 2);
      }
      bobBits.push(bobBit);
    }
    const siftedA = [], siftedB = [];
    for (let i = 0; i < nRaw; i++) {
      if (aliceBases[i] === bobBases[i]) { siftedA.push(aliceBits[i]); siftedB.push(bobBits[i]); }
    }
    if (siftedA.length) {
      let errors = 0;
      for (let i = 0; i < siftedA.length; i++) if (siftedA[i] !== siftedB[i]) errors++;
      this.errorRate = errors / siftedA.length;
      if (this.errorRate > 0.11) this.eveDetected = true;
    }
    this.sharedKey = siftedA.slice(0, this.keyLength);
    return { key: this.sharedKey, error: null };
  }
}

// ───── Packet ─────
let packetIdCounter = 0;
class Packet {
  constructor(source, destinations, sizeKb, createTime, priority) {
    this.id = ++packetIdCounter;
    this.source = source;
    this.destinations = Array.isArray(destinations) ? destinations : [destinations];
    this.isMulticast = this.destinations.length > 1;
    this.sizeKb = sizeKb;
    this.priority = priority;
    this.createTime = createTime;
    this.deliveryTimes = {};
    this.paths = {};
    this.lost = false;
    this.rerouted = false;
  }
}

// ───── Əsas simulyator ─────
function runSimulation(config, logFn) {
  packetIdCounter = 0;
  const log = logFn || (() => {});
  // Aktiv topologiyadan qovşaq siyahısı
  const allNodes = (config.topology || activeTopology).nodes.map(n => n.id);
  const results = {};

  const algoNames = { dijkstra: "Dijkstra", "bellman-ford": "Bellman-Ford", qlearning: "Q-Learning" };

  for (const method of config.algorithms) {
    const rng = new SeededRandom(config.seed);
    packetIdCounter = 0;
    const graph = createNetwork(config.frequency_ghz, config.topology || activeTopology);

    // Failure-ləri planla (vaxt əsaslı)
    const failureEvents = [];
    if (config.failures) {
      for (const f of config.failures) {
        failureEvents.push({ time: f.fail_at, action: "fail", edge: [f.from, f.to] });
        failureEvents.push({ time: f.recovery_at, action: "recover", edge: [f.from, f.to] });
      }
    }
    failureEvents.sort((a, b) => a.time - b.time);

    // Q-learning öyrətmə
    let qRouter = null;
    if (method === "qlearning") {
      qRouter = new QLearningRouter(graph, rng);
      for (let i = 0; i < config.qlearning_episodes; i++) {
        const dst = rng.choice(allNodes.filter(n => n !== config.source));
        qRouter.trainEpisode(config.source, dst);
      }
    }

    // Token buckets
    const tokenBuckets = {
      kritik: new TokenBucket(500, 1000),
      normal: new TokenBucket(300, 800),
      background: new TokenBucket(100, 300),
    };

    // Marşrut funksiyası
    function getRoute(src, dst) {
      if (method === "dijkstra") return dijkstra(graph, src, dst);
      if (method === "bellman-ford") return bellmanFord(graph, src, dst);
      if (method === "qlearning") return qRouter.getRoute(src, dst) || dijkstra(graph, src, dst);
      return dijkstra(graph, src, dst);
    }

    // Paketləri yarat (Poisson)
    const packets = [];
    let t = 0;
    for (let i = 0; i < config.n_packets; i++) {
      t += rng.expovariate(config.rate);
      if (t > config.sim_time) break;
      let destinations;
      if (rng.next() < config.multicast_prob) {
        const possible = allNodes.filter(n => n !== config.source);
        const nDst = 2 + Math.floor(rng.next() * Math.min(2, possible.length - 1));
        destinations = rng.sample(possible, nDst);
      } else {
        destinations = [rng.choice(allNodes.filter(n => n !== config.source))];
      }
      const priority = rng.weighted(["kritik", "normal", "background"], config.priority_weights);
      const size = rng.choice([1, 2, 4, 8]);
      packets.push(new Packet(config.source, destinations, size, t, priority));
    }

    // Simulyasiya
    let delivered = [], lost = [], reroutedCount = 0, droppedTB = 0;
    let allPackets = [];
    const failures = [];

    for (const pkt of packets) {
      // Failure vəziyyətini bu paketin vaxtına görə yenilə
      for (const ev of failureEvents) {
        if (ev.time <= pkt.createTime) {
          const [u, v] = ev.edge;
          if (graph.adj[u] && graph.adj[u][v]) {
            graph.adj[u][v].channel.isFailed = (ev.action === "fail");
          }
        }
      }

      // Token bucket
      if (!tokenBuckets[priority_safe(pkt.priority)].consume(pkt.createTime, 1)) {
        droppedTB++;
        continue;
      }
      allPackets.push(pkt);

      // Hər təyinat üçün marşrut
      for (const dst of pkt.destinations) {
        const path = getRoute(pkt.source, dst);
        if (path && path.length > 1) {
          pkt.paths[dst] = path;
          // Gecikmə hesabla
          let delay = 0, failed = false;
          for (let i = 0; i < path.length - 1; i++) {
            const edge = graph.adj[path[i]][path[i + 1]];
            delay += edge.weight + 0.5;
            if (edge.channel.isFailed) { failed = true; break; }
            if (rng.next() < edge.channel.lossProbability()) { failed = true; break; }
          }
          // Q-learning yenilə
          if (qRouter) {
            for (let i = 0; i < path.length - 1; i++) {
              qRouter.update(path[i], path[i + 1], -graph.adj[path[i]][path[i + 1]].weight, path[i + 1], dst);
            }
          }
          if (failed) {
            // Yenidən marşrutla cəhd
            const altPath = getRoute(pkt.source, dst);
            if (altPath && altPath.length > 1 && !pathHasFailure(graph, altPath)) {
              pkt.rerouted = true;
              reroutedCount++;
              let altDelay = 0;
              for (let i = 0; i < altPath.length - 1; i++) altDelay += graph.adj[altPath[i]][altPath[i + 1]].weight + 0.5;
              pkt.deliveryTimes[dst] = pkt.createTime + altDelay;
              delivered.push({ pkt, dst });
            } else {
              pkt.lost = true;
            }
          } else {
            pkt.deliveryTimes[dst] = pkt.createTime + delay;
            delivered.push({ pkt, dst });
          }
        }
      }
      if (pkt.lost) lost.push(pkt);
    }

    // Failure log
    if (config.failures) {
      for (const f of config.failures) {
        failures.push({ time: f.fail_at, edge: [f.from, f.to], recovery: f.recovery_at });
      }
    }

    // Gecikmələr
    const delays = [];
    for (const { pkt, dst } of delivered) {
      if (!pkt.lost && pkt.deliveryTimes[dst] !== undefined) {
        delays.push(pkt.deliveryTimes[dst] - pkt.createTime);
      }
    }
    delays.sort((a, b) => a - b);
    const avgDelay = delays.length ? delays.reduce((a, b) => a + b, 0) / delays.length : 0;
    const p95 = delays.length ? delays[Math.floor(delays.length * 0.95)] || delays[delays.length - 1] : 0;

    results[method] = {
      name: algoNames[method],
      delivered: delivered.length,
      lost: lost.length,
      rerouted: reroutedCount,
      droppedTB,
      avgDelay,
      p95Delay: p95,
      delays,
      allPackets,
      deliveredList: delivered,
      failures,
      graph,
    };

    log(`[${algoNames[method]}] tamamlandı: ${delivered.length} çatdırıldı, ${lost.length} itki, ${reroutedCount} yenidən-marşrut`);
  }

  // QKD
  let qkdNormal = null, qkdEve = null;
  if (config.qkd) {
    const rng2 = new SeededRandom(config.seed + 1);
    qkdNormal = new QuantumKeyDistribution(rng2);
    qkdNormal.generateKey("Optik lif", false);
    qkdEve = new QuantumKeyDistribution(rng2);
    qkdEve.generateKey("Optik lif", true);
    log(`[QKD] Təhlükəsiz: BER=${(qkdNormal.errorRate*100).toFixed(2)}%, Eve: BER=${(qkdEve.errorRate*100).toFixed(2)}% (${qkdEve.eveDetected ? 'aşkarlandı' : 'yox'})`);
  }

  return { results, qkdNormal, qkdEve, config };
}

function priority_safe(p) { return WFQ_PRIORITIES[p] ? p : "normal"; }
function pathHasFailure(graph, path) {
  for (let i = 0; i < path.length - 1; i++) {
    if (graph.adj[path[i]][path[i + 1]].channel.isFailed) return true;
  }
  return false;
}
