import type { TextureId } from './appearance.ts';

/**
 * artBackdrop.ts —— 基于固定艺术元素组合的四季 + 星夜全屏构图
 * 不再每次随机乱画，而是用精心排布的枝叶、花瓣、荷叶、银杏、雪晶、星轨元素
 * 组合成五套完整的艺术主题背景（春 / 夏 / 秋 / 冬 / 星夜）。
 */

function drawPetal(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rot: number,
  size: number,
  ink: string,
  alpha: number,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(size * 0.4, -size * 0.5, size * 0.9, -size * 0.35, size, 0);
  ctx.bezierCurveTo(size * 0.9, size * 0.35, size * 0.4, size * 0.5, 0, 0);
  ctx.fillStyle = `rgba(${ink}, ${(alpha * 0.32).toFixed(3)})`;
  ctx.fill();
  ctx.strokeStyle = `rgba(${ink}, ${alpha.toFixed(3)})`;
  ctx.lineWidth = 0.95;
  ctx.stroke();
  ctx.restore();
}

function drawBlossom(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  rot: number,
  ink: string,
  alpha: number,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  for (let i = 0; i < 5; i++) {
    ctx.save();
    ctx.rotate((i / 5) * Math.PI * 2);
    ctx.beginPath();
    ctx.ellipse(r * 0.56, 0, r * 0.52, r * 0.3, 0, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(${ink}, ${alpha.toFixed(3)})`;
    ctx.lineWidth = 0.9;
    ctx.stroke();
    ctx.restore();
  }
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.16, 0, Math.PI * 2);
  ctx.fillStyle = `rgba(${ink}, ${(alpha * 0.9).toFixed(3)})`;
  ctx.fill();
  ctx.restore();
}

function drawGinkgo(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  rot: number,
  ink: string,
  alpha: number,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  // 叶柄
  ctx.beginPath();
  ctx.moveTo(0, r * 0.65);
  ctx.lineTo(0, 0);
  // 扇形银杏叶
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(-r * 0.85, -r * 0.25, -r * 0.95, -r * 0.9, -r * 0.12, -r * 0.98);
  ctx.lineTo(0, -r * 0.72);
  ctx.lineTo(r * 0.12, -r * 0.98);
  ctx.bezierCurveTo(r * 0.95, -r * 0.9, r * 0.85, -r * 0.25, 0, 0);
  ctx.fillStyle = `rgba(${ink}, ${(alpha * 0.25).toFixed(3)})`;
  ctx.fill();
  ctx.strokeStyle = `rgba(${ink}, ${alpha.toFixed(3)})`;
  ctx.lineWidth = 0.95;
  ctx.stroke();
  ctx.restore();
}

function drawSnowflake(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  ink: string,
  alpha: number,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = `rgba(${ink}, ${alpha.toFixed(3)})`;
  ctx.lineWidth = 0.9;
  for (let i = 0; i < 6; i++) {
    ctx.save();
    ctx.rotate((i / 6) * Math.PI * 2);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(r, 0);
    ctx.moveTo(r * 0.55, 0);
    ctx.lineTo(r * 0.78, -r * 0.22);
    ctx.moveTo(r * 0.55, 0);
    ctx.lineTo(r * 0.78, r * 0.22);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

function drawFourPointStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  ink: string,
  alpha: number,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.quadraticCurveTo(0, 0, r, 0);
  ctx.quadraticCurveTo(0, 0, 0, r);
  ctx.quadraticCurveTo(0, 0, -r, 0);
  ctx.quadraticCurveTo(0, 0, 0, -r);
  ctx.fillStyle = `rgba(${ink}, ${alpha.toFixed(3)})`;
  ctx.fill();
  ctx.restore();
}

/* ---------- 1. 春 · 折枝落樱 ---------- */
function drawSpring(ctx: CanvasRenderingContext2D, w: number, h: number, dark: boolean): void {
  const ink = dark ? '244, 244, 245' : '24, 24, 27';
  const a = dark ? 0.13 : 0.11;
  ctx.lineCap = 'round';

  // 右上斜垂花枝
  ctx.beginPath();
  ctx.moveTo(w * 1.02, h * 0.08);
  ctx.bezierCurveTo(w * 0.88, h * 0.14, w * 0.78, h * 0.11, w * 0.68, h * 0.22);
  ctx.moveTo(w * 0.84, h * 0.13);
  ctx.quadraticCurveTo(w * 0.8, h * 0.22, w * 0.75, h * 0.28);
  ctx.strokeStyle = `rgba(${ink}, ${a})`;
  ctx.lineWidth = 1.3;
  ctx.stroke();

  drawBlossom(ctx, w * 0.68, h * 0.22, 13, 0.2, ink, a * 1.15);
  drawBlossom(ctx, w * 0.75, h * 0.28, 10, 0.8, ink, a);
  drawBlossom(ctx, w * 0.86, h * 0.12, 11, 1.3, ink, a * 1.05);
  drawBlossom(ctx, w * 0.93, h * 0.18, 8, 0.5, ink, a * 0.9);

  // 左下舒展新枝
  ctx.beginPath();
  ctx.moveTo(-10, h * 0.84);
  ctx.bezierCurveTo(w * 0.09, h * 0.76, w * 0.17, h * 0.79, w * 0.25, h * 0.68);
  ctx.strokeStyle = `rgba(${ink}, ${a})`;
  ctx.lineWidth = 1.25;
  ctx.stroke();

  drawBlossom(ctx, w * 0.25, h * 0.68, 12, 0.4, ink, a * 1.1);
  drawPetal(ctx, w * 0.14, h * 0.75, -0.8, 18, ink, a);
  drawPetal(ctx, w * 0.19, h * 0.76, 0.5, 16, ink, a);

  // 飘落花瓣轨迹
  const petals: Array<[number, number, number, number]> = [
    [0.58, 0.29, 0.4, 11],
    [0.51, 0.41, 1.1, 9],
    [0.42, 0.56, -0.5, 10],
    [0.34, 0.63, 0.9, 8],
    [0.78, 0.44, -0.3, 9],
    [0.86, 0.62, 0.7, 10],
  ];
  for (const [px, py, rot, sz] of petals) {
    drawPetal(ctx, w * px, h * py, rot, sz, ink, a * 0.78);
  }
}

/* ---------- 2. 夏 · 荷风流云 ---------- */
function drawSummer(ctx: CanvasRenderingContext2D, w: number, h: number, dark: boolean): void {
  const ink = dark ? '244, 244, 245' : '24, 24, 27';
  const a = dark ? 0.12 : 0.1;
  ctx.lineCap = 'round';

  // 右下荷叶轮廓与叶脉
  const lx = w * 0.88;
  const ly = h * 0.86;
  const lr = Math.min(w, h) * 0.2;
  ctx.beginPath();
  ctx.arc(lx, ly, lr, 0.15, Math.PI * 1.92);
  ctx.lineTo(lx, ly);
  ctx.closePath();
  ctx.strokeStyle = `rgba(${ink}, ${a})`;
  ctx.lineWidth = 1.15;
  ctx.stroke();

  for (let i = 0; i < 7; i++) {
    const ang = 0.35 + (i / 6) * (Math.PI * 1.45);
    ctx.beginPath();
    ctx.moveTo(lx, ly);
    ctx.lineTo(lx + Math.cos(ang) * lr * 0.86, ly + Math.sin(ang) * lr * 0.86);
    ctx.strokeStyle = `rgba(${ink}, ${(a * 0.55).toFixed(3)})`;
    ctx.lineWidth = 0.75;
    ctx.stroke();
  }

  // 柔和涟漪同心弧
  for (let r = 1; r <= 3; r++) {
    ctx.beginPath();
    ctx.ellipse(w * 0.16, h * 0.82, 46 * r, 16 * r, -0.08, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(${ink}, ${(a * (0.85 - r * 0.18)).toFixed(3)})`;
    ctx.lineWidth = 0.85;
    ctx.stroke();
  }

  // 上方流云弧线
  ctx.beginPath();
  ctx.moveTo(w * 0.1, h * 0.16);
  ctx.bezierCurveTo(w * 0.24, h * 0.1, w * 0.36, h * 0.2, w * 0.52, h * 0.13);
  ctx.moveTo(w * 0.58, h * 0.18);
  ctx.bezierCurveTo(w * 0.72, h * 0.12, w * 0.84, h * 0.2, w * 0.96, h * 0.14);
  ctx.strokeStyle = `rgba(${ink}, ${(a * 0.72).toFixed(3)})`;
  ctx.lineWidth = 1;
  ctx.stroke();
}

/* ---------- 3. 秋 · 疏枫银杏 ---------- */
function drawAutumn(ctx: CanvasRenderingContext2D, w: number, h: number, dark: boolean): void {
  const ink = dark ? '244, 244, 245' : '24, 24, 27';
  const a = dark ? 0.13 : 0.11;
  ctx.lineCap = 'round';

  // 秋风气流细线
  ctx.beginPath();
  ctx.moveTo(-10, h * 0.32);
  ctx.bezierCurveTo(w * 0.26, h * 0.24, w * 0.56, h * 0.42, w * 1.02, h * 0.26);
  ctx.moveTo(-10, h * 0.76);
  ctx.bezierCurveTo(w * 0.34, h * 0.68, w * 0.64, h * 0.84, w * 1.02, h * 0.72);
  ctx.strokeStyle = `rgba(${ink}, ${(a * 0.55).toFixed(3)})`;
  ctx.lineWidth = 0.9;
  ctx.stroke();

  // 精心排布的银杏扇叶组合
  const leaves: Array<[number, number, number, number]> = [
    [0.12, 0.22, 24, 0.35],
    [0.2, 0.31, 17, -0.45],
    [0.86, 0.2, 26, -0.5],
    [0.79, 0.32, 18, 0.4],
    [0.91, 0.38, 15, -0.9],
    [0.14, 0.78, 22, 0.6],
    [0.24, 0.85, 16, -0.25],
    [0.72, 0.76, 20, -0.4],
    [0.83, 0.84, 15, 0.75],
  ];
  for (const [lx, ly, r, rot] of leaves) {
    drawGinkgo(ctx, w * lx, h * ly, r, rot, ink, a);
  }
}

/* ---------- 4. 冬 · 寒梅霜雪 ---------- */
function drawWinter(ctx: CanvasRenderingContext2D, w: number, h: number, dark: boolean): void {
  const ink = dark ? '244, 244, 245' : '24, 24, 27';
  const a = dark ? 0.13 : 0.11;
  ctx.lineCap = 'round';

  // 远山雪脊细线
  ctx.beginPath();
  ctx.moveTo(0, h * 0.88);
  ctx.bezierCurveTo(w * 0.2, h * 0.78, w * 0.34, h * 0.86, w * 0.52, h * 0.8);
  ctx.bezierCurveTo(w * 0.72, h * 0.73, w * 0.86, h * 0.84, w, h * 0.78);
  ctx.strokeStyle = `rgba(${ink}, ${(a * 0.65).toFixed(3)})`;
  ctx.lineWidth = 1;
  ctx.stroke();

  // 寒梅枯枝
  ctx.beginPath();
  ctx.moveTo(w * 0.02, h * 0.16);
  ctx.lineTo(w * 0.12, h * 0.24);
  ctx.lineTo(w * 0.22, h * 0.19);
  ctx.moveTo(w * 0.12, h * 0.24);
  ctx.lineTo(w * 0.18, h * 0.34);
  ctx.strokeStyle = `rgba(${ink}, ${a})`;
  ctx.lineWidth = 1.25;
  ctx.stroke();
  drawBlossom(ctx, w * 0.22, h * 0.19, 10, 0.1, ink, a * 1.1);
  drawBlossom(ctx, w * 0.18, h * 0.34, 8, 0.6, ink, a);

  // 六角雪晶构图
  const flakes: Array<[number, number, number]> = [
    [0.84, 0.18, 22],
    [0.91, 0.32, 13],
    [0.75, 0.28, 11],
    [0.14, 0.64, 16],
    [0.24, 0.72, 10],
    [0.82, 0.72, 18],
    [0.68, 0.82, 11],
  ];
  for (const [fx, fy, r] of flakes) {
    drawSnowflake(ctx, w * fx, h * fy, r, ink, a * 0.92);
  }
}

/* ---------- 5. 星夜 · 群星星轨 ---------- */
function drawStarry(ctx: CanvasRenderingContext2D, w: number, h: number, dark: boolean): void {
  const ink = dark ? '244, 244, 245' : '24, 24, 27';
  const a = dark ? 0.14 : 0.11;

  // 两条大尺度星轨弧
  ctx.strokeStyle = `rgba(${ink}, ${(a * 0.5).toFixed(3)})`;
  ctx.lineWidth = 0.85;
  ctx.beginPath();
  ctx.ellipse(w * 0.86, h * 0.18, Math.max(w, h) * 0.38, Math.max(w, h) * 0.22, -0.32, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(w * 0.14, h * 0.86, Math.max(w, h) * 0.34, Math.max(w, h) * 0.2, 0.25, 0, Math.PI * 2);
  ctx.stroke();

  // 固定星座连线
  const c1: Array<[number, number]> = [[0.1, 0.2], [0.18, 0.26], [0.25, 0.18], [0.33, 0.25]];
  const c2: Array<[number, number]> = [[0.74, 0.74], [0.81, 0.68], [0.88, 0.76], [0.93, 0.66]];
  ctx.save();
  ctx.setLineDash([2, 5]);
  ctx.strokeStyle = `rgba(${ink}, ${(a * 0.85).toFixed(3)})`;
  ctx.lineWidth = 0.85;
  for (const chain of [c1, c2]) {
    ctx.beginPath();
    chain.forEach(([px, py], i) => {
      if (i === 0) ctx.moveTo(w * px, h * py);
      else ctx.lineTo(w * px, h * py);
    });
    ctx.stroke();
  }
  ctx.restore();

  // 四角星芒与星点
  const major: Array<[number, number, number]> = [
    [0.18, 0.26, 9],
    [0.81, 0.68, 10],
    [0.72, 0.22, 8],
    [0.26, 0.78, 8],
  ];
  for (const [sx, sy, r] of major) {
    drawFourPointStar(ctx, w * sx, h * sy, r, ink, a * 1.3);
  }

  for (const [px, py] of [...c1, ...c2, [0.5, 0.12], [0.62, 0.84], [0.08, 0.56], [0.92, 0.42]]) {
    ctx.beginPath();
    ctx.arc(w * px, h * py, 2, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(${ink}, ${(a * 1.2).toFixed(3)})`;
    ctx.fill();
  }

  // 右上细弯月
  const mx = w * 0.88;
  const my = h * 0.16;
  ctx.beginPath();
  ctx.arc(mx, my, 14, 0.4, Math.PI * 1.65);
  ctx.arc(mx + 6, my - 3, 12, Math.PI * 1.55, 0.5, true);
  ctx.closePath();
  ctx.fillStyle = `rgba(${ink}, ${(a * 1.05).toFixed(3)})`;
  ctx.fill();
}

export interface ArtBackdropController {
  redraw(texture: TextureId): void;
}

export function initArtBackdrop(): ArtBackdropController {
  let canvas = document.getElementById('art-backdrop') as HTMLCanvasElement | null;
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.id = 'art-backdrop';
    canvas.setAttribute('aria-hidden', 'true');
    document.getElementById('picker')?.appendChild(canvas);
  }

  let currentTexture: TextureId = 'spring';

  const paint = () => {
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth;
    const h = window.innerHeight;
    canvas.width = Math.max(1, Math.floor(w * dpr));
    canvas.height = Math.max(1, Math.floor(h * dpr));
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const dark = document.documentElement.dataset.theme === 'dark';
    switch (currentTexture) {
      case 'spring':
        drawSpring(ctx, w, h, dark);
        break;
      case 'summer':
        drawSummer(ctx, w, h, dark);
        break;
      case 'autumn':
        drawAutumn(ctx, w, h, dark);
        break;
      case 'winter':
        drawWinter(ctx, w, h, dark);
        break;
      case 'starry':
        drawStarry(ctx, w, h, dark);
        break;
    }
  };

  window.addEventListener('resize', paint, { passive: true });
  new MutationObserver(paint).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme'],
  });

  return {
    redraw(texture: TextureId) {
      currentTexture = texture;
      paint();
    },
  };
}
