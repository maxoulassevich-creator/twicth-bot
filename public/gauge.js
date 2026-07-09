// Рисуем анимированное полуколесо на SVG и крутим стрелку.
// Заливка сектора: сплошной цвет, градиент или картинка.

const CX = 300;
const CY = 300;
const R_IN = 150; // внутренний радиус цветных секторов
const R_OUT = 250; // внешний радиус
const R_LABEL = 210; // радиус подписей
const NEEDLE_LEN = 232;
const NS = 'http://www.w3.org/2000/svg';
const XLINK = 'http://www.w3.org/1999/xlink';

const el = (name, attrs = {}) => {
  const node = document.createElementNS(NS, name);
  for (const k in attrs) node.setAttribute(k, attrs[k]);
  return node;
};

// Верхняя полуокружность: угол 180° = слева, 90° = сверху, 0° = справа (y вверх)
const polar = (r, deg) => {
  const a = (deg * Math.PI) / 180;
  return [CX + r * Math.cos(a), CY - r * Math.sin(a)];
};

// Кольцевой сектор строим сэмплированием дуги — надёжно, без возни с флагами дуг SVG
function annularPath(aStart, aEnd) {
  const pts = [];
  for (let a = aStart; a >= aEnd; a -= 1) pts.push(polar(R_OUT, a));
  pts.push(polar(R_OUT, aEnd));
  for (let a = aEnd; a <= aStart; a += 1) pts.push(polar(R_IN, a));
  pts.push(polar(R_IN, aStart));
  return 'M ' + pts.map((p) => p[0].toFixed(2) + ' ' + p[1].toFixed(2)).join(' L ') + ' Z';
}

function linearGradientDef(id, from, to, angleDeg) {
  const a = (angleDeg * Math.PI) / 180;
  const g = el('linearGradient', {
    id,
    x1: (0.5 - 0.5 * Math.cos(a)).toFixed(4),
    y1: (0.5 - 0.5 * Math.sin(a)).toFixed(4),
    x2: (0.5 + 0.5 * Math.cos(a)).toFixed(4),
    y2: (0.5 + 0.5 * Math.sin(a)).toFixed(4),
  });
  g.appendChild(el('stop', { offset: '0%', 'stop-color': from }));
  g.appendChild(el('stop', { offset: '100%', 'stop-color': to }));
  return g;
}

export class Gauge {
  constructor(root) {
    this.root = root;
    this.sectorColors = [];
  }

