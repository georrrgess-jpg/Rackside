/**
 * V13 venue table accents: thin inlays on the rail of the four World Tour rooms past the Grand Arena
 * (Monorail Lounge, Sapphire Vault, Caldera Lounge, The Pinnacle). Drawn once into the baked table,
 * after the sights, so there is no per-frame cost. They sit in the free stretches of the rail between
 * the diamonds and the pocket collars and never touch the cloth, cushions or pockets, so every cloth
 * and every equipped Table Trim still reads; this only adds the room's own jewellery on top.
 */
import { PHY } from '../core/table';

type G = CanvasRenderingContext2D;
export const TRIM_VENUES = ['monorail-lounge', 'sapphire-vault', 'caldera-lounge', 'pinnacle-hall'] as const;

/** free stretches of each rail between a pocket collar and a sight diamond (or two diamonds), in rail units */
const LONG_SPANS: [number, number][] = [[20.5, 110], [110, 220], [220, 330], [330, 412], [468, 550], [550, 660], [660, 770], [770, 859.5]];
const SHORT_SPANS: [number, number][] = [[20.5, 110], [110, 220], [220, 330], [330, 419.5]];

/**
 * Lay a drawing along all four rails. The callback draws for the top rail in table units (x along the
 * rail from a to b, y = off the rail's centre line, negative outward); the canvas is transformed so the
 * same drawing lands on the bottom, left and right rails with its outer side always facing out.
 */
function onRails(g: G, draw: (a: number, b: number, off: number) => void): void {
  const { W, H } = PHY;
  const off = -22.5;
  for (const [a, b] of LONG_SPANS) {
    g.save();
    draw(a, b, off);
    g.restore();
    g.save();
    g.transform(1, 0, 0, -1, 0, H);
    draw(a, b, off);
    g.restore();
  }
  for (const [a, b] of SHORT_SPANS) {
    g.save();
    g.transform(0, 1, 1, 0, 0, 0);
    draw(a, b, off);
    g.restore();
    g.save();
    g.transform(0, 1, -1, 0, W, 0);
    draw(a, b, off);
    g.restore();
  }
}

const hex = (c: string, a: number) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(c);
  if (!m) return c;
  const v = parseInt(m[1], 16);
  return `rgba(${v >> 16},${(v >> 8) & 255},${v & 255},${a})`;
};

