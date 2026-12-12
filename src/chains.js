/**
 * نظام الأثر: قرار واحد ينتقل بين الشخصيات عبر علاقاتها.
 * الاحتمال والمقدار يتناقصان مع البعد، والبذرة ثابتة لكل حدث حتى تكون السلسلة قابلة للإعادة.
 */

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const GOOD_P = 0.88;
const BAD_P = 0.74;
const GOOD_DECAY = 0.64;
const BAD_DECAY = 0.56;

/**
 * @param {object} opts
 * @param {Record<string, {id:string,type:string}[]>} opts.graph علاقات كل شخصية
 * @param {string} opts.startNpcId الشخص المتأثر أولًا
 * @param {'good'|'bad'} opts.type
 * @param {number} opts.seed
 * @param {number} [opts.strength] شدة الأثر الأولى 0..1
 * @param {number} [opts.maxDepth]
 */
export function buildChain({ graph, startNpcId, type = 'good', seed = 1, strength = 1, maxDepth = 8 }) {
  const rnd = mulberry32(seed >>> 0);
  const good = type === 'good';
  const p0 = good ? GOOD_P : BAD_P;
  const decay = good ? GOOD_DECAY : BAD_DECAY;
  const visited = new Set([startNpcId]);
  const hops = [];
  let frontier = [{ npcId: startNpcId, amount: strength, depth: 0 }];
  let guard = 0;
  while (frontier.length && hops.length < maxDepth && guard++ < 40) {
    const next = [];
    for (const node of frontier) {
      const rels = graph[node.npcId] || [];
      for (const rel of rels) {
        if (visited.has(rel.id)) continue;
        const prob = p0 * Math.pow(0.74, node.depth);
        if (rnd() > prob) continue;
        const amount = node.amount * decay * (0.85 + rnd() * 0.3);
        if (amount < 0.06) continue;
        visited.add(rel.id);
        const hop = {
          npcId: rel.id,
          viaId: node.npcId,
          relation: rel.type,
          depth: node.depth + 1,
          amount: Math.round(amount * 1000) / 1000,
          delay: Math.round((0.85 + node.depth * 0.65 + rnd() * 0.35) * 100) / 100
        };
        hops.push(hop);
        next.push({ npcId: rel.id, amount, depth: node.depth + 1 });
      }
    }
    frontier = next;
  }
  return hops;
}

export function chainTotal(hops) {
  return hops.reduce((s, h) => s + h.amount, 0);
}

/** يشغّل السلسلة على خط الزمن ويعطي كل حلقة عند موعدها. */
export class ChainRunner {
  constructor({ onHop, onDone } = {}) {
    this.onHop = onHop || (() => {});
    this.onDone = onDone || (() => {});
    this.queue = [];
    this.t = 0;
    this.active = false;
  }

  start(hops, { speed = 1 } = {}) {
    this.queue = hops.map((h) => ({ hop: h, at: h.delay / Math.max(0.2, speed) }));
    this.t = 0;
    this.i = 0;
    this.active = this.queue.length > 0;
    if (!this.active) this.onDone([]);
    return this;
  }

  update(dt) {
    if (!this.active) return;
    this.t += dt;
    while (this.i < this.queue.length && this.queue[this.i].at <= this.t) {
      this.onHop(this.queue[this.i].hop, this.i);
      this.i++;
    }
    if (this.i >= this.queue.length) {
      this.active = false;
      this.onDone(this.queue.map((q) => q.hop));
    }
  }

  cancel() {
    this.active = false;
    this.queue = [];
    this.i = 0;
  }
}