  build({ segments, colors, fills }) {
    // нормализуем заливки
    let F = Array.isArray(fills) && fills.length ? fills : null;
    if (!F) F = (colors || []).map((c) => ({ type: 'solid', color: c }));
    this.sectorColors = F.map((f, i) => (f.type === 'gradient' ? f.from : f.color || (colors && colors[i]) || '#888888'));

    this.root.innerHTML = '';
    const n = segments.length;
    const step = 180 / n;

    const svg = el('svg', { viewBox: '0 0 600 380', class: 'gauge-svg' });

    const defs = el('defs');
    defs.innerHTML = `
      <radialGradient id="hubGrad" cx="50%" cy="38%" r="65%">
        <stop offset="0%" stop-color="#ffffff"/>
        <stop offset="60%" stop-color="#cbd5e1"/>
        <stop offset="100%" stop-color="#64748b"/>
      </radialGradient>
      <linearGradient id="needleGrad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#ffffff"/>
        <stop offset="100%" stop-color="#dbe2ea"/>
      </linearGradient>
      <radialGradient id="glowGrad" cx="50%" cy="50%" r="50%">
        <stop id="glowStop" offset="0%" stop-color="#ec1e63" stop-opacity="0.95"/>
        <stop offset="100%" stop-color="#ec1e63" stop-opacity="0"/>
      </radialGradient>
      <filter id="softGlow" x="-60%" y="-60%" width="220%" height="220%">
        <feGaussianBlur stdDeviation="5" result="b"/>
        <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
      </filter>`;
    svg.appendChild(defs);
    this.glowStop = defs.querySelector('#glowStop');

    // свечение «жара» (за секторами)
    this.glow = el('circle', { cx: CX, cy: CY, r: 200, fill: 'url(#glowGrad)', opacity: 0 });
    svg.appendChild(this.glow);

    // секторы + подготовка картинок
    const sectorsG = el('g');
    const imageSectors = [];
    for (let i = 0; i < n; i++) {
      const a0 = 180 - i * step;
      const a1 = 180 - (i + 1) * step;
      const d = annularPath(a0, a1);
      const f = F[i] || { type: 'solid', color: '#888888' };

      let fillVal;
      if (f.type === 'gradient') {
        const gid = `grad${i}`;
        defs.appendChild(linearGradientDef(gid, f.from, f.to, f.angle ?? 90));
        fillVal = `url(#${gid})`;
      } else if (f.type === 'image') {
        const cp = el('clipPath', { id: `clip${i}` });
        cp.appendChild(el('path', { d }));
        defs.appendChild(cp);
        fillVal = this.sectorColors[i]; // подложка под картинку (если есть прозрачность)
      } else {
        fillVal = f.color;
      }

      const p = el('path', { d, fill: fillVal, class: 'sector' });
      sectorsG.appendChild(p);
      if (f.type === 'image') imageSectors.push({ i, src: f.src, path: p });
    }
    svg.appendChild(sectorsG);

    // слой картинок — поверх секторов, но под рисками/подписями/стрелкой
    const imgLayer = el('g');
    const imgNodes = [];
    for (const im of imageSectors) {
      const img = el('image', { 'clip-path': `url(#clip${im.i})`, preserveAspectRatio: 'xMidYMid slice' });
      img.setAttribute('href', im.src);
      img.setAttributeNS(XLINK, 'xlink:href', im.src);
      imgLayer.appendChild(img);
      imgNodes.push({ img, path: im.path });
    }
    svg.appendChild(imgLayer);

    // разделительные риски — только между секторами (без крайних) и точно по кромкам
    for (let i = 1; i < n; i++) {
      const a = 180 - i * step;
      const [x1, y1] = polar(R_IN, a);
      const [x2, y2] = polar(R_OUT, a);
      svg.appendChild(el('line', { x1, y1, x2, y2, stroke: 'rgba(0,0,0,0.35)', 'stroke-width': 3 }));
    }

    // подписи секторов — гнутся по дуге своего сектора, поэтому не слипаются
    const labelDefs = el('defs');
    for (let i = 0; i < n; i++) {
      const a0 = 180 - i * step;
      const a1 = 180 - (i + 1) * step;
      const [x0, y0] = polar(R_LABEL, a0);
      const [x1, y1] = polar(R_LABEL, a1);
      const p = el('path', {
        id: `lp${i}`,
        fill: 'none',
        d: `M ${x0.toFixed(2)} ${y0.toFixed(2)} A ${R_LABEL} ${R_LABEL} 0 0 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`,
      });
      labelDefs.appendChild(p);
    }
    svg.appendChild(labelDefs);
    const labelNodes = [];
    for (let i = 0; i < n; i++) {
      const t = el('text', { class: 'sector-label', 'dominant-baseline': 'middle' });
      const tp = el('textPath', { startOffset: '50%', 'text-anchor': 'middle' });
      tp.setAttribute('href', `#lp${i}`);
      tp.setAttributeNS(XLINK, 'xlink:href', `#lp${i}`);
      tp.textContent = segments[i];
      t.appendChild(tp);
      svg.appendChild(t);
      labelNodes.push({ t, tp });
    }

    // стрелка (смотрит вверх при повороте 0)
    this.needle = el('g', { class: 'needle' });
    this.needle.appendChild(
      el('path', {
        d: `M ${CX - 7} ${CY} L ${CX} ${CY - NEEDLE_LEN} L ${CX + 7} ${CY} L ${CX} ${CY + 26} Z`,
        fill: 'url(#needleGrad)',
        stroke: 'rgba(15,23,42,0.55)',
        'stroke-width': 1.5,
        filter: 'url(#softGlow)',
      })
    );
    svg.appendChild(this.needle);

    // ступица
    svg.appendChild(el('circle', { cx: CX, cy: CY, r: 19, fill: 'url(#hubGrad)', stroke: 'rgba(15,23,42,0.4)', 'stroke-width': 2 }));
    svg.appendChild(el('circle', { cx: CX, cy: CY, r: 6, fill: '#334155' }));

    this.root.appendChild(svg);

    // размещаем картинки по bbox своих секторов (после вставки в DOM)
    for (const { img, path } of imgNodes) {
      const b = path.getBBox();
      img.setAttribute('x', b.x);
      img.setAttribute('y', b.y);
      img.setAttribute('width', b.width);
      img.setAttribute('height', b.height);
    }

    // Авто-подгонка: если подпись длиннее дуги сектора — сжимаем её по ширине
    const avail = R_LABEL * (Math.PI / n) * 0.92;
    for (const { t, tp } of labelNodes) {
      if (t.getComputedTextLength() > avail) {
        tp.setAttribute('textLength', avail.toFixed(1));
        tp.setAttribute('lengthAdjust', 'spacingAndGlyphs');
      }
    }
  }

  // cringe: 0..100, level: индекс текущего сектора
  update(cringe, level) {
    if (!this.needle) return;
    const phi = (cringe / 100) * 180 - 90; // -90 (норма) .. +90 (кринж)
    this.needle.setAttribute('transform', `rotate(${phi.toFixed(2)} ${CX} ${CY})`);

    if (this.glow) {
      const t = Math.max(0, (cringe - 35) / 65); // разгорается после ~35%
      this.glow.setAttribute('opacity', (t * 0.9).toFixed(3));
      this.glow.setAttribute('r', (190 + t * 95).toFixed(1));
      const col = this.sectorColors[Math.min(level, this.sectorColors.length - 1)];
      if (col && this.glowStop) this.glowStop.setAttribute('stop-color', col);
    }
  }
}