export function drawVenueTrim(g: G, venue: string): void {
  if (!(TRIM_VENUES as readonly string[]).includes(venue)) return;
  let s = (venue.length * 2654435761) >>> 0;
  const rng = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  g.save();
  g.lineCap = 'round';
  g.lineJoin = 'round';
  switch (venue) {
    case 'monorail-lounge': {
      const mint = '#46d6c0';
      const amber = '#ffb347';
      // a mint light strip along the rail's outer lip, and an amber station lamp between each pair of diamonds
      onRails(g, (a, b, off) => {
        g.strokeStyle = hex(mint, 0.9);
        g.lineWidth = 1.8;
        g.shadowColor = hex(mint, 0.9);
        g.shadowBlur = 3;
        g.beginPath();
        g.moveTo(a + 7, off - 6.2);
        g.lineTo(b - 7, off - 6.2);
        g.stroke();
        g.shadowBlur = 0;
        g.strokeStyle = 'rgba(255,255,255,0.55)';
        g.lineWidth = 0.6;
        g.beginPath();
        g.moveTo(a + 7, off - 6.5);
        g.lineTo(b - 7, off - 6.5);
        g.stroke();
        if (b - a > 60) {
          const x = (a + b) / 2;
          const gr = g.createRadialGradient(x, off + 0.5, 0, x, off + 0.5, 6.5);
          gr.addColorStop(0, hex(amber, 0.95));
          gr.addColorStop(0.45, hex(amber, 0.4));
          gr.addColorStop(1, hex(amber, 0));
          g.fillStyle = gr;
          g.fillRect(x - 7, off - 6, 14, 13);
          g.fillStyle = '#fff1cf';
          g.beginPath();
          g.arc(x, off + 0.5, 1.9, 0, Math.PI * 2);
          g.fill();
        }
      });
      break;
    }
    case 'sapphire-vault': {
      const gold = '#ffd76a';
      const blue = '#5a9aff';
      // deposit-box plates: a gold-framed sapphire door with a keyhole and four rivets
      onRails(g, (a, b, off) => {
        const w = Math.min(b - a - 22, 62);
        if (w < 22) return;
        const x = (a + b) / 2 - w / 2;
        const y = off - 5.6;
        const h = 11.2;
        g.fillStyle = hex('#0a1a44', 0.78);
        g.fillRect(x, y, w, h);
        const gg = g.createLinearGradient(x, y, x, y + h);
        gg.addColorStop(0, '#fff0b0');
        gg.addColorStop(0.5, gold);
        gg.addColorStop(1, '#a8802a');
        g.strokeStyle = gg;
        g.lineWidth = 1.5;
        g.strokeRect(x + 0.75, y + 0.75, w - 1.5, h - 1.5);
        g.strokeStyle = hex(blue, 0.55);
        g.lineWidth = 0.6;
        g.strokeRect(x + 3, y + 3, w - 6, h - 6);
        g.fillStyle = gold;
        for (const [rx, ry] of [[x + 2, y + 2], [x + w - 2, y + 2], [x + 2, y + h - 2], [x + w - 2, y + h - 2]]) {
          g.beginPath();
          g.arc(rx, ry, 0.65, 0, Math.PI * 2);
          g.fill();
        }
        g.beginPath();
        g.arc(x + w / 2, y + h / 2 - 0.8, 1.4, 0, Math.PI * 2);
        g.fill();
        g.fillRect(x + w / 2 - 0.45, y + h / 2 - 0.5, 0.9, 3);
      });
      break;
    }
    case 'caldera-lounge': {
      const lava = '#ff6a3a';
      const hot = '#ffd9a0';
      // lava veins cracked through the basalt rail: a jagged ember line with a hot core, glowing a little
      onRails(g, (a, b, off) => {
        const pts: [number, number][] = [];
        const n = 6 + Math.floor(rng() * 3);
        for (let k = 0; k <= n; k++) {
          const x = a + 5 + ((b - a - 10) * k) / n;
          pts.push([x, off + (k === 0 || k === n ? 0 : (rng() - 0.5) * 10)]);
        }
        const trace = () => {
          g.beginPath();
          pts.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y)));
        };
        g.shadowColor = hex(lava, 0.95);
        g.shadowBlur = 5;
        g.strokeStyle = hex(lava, 0.92);
        g.lineWidth = 2.1;
        trace();
        g.stroke();
        g.shadowBlur = 0;
        g.strokeStyle = hex(hot, 0.95);
        g.lineWidth = 0.8;
        trace();
        g.stroke();
        // a branch
        const k = 1 + Math.floor(rng() * (n - 2));
        const [bx, by] = pts[k];
        g.strokeStyle = hex(lava, 0.8);
        g.lineWidth = 1.1;
        g.beginPath();
        g.moveTo(bx, by);
        g.lineTo(bx + (rng() - 0.5) * 8, by + (rng() < 0.5 ? -1 : 1) * (3 + rng() * 3));
        g.stroke();
      });
      break;
    }
    case 'pinnacle-hall': {
      const gold = '#f4d27a';
      onRails(g, (a, b, off) => {
        // a foil line along the lip, a hair line beneath it, and a small summit crest between the diamonds
        const fg = g.createLinearGradient(a, 0, b, 0);
        fg.addColorStop(0, '#b8902e');
        fg.addColorStop(0.3, '#fff1b8');
        fg.addColorStop(0.6, gold);
        fg.addColorStop(1, '#b8902e');
        g.strokeStyle = fg;
        g.lineWidth = 1.7;
        g.beginPath();
        g.moveTo(a + 7, off - 6.4);
        g.lineTo(b - 7, off - 6.4);
        g.stroke();
        g.lineWidth = 0.6;
        g.beginPath();
        g.moveTo(a + 7, off - 4.4);
        g.lineTo(b - 7, off - 4.4);
        g.stroke();
        if (b - a > 60) {
          const x = (a + b) / 2;
          g.fillStyle = fg;
          // two peaks and a sun
          g.beginPath();
          g.moveTo(x - 9, off + 3.2);
          g.lineTo(x - 3.5, off - 3.4);
          g.lineTo(x, off + 0.4);
          g.lineTo(x + 3.5, off - 4.6);
          g.lineTo(x + 9, off + 3.2);
          g.closePath();
          g.fill();
          g.fillStyle = '#fffaf0';
          g.beginPath();
          g.arc(x, off - 5, 1.1, 0, Math.PI * 2);
          g.fill();
        }
      });
      break;
    }
  }
  g.restore();
}
