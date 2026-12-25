// Static layer. All coordinates use the same 1440 × 810 reference plane as the simulation.
const Terrain = (() => {
  const pt = (x, y) => ({x, y});
  const mix = (a, b, k) => pt(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k);
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const shift = (p, n, amount) => pt(p.x + n.x * amount, p.y + n.y * amount);
  const slate = l => `rgb(${Math.round(l * .65)},${Math.round(l * .91 + 2)},${Math.round(l * 1.16 + 6)})`;

  function draw(ctx, map) {
    let state = (map.seed ^ 0x4a791e55) >>> 0;
    function random() {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      return state / 4294967296;
    }
    function path(points, closed = true) {
      ctx.beginPath();
      ctx.moveTo(points[0].x, points[0].y);
      for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
      if (closed) ctx.closePath();
    }
    function paint(points, fill, ink = null, width = .8) {
      path(points, !!fill);
      if (fill) {
        ctx.fillStyle = fill;
        ctx.fill();
      }
      if (ink) {
        ctx.strokeStyle = ink;
        ctx.lineWidth = width;
        ctx.stroke();
      }
    }
    function line(a, b, ink, width) {
      paint([a, b], null, ink, width);
    }
    function light(p, r, color) {
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
      g.addColorStop(0, color);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(p.x - r, p.y - r, r * 2, r * 2);
    }
    function ramp(a, b, stops) {
      const g = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
      for (const [at, color] of stops) g.addColorStop(at, color);
      return g;
    }

    function floor() {
      ctx.fillStyle = '#08151f';
      ctx.fillRect(-400, -300, 2240, 1410);
      light(pt(652, 332), 870, '#274353');
      light(pt(376, 514), 420, '#0e798329');
      light(pt(1142, 395), 430, '#28305269');
      // A pair of triangles per cell gives three continuous families of grid lines.
      const dx = 128, dy = Math.sqrt(3) * dx / 2;
      for (let j = -4; j < 4; j++) {
        for (let i = -6; i < 7; i++) {
          const x = 720 + dx * (i + (j & 1) / 2), y = 405 + j * dy;
          for (const side of [-1, 1]) {
            const p = pt(x, y), a = pt(x + dx * side / 2, y + dy), b = pt(x + dx * side, y);
            paint([p, a, b], random() < .5 ? '#b5dfff06' : '#000c160a');
            line(p, a, '#03111b80', 1.2);
            line(pt(x, y + .85), pt(a.x, a.y + .85), '#a9def528', .75);
            if (side == 1) {
              line(p, b, '#05101a65', 1.4);
              line(pt(x, y + 1), pt(b.x, y + 1), '#bddfff20', .7);
            }
          }
          if (random() < .38) {
            line(pt(x - 3, y), pt(x + 3, y), '#c1e7ff52', .9);
            line(pt(x, y - 3), pt(x, y + 3), '#c1e7ff52', .9);
          }
        }
      }
      for (let i = 0; i < 620; i++) {
        ctx.fillStyle = i % 3 ? '#7fe9f224' : '#ffffff1f';
        ctx.fillRect(62 + random() * 1316, 78 + random() * 654, .4 + random(), .4 + random());
      }
      for (const [x, y] of [[362, 138], [1050, 138], [426, 662], [986, 662], [170, 298], [1238, 512]]) {
        for (let k = 0; k < 4; k++) {
          const a = x + k * 8;
          line(pt(a, y), pt(a + 4, y - 6), '#99b8ce5c', 3);
        }
      }
      for (const x of [146, 1294]) {
        const sign = x < 720 ? -1 : 1;
        for (let k = 0; k < 11; k++) {
          line(pt(x, 355 + k * 10), pt(x + (k % 5 ? 4 : 10) * sign, 355 + k * 10), '#99b8ce5c', 1.25);
        }
      }
    }

    // A broken, glowing fault encircles the playable area. Adjacent rings share
    // the same vertices so their bevels meet even on the longest diagonal cuts.
    function rim() {
      const samples = [];
      const corners = [pt(65, 82), pt(1375, 82), pt(1375, 728), pt(65, 728)];
      for (let k = 0; k < 4; k++) {
        const a = corners[k], b = corners[(k + 1) % 4];
        const n = Math.round(distance(a, b) / 48);
        for (let i = 0; i < n; i++) {
          const p = mix(a, b, (i + (i ? random() * .85 - .425 : 0)) / n);
          const outward = pt(k % 2 || !i ? Math.sign(p.x - 720) : 0,
            !(k % 2) || !i ? Math.sign(p.y - 405) : 0);
          const tangent = pt(Math.sign(b.x-a.x),Math.sign(b.y-a.y));
          samples.push({p, outward, tangent, depth: random() * 42 + 2, skew: i ? random() - .5 : 0});
        }
      }
      function ring(offset, variation, scale = 1) {
        return samples.map(({p, outward, tangent, depth, skew}) => {
          const d = offset + scale * depth + random() * variation;
          return shift(shift(p, outward, d), tangent, Math.min(d * .45, 27) * skew);
        });
      }
      function band(near, far, color, contrast, outline) {
        for (let i = 0; i < near.length; i++) {
          const j = (i + 1) % near.length;
          const a = near[i], b = near[j], c = far[j], d = far[i];
          paint([a, b, c, d], color, color, .7);
          const l = random();
          const ink = l < .45 ? `rgba(0,5,14,${l * contrast})` : `rgba(158,205,244,${(l - .45) * contrast * .3})`;
          paint(random() < .5 ? [a, b, d] : [b, c, d], ink);
          line(c,d,outline,.75);
        }
      }
      const boundary = ring(.6, 3, .05), rock = ring(3, 4, .68), cliff = ring(10, 5, .87);
      const fissure = ring(15, 7), lip = ring(25, 14), outer = ring(41, 10);
      const far = ring(83, 38), edge = ring(164, 62), bleed = ring(530, 30);
      band(edge, bleed, '#07131f', .25, '#1d3042');
      band(far, edge, '#0e2131', .55, '#263948');
      band(outer, far, '#132637', .9, '#3c5263');
      band(lip, outer, '#013441', 1.35, '#367e89');
      band(fissure, lip, '#008186', 1.75, '#37cad2');
      band(cliff, fissure, '#024e5a', 1.7, '#16b8c0');
      band(rock, cliff, '#032132', 1, '#227580');
      band(boundary, rock, '#0c1b2a', .95, '#385063');
      ctx.save();
      ctx.shadowBlur = 20;
      ctx.shadowColor = '#00eacc';
      paint([...fissure, fissure[0]], null, '#58ffe4ce', 1.5);
      paint([...lip, lip[0]], null, '#3cede3a0', .9);
      ctx.restore();
      for (let i = 0; i < fissure.length; i++) {
        const j = (i + 1) % fissure.length;
        if (i % 2) light(fissure[i], 38 + random() * 68, '#04e3ef47');
        if (random() > .66) {
          const shard = mix(outer[j],rock[i],.58);
          paint([outer[j], outer[i], shard], '#03212dce', '#28828970');
          paint([outer[j], lip[j], shard], '#006570aa');
        }
      }
    }

    function mirror(a, b, c, d, n) {
      const mid = mix(a, b, .5), len = distance(a, b);
      const gold = ramp(a, b, [[0, '#4b321c'], [.23, '#9a641e'], [.52, '#493b29'], [.8, '#96632b'], [1, '#49301a']]);
      paint([a,b,c,d], gold, '#c49954', 1);
      const start = mix(a, b, .04), end = mix(a, b, .96);
      for (let i=1;i<=7;i++) light(mix(start,end,i/8), Math.min(72,len/4), '#ff9e0b18');
      ctx.save();
      ctx.shadowColor = '#ffab1c';
      ctx.shadowBlur = 13;
      line(start, end, '#ffaf2e', 4);
      line(start, end, '#ffedb1', 2.2);
      line(mix(a, b, .25), mix(a, b, .73), '#fffbdc', 1.35);
      line(d, c, '#ffd782a8', 1);
      const center = mix(mid, mix(c, d, .5), .63);
      ctx.translate(center.x, center.y);
      ctx.rotate(Math.atan2(b.y - a.y, b.x - a.x) + (b.x < a.x ? Math.PI : 0));
      for (const x of [-7, 1]) {
        paint([pt(x - 1,-4.5), pt(x + 4,0), pt(x - 1,4.5)], null, '#fff6cf', 2.6);
      }
      for (const side of [-1, 1]) {
        const x = len * .36 * side;
        line(pt(x,-2.5), pt(x,2.5), '#ffdf89aa', 1.4);
      }
      ctx.restore();
    }

    function wall({points, mirror: reflective}) {
      const count = points.length;
      const normals = points.map((a, i) => {
        const b = points[(i + 1) % count], length = distance(a, b);
        return pt((b.y - a.y) / length, (a.x - b.x) / length);
      });
      const tilt = normals[reflective] || pt(0,1);
      // A common tilted inset keeps short bevels intact at the side of each mirror.
      const top = points.map((p, i) => {
        const j = (i + count - 1) % count, a = normals[j], b = normals[i];
        const k = 13 / (1 + a.x * b.x + a.y * b.y);
        return shift(pt(p.x - (a.x+b.x)*k, p.y - (a.y+b.y)*k), tilt, -5);
      });
      ctx.save();
      ctx.shadowColor = '#000713ef';
      ctx.shadowOffsetY = 11;
      ctx.shadowBlur = 22;
      paint(points, '#040b15', '#07101bd1', 4);
      ctx.shadowBlur = 7;
      ctx.shadowOffsetY = 5;
      paint(points, '#060f19');
      ctx.restore();
      for (let i = 0; i < count; i++) {
        const j = (i + 1) % count, n = normals[i];
        const a = points[i], b = points[j], c = top[j], d = top[i];
        if (reflective === i) {
          mirror(a,b,c,d,n);
        } else {
          const l = 20 - 8 * n.x - 4 * n.y + 7 * random();
          const g = ramp(mix(a,b,.5), mix(d,c,.5), [[0, slate(l * .44)], [.78, slate(l)], [1, slate(l * 1.33)]]);
          paint([a,b,c,d], g, '#060e17bd', 1);
          line(a, d, '#7c9bb338', .8);
          paint([a, c, d], '#7c9bb30b');
        }
      }
      // A displaced ridge subdivides the top into broad, flat shaded facets.
      const center = pt(top.reduce((v,p) => v + p.x, 0) / count, top.reduce((v,p) => v + p.y, 0) / count);
      const longest = top.reduce((u, v) => distance(center,u) > distance(center,v) ? u : v);
      const peak = mix(center, longest, .4 + random() * .2);
      const trough = mix(center, longest, -.24 - random() * .23);
      const ridge = top.map(p => distance(p, peak) < distance(p, trough) ? peak : trough);
      paint(top, '#1a2d40');
      for (let i = 0; i < count; i++) {
        const j = (i + 1) % count, n = normals[i];
        const l = 48 - 12 * n.x - 8 * n.y + 20 * random();
        paint([top[i], top[j], ridge[i]], slate(l), '#aec8e329', .9);
        if (ridge[i] !== ridge[j]) {
          paint([top[j], ridge[i], ridge[j]], slate(l * (.6 + .68 * random())), '#aec8e324', .85);
        }
        line(top[i], top[j], n.x + n.y < .2 ? '#c5def76b' : '#7a94ac55', 1.1);
      }
      const glowIndex = reflective;
      if (glowIndex >= 0) light(mix(points[glowIndex], points[(glowIndex + 1) % count], .5), 76, '#ffc35019');
    }

    function grain() {
      const tile = document.createElement('canvas');
      tile.width = tile.height = 192;
      const g = tile.getContext('2d');
      const noise = g.createImageData(tile.width, tile.height);
      for (let i = 0; i < noise.data.length; i += 4) {
        noise.data[i] = noise.data[i+1] = noise.data[i+2] = random() < .5 ? 255 : 0;
        noise.data[i+3] = random() * 10;
      }
      g.putImageData(noise, 0, 0);
      ctx.fillStyle = ctx.createPattern(tile, 'repeat');
      ctx.fillRect(-400,-300,2240,1410);
    }
    ctx.save();
    ctx.lineJoin = 'round';
    floor();
    rim();
    for (const obstacle of map.walls) wall(obstacle);
    grain();
    ctx.restore();
  }
  return {draw};
})();
