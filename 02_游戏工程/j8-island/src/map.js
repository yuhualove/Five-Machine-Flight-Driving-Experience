import { terrainHeight, route, HOME, SUMMIT, MAP_SCALE, clamp, needsResupply } from './sim.js';
const ink = '#09191f',
  ice = '#f4f9f6',
  cyan = '#72d9fb',
  mint = '#62efc6',
  red = '#ff705b',
  gold = '#ffcb70';
export function tacticalMap(canvas) {
  const map = document.createElement('canvas');
  map.width = 540;
  map.height = 444;
  const m = map.getContext('2d'),
    X = (x) => ((x / MAP_SCALE + 384) * 540) / 760,
    Y = (z) => ((z / MAP_SCALE + 242) * 444) / 626;
  const band = (x, y) =>
    terrainHeight(((x / 540) * 760 - 384) * MAP_SCALE, ((y / 444) * 626 - 242) * MAP_SCALE);
  for (let y = 0; y < 444; y += 2)
    for (let x = 0; x < 540; x += 2) {
      const a = band(x, y);
      m.fillStyle =
        a < 0
          ? a < -4
            ? '#112833'
            : '#1c4652'
          : a < 3
            ? '#6a7c72'
            : a < 18
              ? '#425f56'
              : a < 36
                ? '#4d6b5e'
                : a < 54
                  ? '#577466'
                  : '#678573';
      if (a > 3 && Math.floor(a / 10) !== Math.floor(band(x - 2, y - 2) / 10)) m.fillStyle = '#829684';
      m.fillRect(x, y, 2, 2);
    }
  m.strokeStyle = '#d5ffff30';
  m.lineWidth = 1;
  m.beginPath();
  for (let i = 0; i < 550; i += 60) {
    m.moveTo(i, 0);
    m.lineTo(i, 444);
    m.moveTo(0, i);
    m.lineTo(540, i);
  }
  m.stroke();
  m.beginPath();
  for (let i = 0; i <= 100; i++) {
    let p = route(i / 100, -8 + 8 * Math.sin(i * 0.14));
    m.lineTo(X(p.x), Y(p.z));
  }
  m.strokeStyle = '#dcc998af';
  m.lineWidth = 4;
  m.stroke();
  function polygon(ctx, x, y, pts, fill, stroke, angle = 0) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.beginPath();
    for (let i = 0; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
    ctx.closePath();
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.restore();
  }
  const diamond = [0, -8, 8, 0, 0, 8, -8, 0];
  const ctx = canvas.getContext('2d');
  const plane = [0, -22, 14, 15, 0, 10, -14, 15],
    ship = [-8, -30, 8, -23, 8, 28, -8, 28];
  const tank = [-7, -6, 7, -6, 7, 6, -7, 6],
    friend = [0, -6, 6, 5, -6, 5],
    foe = [0, -5, 5, 0, 0, 5, -5, 0];
  return function draw(game, waypoint) {
    ctx.drawImage(map, 0, 0);
    const p = game.player,
      x = clamp(X(p.x), 20, 520),
      y = clamp(Y(p.z), 20, 424);
    if (p.departed && needsResupply(p)) {
      ctx.beginPath();
      ctx.ellipse(
        X(HOME.x),
        Y(HOME.z),
        ((HOME.radius / MAP_SCALE) * 540) / 760,
        ((HOME.radius / MAP_SCALE) * 444) / 626,
        0,
        0,
        2 * Math.PI,
      );
      ctx.strokeStyle = '#84ffe487';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (waypoint.type === 'home' || waypoint.type === 'summit') {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(X(waypoint.x), Y(waypoint.z));
      ctx.strokeStyle = waypoint.type === 'home' ? mint : gold;
      ctx.lineWidth = 3;
      ctx.setLineDash([9, 7]);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    for (const list of [game.enemies, game.allies])
      for (const u of list) {
        if (!u.alive) continue;
        const ally = list === game.allies,
          ex = X(u.x),
          ey = Y(u.z);
        polygon(ctx, ex, ey, u.kind === 'tank' ? tank : ally ? friend : foe, ally ? cyan : red, ink);
        if (u.airCharge > 0 || u.burstUntil > game.time) {
          ctx.beginPath();
          if (u.airCharge > 0) ctx.rect(ex - 13, ey - 13, 26, 26);
          else ctx.arc(ex, ey, 10, 0, 2 * Math.PI);
          ctx.strokeStyle = u.airCharge > 0 ? red : gold;
          ctx.lineWidth = 3;
          ctx.stroke();
        }
      }
    polygon(ctx, X(SUMMIT.x), Y(SUMMIT.z), diamond, ink, gold);
    polygon(ctx, X(HOME.x), Y(HOME.z), ship, ice, ink);
    polygon(ctx, x, y, plane, ice, ink, p.yaw);
  };
}
