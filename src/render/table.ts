import { PHY, POCKETS } from '../core/table';
import { RAIL } from './view';

export interface TableLook {
  felt: string;
  feltDark: string;
  brass: boolean;
  /** Table Trim: outer rail material and small accents only (cloth, cushions and pockets never change) */
  trim?: { wood: string; wood2: string; metal: string; dia: string } | null;
}

const CUSH = 14;

/** Bake the static table (frame, rails, cloth, pockets, diamonds) once per size and look. */
export function bakeTable(scale: number, look: TableLook): HTMLCanvasElement {
  const { W, H, CM, SM } = PHY;
  const cw = Math.ceil((W + 2 * RAIL) * scale);
  const ch = Math.ceil((H + 2 * RAIL) * scale);
  const c = document.createElement('canvas');
  c.width = cw;
  c.height = ch;
  const g = c.getContext('2d')!;
  g.setTransform(scale, 0, 0, scale, RAIL * scale, RAIL * scale);

  // outer wooden frame
  const fr = 18;
  roundRect(g, -RAIL, -RAIL, W + 2 * RAIL, H + 2 * RAIL, fr);
  const wood = g.createLinearGradient(0, -RAIL, 0, H + RAIL);
  const tr = look.trim;
  wood.addColorStop(0, tr ? tr.wood : '#7a3e3a');
  wood.addColorStop(0.5, tr ? shade(tr.wood, 0.82) : '#5c2c2e');
  wood.addColorStop(1, tr ? tr.wood2 : '#4a2026');
  g.fillStyle = wood;
  g.fill();
  // inner bevel
  g.lineWidth = 3;
  g.strokeStyle = 'rgba(255,214,160,0.18)';
  roundRect(g, -RAIL + 4, -RAIL + 4, W + 2 * RAIL - 8, H + 2 * RAIL - 8, fr - 4);
  g.stroke();
  g.lineWidth = 2;
  g.strokeStyle = 'rgba(0,0,0,0.35)';
  roundRect(g, -RAIL + 1, -RAIL + 1, W + 2 * RAIL - 2, H + 2 * RAIL - 2, fr);
  g.stroke();
  // subtle grain
  g.save();
  g.globalAlpha = 0.07;
  g.strokeStyle = '#000';
  g.lineWidth = 1;
  for (let i = 0; i < 26; i++) {
    const y = -RAIL + 3 + i * 1.6;
    g.beginPath();
    g.moveTo(-RAIL + 20, y);
    g.bezierCurveTo(W * 0.3, y + 1.5, W * 0.6, y - 1.5, W + RAIL - 20, y + 0.5);
    g.stroke();
    const y2 = H + RAIL - 3 - i * 1.6;
    g.beginPath();
    g.moveTo(-RAIL + 20, y2);
    g.bezierCurveTo(W * 0.3, y2 - 1.5, W * 0.6, y2 + 1.5, W + RAIL - 20, y2 - 0.5);
    g.stroke();
  }
  g.restore();

  // pocket trim caps (only visible on the rails)
  const trim = look.brass ? '#d9b36a' : tr ? tr.metal : '#c9a27a';
  for (const P of POCKETS) {
    const r = P.corner ? 25 : 21;
    g.beginPath();
    g.arc(P.x + (P.corner ? (P.x < 0 ? -3 : 3) : 0), P.y + (P.corner ? (P.y < 0 ? -3 : 3) : 0), r, 0, Math.PI * 2);
    const tg = g.createRadialGradient(P.x - 4, P.y - 4, 2, P.x, P.y, r);
    tg.addColorStop(0, shade(trim, 1.15));
    tg.addColorStop(1, shade(trim, 0.68));
    g.fillStyle = tg;
    g.fill();
  }

  // cloth bed (under cushions too)
  g.fillStyle = look.feltDark;
  g.fillRect(-CUSH, -CUSH, W + 2 * CUSH, H + 2 * CUSH);
  const felt = g.createRadialGradient(W / 2, H / 2, 40, W / 2, H / 2, W * 0.62);
  felt.addColorStop(0, shade(look.felt, 1.12));
  felt.addColorStop(0.65, look.felt);
  felt.addColorStop(1, shade(look.felt, 0.78));
  g.fillStyle = felt;
  g.fillRect(0, 0, W, H);

  // cushions (rubber strips) with jaw angles
  const hx = W / 2;
  const cushion = (pts: [number, number][]) => {
    g.beginPath();
    g.moveTo(pts[0][0], pts[0][1]);
    for (const p of pts.slice(1)) g.lineTo(p[0], p[1]);
    g.closePath();
    g.fillStyle = shade(look.felt, 0.86);
    g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.10)';
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(pts[0][0], pts[0][1]);
    g.lineTo(pts[1][0], pts[1][1]);
    g.stroke();
  };
  cushion([[CM, 0], [hx - SM, 0], [hx - SM + 3, -CUSH], [CM - CUSH, -CUSH]]);
  cushion([[hx + SM, 0], [W - CM, 0], [W - CM + CUSH, -CUSH], [hx + SM - 3, -CUSH]]);
  cushion([[CM, H], [hx - SM, H], [hx - SM + 3, H + CUSH], [CM - CUSH, H + CUSH]]);
  cushion([[hx + SM, H], [W - CM, H], [W - CM + CUSH, H + CUSH], [hx + SM - 3, H + CUSH]]);
  cushion([[0, CM], [0, H - CM], [-CUSH, H - CM + CUSH], [-CUSH, CM - CUSH]]);
  cushion([[W, CM], [W, H - CM], [W + CUSH, H - CM + CUSH], [W + CUSH, CM - CUSH]]);
  // cushion shadow onto the cloth
  g.save();
  const sh = 7;
  const edge = (x: number, y: number, w: number, h: number, x2: number, y2: number) => {
    const gr = g.createLinearGradient(x, y, x2, y2);
    gr.addColorStop(0, 'rgba(0,0,0,0.28)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.fillRect(x, y, w, h);
  };
  edge(CM, 0, W - 2 * CM, sh, CM, sh);
  edge(0, CM, sh, H - 2 * CM, sh, CM);
  g.restore();

  // pocket holes
  for (const P of POCKETS) {
    const r = P.corner ? 22 : 20;
    g.beginPath();
    g.arc(P.x, P.y, r, 0, Math.PI * 2);
    const hole = g.createRadialGradient(P.x, P.y, 2, P.x, P.y, r);
    hole.addColorStop(0, '#000');
    hole.addColorStop(0.72, '#07050b');
    hole.addColorStop(1, '#2a1f33');
    g.fillStyle = hole;
    g.fill();
  }

  // diamonds
  g.fillStyle = look.brass ? '#f3d58f' : tr ? tr.dia : '#f4e3c3';
  const dia = (x: number, y: number) => {
    g.beginPath();
    g.moveTo(x, y - 4);
    g.lineTo(x + 4, y);
    g.lineTo(x, y + 4);
    g.lineTo(x - 4, y);
    g.closePath();
    g.fill();
  };
  const ry = -RAIL / 2 - CUSH / 2 + 3;
  for (let i = 1; i <= 7; i++) {
    if (i === 4) continue;
    dia((W / 8) * i, ry);
    dia((W / 8) * i, H - ry);
  }
  for (let i = 1; i <= 3; i++) {
    dia(ry, (H / 4) * i);
    dia(W - ry, (H / 4) * i);
  }
  // head string and foot spot
  g.strokeStyle = 'rgba(255,255,255,0.10)';
  g.lineWidth = 1.5;
  g.setLineDash([6, 8]);
  g.beginPath();
  g.moveTo(W / 4, 4);
  g.lineTo(W / 4, H - 4);
  g.stroke();
  g.setLineDash([]);
  g.fillStyle = 'rgba(255,255,255,0.22)';
  g.beginPath();
  g.arc(W * 0.75, H / 2, 3, 0, Math.PI * 2);
  g.fill();
  if (look.brass) {
    g.strokeStyle = 'rgba(243,213,143,0.75)';
    g.lineWidth = 2;
    roundRect(g, -RAIL + 6, -RAIL + 6, W + 2 * RAIL - 12, H + 2 * RAIL - 12, fr - 5);
    g.stroke();
  }
  return c;
}

export function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

export function shade(hex: string, k: number): string {
  const v = parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.min(255, Math.round(((v >> 16) & 255) * k)));
  const gg = Math.max(0, Math.min(255, Math.round(((v >> 8) & 255) * k)));
  const b = Math.max(0, Math.min(255, Math.round((v & 255) * k)));
  return `rgb(${r},${gg},${b})`;
}
