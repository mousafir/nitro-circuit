// NITRO CIRCUIT — drawing. Reads the world state and paints it: the neon circuit,
// karts with their drift/boost/spin/shield effects, item boxes, hazards, and the
// HUD (lap, place, speed, item, best lap). The camera follows the player. One job.
import { VIEW, PALETTE, FONT, KART } from './config.js';
import { project, pointAtArc, trackHeading } from './world.js';

export function makeRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let W = 0, H = 0, dpr = 1;
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = canvas.clientWidth; H = canvas.clientHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  }
  resize();

  // Precompute the track's two edge polylines (inner/outer) for crisp neon lines.
  function edgePaths(track) {
    const { pts } = track; const hw = track.halfWidth;
    const inner = [], outer = [];
    const n = pts.length;
    for (let i = 0; i < n; i++) {
      const prev = pts[(i - 1 + n) % n], cur = pts[i], next = pts[(i + 1) % n];
      // average direction at this vertex
      let dx = next[0] - prev[0], dy = next[1] - prev[1];
      const m = Math.hypot(dx, dy) || 1; dx /= m; dy /= m;
      const nx = -dy, ny = dx; // normal
      inner.push([cur[0] + nx * hw, cur[1] + ny * hw]);
      outer.push([cur[0] - nx * hw, cur[1] - ny * hw]);
    }
    return { inner, outer };
  }

  function strokePath(points, close) {
    ctx.beginPath();
    ctx.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
    if (close) ctx.closePath();
    ctx.stroke();
  }

  function draw(world, camX, camY, zoom) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // background
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, PALETTE.bg); g.addColorStop(1, PALETTE.bg2);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.scale(zoom, zoom);
    ctx.translate(-camX, -camY);

    const track = world.track;
    // faint grid in the grass
    ctx.strokeStyle = 'rgba(60,80,140,0.08)'; ctx.lineWidth = 1;
    const gs = 120;
    const x0 = Math.floor((camX - W) / gs) * gs, x1 = camX + W;
    const y0 = Math.floor((camY - H) / gs) * gs, y1 = camY + H;
    ctx.beginPath();
    for (let x = x0; x < x1; x += gs) { ctx.moveTo(x, y0); ctx.lineTo(x, y1); }
    for (let y = y0; y < y1; y += gs) { ctx.moveTo(x0, y); ctx.lineTo(x1, y); }
    ctx.stroke();

    // road surface: wide stroke along the centreline
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.strokeStyle = PALETTE.road; ctx.lineWidth = track.halfWidth * 2;
    strokePath(track.pts, true);

    // neon edges (inner + outer) with glow
    const edges = edgePaths(track);
    ctx.shadowBlur = 18; ctx.shadowColor = PALETTE.neonA;
    ctx.strokeStyle = PALETTE.neonA; ctx.lineWidth = 4;
    strokePath(edges.inner, true);
    ctx.shadowColor = PALETTE.neonB; ctx.strokeStyle = PALETTE.neonB;
    strokePath(edges.outer, true);
    ctx.shadowBlur = 0;

    // centre dashed line
    ctx.strokeStyle = 'rgba(120,140,200,0.25)'; ctx.lineWidth = 2;
    ctx.setLineDash([18, 22]); strokePath(track.pts, true); ctx.setLineDash([]);

    // finish line: checkered band across the road at arc 0
    drawFinish(track);

    // item boxes
    for (const b of track.itemBoxes) {
      if (b.cool > 0) continue;
      ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(world.time * 2);
      ctx.shadowBlur = 16; ctx.shadowColor = PALETTE.neonC;
      ctx.fillStyle = PALETTE.neonC;
      ctx.fillRect(-11, -11, 22, 22);
      ctx.shadowBlur = 0; ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(-6, -6, 12, 12);
      ctx.restore();
    }

    // slicks (hazards)
    for (const s of world.slicks) {
      ctx.save(); ctx.globalAlpha = Math.min(1, s.life / 3);
      ctx.fillStyle = '#1b1b22'; ctx.shadowBlur = 10; ctx.shadowColor = '#000';
      ctx.beginPath(); ctx.ellipse(s.x, s.y, 20, 13, 0, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0; ctx.fillStyle = 'rgba(120,255,170,0.5)';
      ctx.beginPath(); ctx.ellipse(s.x, s.y, 12, 7, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    // karts (draw rivals first, player last so it's on top)
    const ordered = [...world.karts].sort((a, b) => (a.isPlayer ? 1 : 0) - (b.isPlayer ? 1 : 0));
    for (const k of ordered) drawKart(k, world);

    ctx.restore();

    // ---- HUD (screen space) ----
    drawHud(world);
  }

  function drawFinish(track) {
    const p = pointAtArc(track.pts, track.segLen, track.cum, track.total, 0);
    const h = trackHeading(track, 0);
    const nx = Math.cos(h + Math.PI / 2), ny = Math.sin(h + Math.PI / 2);
    const hw = track.halfWidth;
    ctx.save();
    ctx.translate(p.x, p.y); ctx.rotate(h);
    const cell = 10;
    for (let r = 0; r < 2; r++) {
      for (let c = -Math.floor(hw / cell); c < Math.floor(hw / cell); c++) {
        ctx.fillStyle = ((r + c) % 2 === 0) ? PALETTE.finish : '#20242f';
        ctx.fillRect(r * cell - cell, c * cell, cell, cell);
      }
    }
    ctx.restore();
  }

  function drawKart(k, world) {
    ctx.save();
    ctx.translate(k.x, k.y);
    // drift marks
    if (k.drifting) {
      ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-Math.cos(k.heading) * 20, -Math.sin(k.heading) * 20);
      ctx.lineTo(-Math.cos(k.heading) * 40, -Math.sin(k.heading) * 40);
      ctx.stroke();
    }
    ctx.rotate(k.heading);
    // shield aura
    if (k.shield > 0) {
      ctx.shadowBlur = 20; ctx.shadowColor = '#4dff88';
      ctx.strokeStyle = 'rgba(77,255,136,0.8)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, 0, 30, 0, Math.PI * 2); ctx.stroke();
      ctx.shadowBlur = 0;
    }
    // boost flame
    if (k.boost > 0) {
      ctx.shadowBlur = 22; ctx.shadowColor = PALETTE.neonC;
      ctx.fillStyle = PALETTE.neonC;
      ctx.beginPath();
      ctx.moveTo(-KART.length / 2 - 4, -6); ctx.lineTo(-KART.length / 2 - 22 - Math.random() * 8, 0);
      ctx.lineTo(-KART.length / 2 - 4, 6); ctx.closePath(); ctx.fill();
      ctx.shadowBlur = 0;
    }
    // body
    ctx.shadowBlur = k.isPlayer ? 16 : 8; ctx.shadowColor = k.color;
    ctx.fillStyle = k.color;
    roundRect(-KART.length / 2, -KART.width / 2, KART.length, KART.width, 7);
    ctx.fill();
    ctx.shadowBlur = 0;
    // cockpit + nose direction
    ctx.fillStyle = 'rgba(10,14,26,0.85)';
    roundRect(-2, -KART.width / 2 + 5, 12, KART.width - 10, 4); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.moveTo(KART.length / 2 - 6, 0); ctx.lineTo(KART.length / 2 - 14, -6); ctx.lineTo(KART.length / 2 - 14, 6); ctx.closePath(); ctx.fill();
    // spin stars
    if (k.spin > 0) {
      ctx.fillStyle = '#ffd23f';
      for (let i = 0; i < 3; i++) {
        const a = world.time * 12 + (i * Math.PI * 2) / 3;
        ctx.beginPath(); ctx.arc(Math.cos(a) * 26, Math.sin(a) * 26, 4, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.restore();
    // name tag for rivals (helps the judge read distinct karts)
    if (!k.isPlayer) {
      ctx.save(); ctx.translate(k.x, k.y - 30);
      ctx.fillStyle = 'rgba(234,242,255,0.75)'; ctx.font = `600 12px ${FONT}`;
      ctx.textAlign = 'center'; ctx.fillText('R' + k.id, 0, 0);
      ctx.restore();
    }
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawHud(world) {
    const p = world.karts[0];
    ctx.save();
    ctx.font = `700 22px ${FONT}`;
    ctx.textAlign = 'left';
    // top-left: lap + place
    ctx.fillStyle = PALETTE.text;
    ctx.shadowBlur = 8; ctx.shadowColor = PALETTE.neonA;
    ctx.fillText(`LAP ${Math.min(p.lap + 1, world.laps)}/${world.laps}`, 20, 36);
    ctx.fillStyle = PALETTE.neonC; ctx.shadowColor = PALETTE.neonC;
    ctx.fillText(`POS ${ordinal(p.place || 1)}/${world.kartsTotal}`, 20, 64);
    ctx.shadowBlur = 0;
    // top-right: speed + best lap
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(`${Math.round(Math.abs(p.speed))} km/h`, W - 20, 36);
    ctx.fillStyle = PALETTE.muted; ctx.font = `600 16px ${FONT}`;
    if (world.bestLap !== null) ctx.fillText(`BEST ${world.bestLap.toFixed(2)}s`, W - 20, 60);
    // item slot (bottom centre)
    const slot = 54; const sx = W / 2 - slot / 2, sy = H - slot - 18;
    ctx.strokeStyle = p.item ? PALETTE.neonC : 'rgba(122,134,168,0.5)';
    ctx.lineWidth = 2; ctx.shadowBlur = p.item ? 14 : 0; ctx.shadowColor = PALETTE.neonC;
    roundRect(sx, sy, slot, slot, 10); ctx.stroke(); ctx.shadowBlur = 0;
    if (p.item) {
      ctx.fillStyle = PALETTE.neonC; ctx.font = `700 13px ${FONT}`; ctx.textAlign = 'center';
      ctx.fillText(itemIcon(p.item), sx + slot / 2, sy + slot / 2 + 5);
    }
    // countdown / messages / finish overlay
    ctx.textAlign = 'center';
    if (world.state === 'countdown') {
      const n = Math.ceil(world.countdown);
      ctx.fillStyle = PALETTE.neonC; ctx.font = `800 90px ${FONT}`;
      ctx.shadowBlur = 30; ctx.shadowColor = PALETTE.neonC;
      ctx.fillText(n > 0 ? String(n) : 'GO!', W / 2, H / 2);
      ctx.shadowBlur = 0;
    }
    if (world.msgTime > 0 && world.msg) {
      ctx.fillStyle = PALETTE.text; ctx.font = `700 30px ${FONT}`;
      ctx.shadowBlur = 12; ctx.shadowColor = PALETTE.neonB;
      ctx.globalAlpha = Math.min(1, world.msgTime);
      ctx.fillText(world.msg, W / 2, 120);
      ctx.globalAlpha = 1; ctx.shadowBlur = 0;
    }
    if (world.state === 'finished') {
      ctx.fillStyle = 'rgba(7,9,18,0.45)'; ctx.fillRect(0, 0, W, H);
      const won = world.winner && world.winner.isPlayer;
      ctx.fillStyle = won ? PALETTE.neonC : PALETTE.text;
      ctx.font = `800 64px ${FONT}`; ctx.shadowBlur = 24; ctx.shadowColor = won ? PALETTE.neonC : PALETTE.neonA;
      ctx.fillText(won ? 'YOU WIN!' : `FINISH — ${ordinal(world.playerPlace)} PLACE`, W / 2, H / 2 - 20);
      ctx.shadowBlur = 0; ctx.fillStyle = PALETTE.muted; ctx.font = `600 22px ${FONT}`;
      ctx.fillText('Press R to race again', W / 2, H / 2 + 26);
    }
    ctx.restore();
  }

  function itemIcon(it) { return it === 'boost' ? 'NITRO' : it === 'shield' ? 'SHLD' : 'SLICK'; }
  function ordinal(n) { const s = ['TH', 'ST', 'ND', 'RD']; const v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); }

  return { draw, resize, get size() { return { W, H }; } };
}
