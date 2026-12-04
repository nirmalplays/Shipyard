// SkSL sources for the cosmetics engine (Skia runtime shaders). Plain strings only: nothing here touches Skia, so the
// module is safe to import before CanvasKit has loaded on the web. Compiled lazily in FxImpl.
//
// Shared uniforms (every shader declares all of them, unused ones are fine):
//   res  canvas size in px · t  seconds · c1 c2 c3  colours (0..1 rgb) · r0  avatar edge (decorations, 0..1 of half-size)
//   sq   corner radius ratio for square avatars (0 = circle)
// Backgrounds (plates, banners) return opaque colour. Decorations, effects and text fills return premultiplied alpha.

const HEAD = `
uniform float2 res;
uniform float t;
uniform float3 c1;
uniform float3 c2;
uniform float3 c3;
uniform float r0;
uniform float sq;

float hash(float2 p) { p = fract(p * float2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float2 hash2(float2 p) { float h = hash(p); return float2(h, hash(p + h + 17.17)); }
float noise(float2 p) {
  float2 i = floor(p); float2 f = fract(p);
  float a = hash(i); float b = hash(i + float2(1.0, 0.0)); float c = hash(i + float2(0.0, 1.0)); float d = hash(i + float2(1.0, 1.0));
  float2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
float fbm(float2 p) {
  float v = 0.0; float a = 0.5;
  for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + float2(1.7, 9.2); a *= 0.5; }
  return v;
}
float3 iri(float x) { return 0.5 + 0.5 * cos(6.28318 * (x + float3(0.0, 0.33, 0.67))); }
`;

// ---------------------------------------------------------------- backgrounds: nameplates + profile banners
const BG: Record<string, string> = {
  aurora: `
half4 main(float2 xy) {
  float2 uv = xy / res; float x = xy.x / max(res.y, 1.0);
  float3 col = mix(c3 * 0.55, c3 * 0.12, uv.y);
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    float n = fbm(float2(x * 0.55 + fi * 3.1, t * 0.12 + fi * 1.7));
    float centre = 0.25 + 0.5 * n + fi * 0.08 - 0.08;
    float band = smoothstep(0.32, 0.0, abs(uv.y - centre));
    float3 cc = i == 0 ? c1 : (i == 1 ? c2 : mix(c1, c2, 0.5));
    col += cc * band * (0.45 + 0.35 * sin(x * 2.3 + t * 0.6 + fi * 2.0));
  }
  float stars = step(0.996, hash(floor(xy / 2.0))) * (0.5 + 0.5 * sin(t * 3.0 + hash(floor(xy / 2.0)) * 40.0));
  col += stars * (1.0 - uv.y) * 0.8;
  return half4(col, 1.0);
}`,
  holo: `
half4 main(float2 xy) {
  float2 uv = xy / res; float asp = res.x / max(res.y, 1.0);
  float a = uv.x * 0.9 * asp * 0.25 + uv.y * 0.6 + 0.12 * sin(uv.y * 5.0 + uv.x * 3.0 + t * 0.9) + t * 0.07;
  float3 col = iri(a);
  col = mix(col, mix(c1, c2, uv.x), 0.42);
  float s = fract(uv.x * 0.45 - uv.y * 0.25 - t * 0.13);
  col += smoothstep(0.06, 0.0, abs(s - 0.5)) * 0.55;
  col += (hash(floor(xy / 1.5) + floor(t * 10.0)) - 0.5) * 0.05;
  return half4(col, 1.0);
}`,
  synth: `
half4 main(float2 xy) {
  float2 uv = xy / res; float asp = res.x / max(res.y, 1.0);
  float h = 0.58;
  float3 col;
  if (uv.y < h) {
    col = mix(c1 * 0.55, c2, pow(uv.y / h, 1.4));
    float2 sp = float2((uv.x - 0.5) * asp, uv.y - h + 0.02);
    float d = length(sp / float2(1.0, 1.0));
    float sun = smoothstep(0.42, 0.40, d);
    float stripes = step(0.45, fract(uv.y * 22.0 - t * 0.6)) + step(uv.y, h - 0.28);
    col = mix(col, mix(float3(1.0, 0.85, 0.35), c2 * 1.2, (h - uv.y) * 1.6), sun * clamp(stripes, 0.0, 1.0));
    col += c2 * smoothstep(0.75, 0.40, d) * 0.25;
  } else {
    float z = 1.0 / max(uv.y - h, 0.002);
    float gx = abs(fract((uv.x - 0.5) * asp * z * 0.35) - 0.5);
    float gz = abs(fract(z * 0.12 + t * 0.55) - 0.5);
    float w = 0.04 * z * (uv.y - h) + 0.01;
    float line = max(smoothstep(w * 1.6, 0.0, gx), smoothstep(w * 2.5, 0.0, gz));
    float fade = smoothstep(0.0, 0.25, uv.y - h);
    col = mix(c3 * 0.12, c3 * 0.05, uv.y);
    col += c2 * line * fade * 1.1;
    col += c2 * smoothstep(0.08, 0.0, uv.y - h) * 0.6;
  }
  return half4(col, 1.0);
}`,
  ember: `
half4 main(float2 xy) {
  float2 uv = xy / res; float asp = res.x / max(res.y, 1.0);
  float yb = 1.0 - uv.y;
  float2 p = float2(uv.x * asp * 1.4, yb * 1.6);
  float n = fbm(p * 1.6 + float2(0.0, -t * 1.3)) + 0.5 * fbm(p * 3.2 + float2(t * 0.3, -t * 2.1));
  float i = clamp(n * 1.35 - yb * 1.15 + 0.1, 0.0, 1.0);
  float3 col = mix(c3 * 0.10, c3, smoothstep(0.0, 0.35, i));
  col = mix(col, c2, smoothstep(0.30, 0.65, i));
  col = mix(col, c1, smoothstep(0.62, 0.95, i));
  float2 g = floor(float2(xy.x / 9.0, xy.y / 9.0 + t * 6.0));
  float sp = step(0.985, hash(g)) * smoothstep(0.2, 1.0, yb);
  col += c1 * sp * 0.9;
  return half4(col, 1.0);
}`,
  space: `
half4 main(float2 xy) {
  float2 uv = xy / res; float asp = res.x / max(res.y, 1.0);
  float3 col = mix(c3 * 0.20, c3 * 0.04, uv.y);
  float2 p = float2(uv.x * asp, uv.y) * 1.6;
  float n = fbm(p + float2(t * 0.025, 0.0));
  float m = fbm(p * 1.7 - float2(0.0, t * 0.02) + 4.0);
  col += mix(c1, c2, m) * smoothstep(0.42, 0.85, n) * 0.75;
  for (int L = 0; L < 2; L++) {
    float s = L == 0 ? 14.0 : 7.0;
    float2 q = xy + float2(t * (L == 0 ? 3.0 : 7.0), 0.0);
    float2 g = floor(q / s);
    float r = hash(g + float(L) * 11.0);
    if (r > 0.86) {
      float2 pos = (g + 0.2 + 0.6 * hash2(g)) * s;
      float d = length(q - pos);
      float tw = 0.55 + 0.45 * sin(t * (1.5 + r * 3.0) + r * 50.0);
      col += smoothstep(L == 0 ? 1.6 : 1.0, 0.0, d) * tw * (L == 0 ? 1.0 : 0.6);
    }
  }
  return half4(col, 1.0);
}`,
  chrome: `
half4 main(float2 xy) {
  float2 uv = xy / res; float asp = res.x / max(res.y, 1.0);
  float2 p = float2(uv.x * asp, uv.y) * 2.6;
  float v = sin(p.x * 1.3 + sin(p.y * 2.2 + t * 0.7) * 1.6 + t * 0.45);
  v += 0.5 * sin(p.y * 3.1 - p.x * 0.7 + t * 0.9);
  v = 0.5 + 0.25 * v;
  float3 col = mix(float3(0.06), float3(0.97), smoothstep(0.1, 0.95, v));
  col = mix(col, col * (c1 * 1.25 + 0.15), 0.45);
  col += pow(clamp(v, 0.0, 1.0), 10.0) * 0.9;
  col = mix(col, c2 * 0.25, smoothstep(0.35, 0.0, v) * 0.6);
  return half4(col, 1.0);
}`,
  circuit: `
half4 main(float2 xy) {
  float2 uv = xy / res;
  float3 col = mix(c3 * 0.22, c3 * 0.08, uv.y);
  float s = 16.0;
  float2 g = floor(xy / s); float2 f = fract(xy / s);
  float h = hash(g);
  float lineH = step(0.5, h) * smoothstep(0.09, 0.0, abs(f.y - 0.5));
  float lineV = step(h, 0.5) * step(0.25, fract(h * 7.0)) * smoothstep(0.09, 0.0, abs(f.x - 0.5));
  float pad = smoothstep(0.22, 0.12, length(f - 0.5)) * step(0.8, fract(h * 13.0));
  float trace = max(max(lineH, lineV), pad);
  col += c2 * trace * 0.35;
  float row = floor(xy.y / s);
  float px = fract(t * (0.12 + hash(float2(row, 3.0)) * 0.2) + hash(float2(row, 9.0)));
  float pulse = exp(-abs(uv.x - px) * 28.0) * lineH;
  col += c1 * pulse * 1.6;
  float colm = floor(xy.x / s);
  float py = fract(t * (0.10 + hash(float2(colm, 5.0)) * 0.2) + hash(float2(colm, 1.0)));
  col += c1 * exp(-abs(uv.y - py) * 18.0) * lineV * 1.3;
  return half4(col, 1.0);
}`,
  rain: `
half4 main(float2 xy) {
  float2 uv = xy / res;
  float3 col = c3 * 0.10;
  float cw = 9.0; float ch = 11.0;
  float colm = floor(xy.x / cw);
  float sp = 0.35 + hash(float2(colm, 1.0)) * 0.9;
  float head = fract(t * sp * 0.35 + hash(float2(colm, 7.0))) * (1.0 + 0.8) - 0.4;
  float y = uv.y;
  float trail = head - y;
  float b = trail > 0.0 ? exp(-trail * 5.0) : 0.0;
  float2 cell = float2(colm, floor(xy.y / ch));
  float2 f = fract(xy / float2(cw, ch));
  float glyph = step(0.35, hash(cell + floor(t * 6.0 + hash(cell) * 10.0))) * step(0.15, f.x) * step(f.x, 0.8) * step(0.15, f.y) * step(f.y, 0.85);
  col += mix(c2, c1, smoothstep(0.0, 0.06, -trail + 0.06)) * b * glyph * 1.3;
  col += c1 * smoothstep(0.04, 0.0, abs(trail)) * glyph;
  return half4(col, 1.0);
}`,
  ocean: `
half4 main(float2 xy) {
  float2 uv = xy / res; float asp = res.x / max(res.y, 1.0);
  float2 p = float2(uv.x * asp, uv.y) * 5.0;
  float c = 0.0;
  float2 q = p;
  for (int i = 0; i < 4; i++) {
    float fi = float(i) + 1.0;
    q = p + float2(cos(t * 0.35 / fi - q.x) + sin(t * 0.4 + q.y), sin(t * 0.3 / fi - q.y) + cos(t * 0.45 + q.x));
    c += 1.0 / length(float2(p.x / (sin(q.x + t * 0.4) / 0.015), p.y / (cos(q.y + t * 0.4) / 0.015)));
  }
  c = 1.3 - pow(c / 4.0, 1.4);
  float k = pow(abs(c), 7.0);
  float3 col = mix(c3, c2, uv.y * 0.7 + 0.15);
  col += c1 * clamp(k, 0.0, 1.0) * 0.9;
  return half4(col, 1.0);
}`,
  sakura: `
half4 main(float2 xy) {
  float2 uv = xy / res;
  float3 col = mix(c1, c2, uv.y * 0.8 + 0.1 * sin(uv.x * 3.0 + t * 0.4));
  float s = 26.0;
  float2 q = xy + float2(-t * 14.0, t * 18.0);
  float2 g = floor(q / s); float2 f = fract(q / s) - 0.5;
  float h = hash(g);
  if (h > 0.45) {
    float2 off = (hash2(g) - 0.5) * 0.5;
    float2 d = f - off;
    float an = t * (1.0 + h * 2.0) + h * 6.28;
    float2 r = float2(d.x * cos(an) - d.y * sin(an), d.x * sin(an) + d.y * cos(an));
    float petal = smoothstep(0.03, 0.0, length(r / float2(0.16, 0.08)) - 1.0 + 0.0) ;
    petal = smoothstep(1.0, 0.7, length(r / float2(0.17, 0.09)));
    col = mix(col, c3, petal * 0.9);
  }
  return half4(col, 1.0);
}`,
};

// ---------------------------------------------------------------- avatar decorations (transparent; ring around the avatar)
// p: offset from centre normalised to half-size. ringDist: 0 at the avatar edge, positive outside (works for round and
// rounded-square avatars). an: angle.
const DECO_HEAD = `
float edge(float2 p) {
  if (sq <= 0.0) return length(p) - r0;
  float rad = r0 * sq;
  float2 q = abs(p) - float2(r0) + rad;
  return length(max(q, float2(0.0))) + min(max(q.x, q.y), 0.0) - rad;
}
`;
const DECO: Record<string, string> = {
  neon: `
half4 main(float2 xy) {
  float2 p = (xy - res * 0.5) / (res.x * 0.5);
  float e = edge(p); float an = atan(p.y, p.x);
  float d = abs(e - 0.045);
  float pulse = 0.8 + 0.2 * sin(t * 3.0);
  float g = exp(-d * 90.0) + 0.45 * exp(-d * 18.0) * pulse;
  float3 col = mix(c1, c2, 0.5 + 0.5 * sin(an * 2.0 + t * 1.6));
  float a = clamp(g, 0.0, 1.0) * step(-0.02, e);
  return half4(col * a, a);
}`,
  flame: `
half4 main(float2 xy) {
  float2 p = (xy - res * 0.5) / (res.x * 0.5);
  float e = edge(p); float an = atan(p.y, p.x);
  float2 dir = float2(cos(an), sin(an));
  float n = fbm(dir * 2.6 + float2(e * 7.0 - t * 2.4, t * 0.6));
  float n2 = fbm(dir * 5.5 + float2(-t * 3.1, e * 9.0));
  float h = 0.07 + 0.17 * n * n2 * 2.2 + 0.05 * (0.5 - p.y) ;
  float k = e / max(h, 0.01);
  float i = clamp(1.0 - k, 0.0, 1.0) * step(-0.015, e);
  float3 col = mix(c3, c2, smoothstep(0.0, 0.55, i));
  col = mix(col, c1, smoothstep(0.5, 0.95, i));
  float a = smoothstep(0.0, 0.25, i);
  return half4(col * a, a);
}`,
  holo: `
half4 main(float2 xy) {
  float2 p = (xy - res * 0.5) / (res.x * 0.5);
  float e = edge(p); float an = atan(p.y, p.x);
  float band = smoothstep(0.0, 0.012, e) * smoothstep(0.085, 0.07, e);
  float3 col = iri(an / 6.28318 + t * 0.12 + e * 3.0);
  col = mix(col, mix(c1, c2, 0.5 + 0.5 * sin(an + t)), 0.3);
  float glint = smoothstep(0.25, 0.0, abs(fract(an / 6.28318 - t * 0.18) - 0.5) - 0.2);
  col += glint * 0.8;
  float2 g = floor(float2((an + 3.1416) * 9.0, e * 60.0));
  float sp = step(0.93, hash(g)) * (0.5 + 0.5 * sin(t * 6.0 + hash(g) * 30.0)) * smoothstep(0.16, 0.06, e) * step(0.0, e);
  float a = clamp(band + sp, 0.0, 1.0);
  return half4((col + sp) * a, a);
}`,
  orbit: `
half4 main(float2 xy) {
  float2 p = (xy - res * 0.5) / (res.x * 0.5);
  float e = edge(p); float an = atan(p.y, p.x);
  float ro = 0.06;
  float ring = exp(-abs(e - ro) * 140.0) * 0.55;
  float glow = 0.0; float3 col = c3 * ring;
  for (int k = 0; k < 3; k++) {
    float fk = float(k);
    float head = t * (0.9 + fk * 0.25) + fk * 2.094;
    float da = mod(head - an, 6.28318);
    float trail = exp(-da * 2.6) * exp(-abs(e - ro) * 120.0);
    float dt = exp(-(da * da * 60.0 + (e - ro) * (e - ro) * 3000.0));
    float3 kc = k == 0 ? c1 : (k == 1 ? c2 : mix(c1, c2, 0.5));
    col += kc * (trail * 0.9 + dt * 1.6);
    glow += trail * 0.9 + dt * 1.6;
  }
  float a = clamp(ring + glow, 0.0, 1.0) * step(-0.01, e);
  return half4(col * step(-0.01, e), a);
}`,
  lightning: `
half4 main(float2 xy) {
  float2 p = (xy - res * 0.5) / (res.x * 0.5);
  float e = edge(p); float an = atan(p.y, p.x);
  float2 dir = float2(cos(an), sin(an));
  float tick = floor(t * 9.0);
  float base = exp(-abs(e - 0.03) * 120.0) * 0.6;
  float arc = 0.0;
  for (int i = 0; i < 2; i++) {
    float fi = float(i);
    float off = 0.05 + 0.07 * (fbm(dir * 3.5 + tick * 1.37 + fi * 5.0) - 0.35);
    arc += exp(-abs(e - off) * (220.0 - fi * 60.0)) * step(0.35, hash(float2(tick, fi)));
  }
  float flick = 0.75 + 0.25 * hash(float2(tick, 3.0));
  float3 col = mix(c2, c1, clamp(arc, 0.0, 1.0));
  float a = clamp((base + arc * 1.4) * flick + exp(-abs(e - 0.05) * 25.0) * 0.25, 0.0, 1.0) * step(-0.01, e);
  return half4(col * a, a);
}`,
  galaxy: `
half4 main(float2 xy) {
  float2 p = (xy - res * 0.5) / (res.x * 0.5);
  float e = edge(p); float an = atan(p.y, p.x); float r = length(p);
  float arms = 0.5 + 0.5 * sin(an * 3.0 - log(max(r, 0.01)) * 9.0 + t * 1.2);
  float band = smoothstep(-0.005, 0.03, e) * smoothstep(0.2, 0.04, e);
  float neb = fbm(float2(cos(an), sin(an)) * 3.0 + float2(e * 10.0, t * 0.2));
  float3 col = mix(c3, mix(c1, c2, neb), arms);
  float2 g = floor(float2((an + 3.1416) * 14.0, e * 80.0));
  float st = step(0.9, hash(g)) * (0.5 + 0.5 * sin(t * 4.0 + hash(g) * 40.0));
  float a = clamp(band * (0.35 + 0.65 * arms) + st * band, 0.0, 1.0);
  return half4((col + st) * a, a);
}`,
  glitch: `
half4 main(float2 xy) {
  float2 p = (xy - res * 0.5) / (res.x * 0.5);
  float an = atan(p.y, p.x);
  float blk = floor((an + 3.1416) * 4.0);
  float tick = floor(t * 7.0);
  float j = (hash(float2(blk, tick)) - 0.5) * 0.06 * step(0.6, hash(float2(tick, 2.0)));
  float2 pr = p * (1.0 + j);
  float er = edge(pr + float2(0.012, 0.0)); float eg = edge(pr); float eb = edge(pr - float2(0.012, 0.0));
  float w = 0.05;
  float r = smoothstep(0.0, 0.01, er) * smoothstep(w, w - 0.01, er);
  float g = smoothstep(0.0, 0.01, eg) * smoothstep(w, w - 0.01, eg);
  float b = smoothstep(0.0, 0.01, eb) * smoothstep(w, w - 0.01, eb);
  float scan = 0.85 + 0.15 * sin(xy.y * 1.8 + t * 20.0);
  float3 col = float3(r * c1.r + g * 0.2, g * c2.g + r * 0.1, b * c2.b + g * 0.3) * scan;
  float a = clamp(max(r, max(g, b)), 0.0, 1.0);
  return half4(col, a);
}`,
  frost: `
half4 main(float2 xy) {
  float2 p = (xy - res * 0.5) / (res.x * 0.5);
  float e = edge(p); float an = atan(p.y, p.x);
  float2 dir = float2(cos(an), sin(an));
  float spikes = pow(abs(sin(an * 11.0 + fbm(dir * 4.0) * 3.0)), 6.0);
  float h = 0.035 + 0.1 * spikes * (0.6 + 0.4 * fbm(dir * 6.0 + 2.0));
  float i = clamp(1.0 - e / h, 0.0, 1.0) * step(-0.012, e);
  float3 col = mix(c2, c1, i);
  float2 g = floor(float2((an + 3.1416) * 12.0, e * 70.0));
  float sp = step(0.94, hash(g)) * pow(0.5 + 0.5 * sin(t * 3.0 + hash(g) * 50.0), 4.0) * smoothstep(0.18, 0.02, e) * step(0.0, e);
  float a = clamp(smoothstep(0.0, 0.3, i) + sp, 0.0, 1.0);
  return half4((col + sp) * a, a);
}`,
};

// ---------------------------------------------------------------- profile effects (transparent full-card particles)
const FX: Record<string, string> = {
  snow: `
half4 main(float2 xy) {
  float a = 0.0;
  for (int L = 0; L < 3; L++) {
    float fl = float(L);
    float s = 46.0 - fl * 12.0;
    float sp = 22.0 + fl * 16.0;
    float2 q = xy + float2(sin(t * 0.6 + xy.y * 0.02 + fl) * 8.0, -t * sp);
    float2 g = floor(q / s); float2 f = fract(q / s);
    float h = hash(g + fl * 31.0);
    if (h > 0.35) {
      float2 c = 0.2 + 0.6 * hash2(g + fl);
      float rad = (1.3 + 1.8 * h) * (1.0 - fl * 0.22) / s;
      float d = length(f - c);
      a += smoothstep(rad, rad * 0.2, d) * (0.95 - fl * 0.2);
    }
  }
  a = clamp(a, 0.0, 1.0);
  return half4(c1 * a, a);
}`,
  embers: `
half4 main(float2 xy) {
  float a = 0.0; float3 col = float3(0.0);
  for (int L = 0; L < 2; L++) {
    float fl = float(L);
    float s = 38.0 - fl * 12.0;
    float2 q = xy + float2(sin(t * 1.1 + xy.y * 0.03 + fl * 2.0) * 10.0, t * (30.0 + fl * 22.0));
    float2 g = floor(q / s); float2 f = fract(q / s);
    float h = hash(g + fl * 7.0);
    if (h > 0.55) {
      float2 c = 0.2 + 0.6 * hash2(g);
      float d = length((f - c) * float2(1.0, 0.6)) * s;
      float fl2 = 0.6 + 0.4 * sin(t * 9.0 + h * 60.0);
      float v = exp(-d * 0.55) * fl2 * (1.0 - xy.y / res.y * 0.2);
      a += v; col += mix(c2, c1, h) * v;
    }
  }
  a = clamp(a, 0.0, 1.0);
  return half4(col * 1.2, a);
}`,
  fireflies: `
half4 main(float2 xy) {
  float s = 70.0;
  float a = 0.0;
  for (int dx = -1; dx <= 1; dx++) for (int dy = -1; dy <= 1; dy++) {
    float2 g = floor(xy / s) + float2(float(dx), float(dy));
    float h = hash(g);
    if (h < 0.55) continue;
    float2 c = (g + 0.5 + 0.38 * float2(sin(t * 0.6 + h * 20.0), cos(t * 0.75 + h * 13.0))) * s;
    float d = length(xy - c);
    float pulse = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(t * (1.2 + h) + h * 30.0), 2.0);
    a += (exp(-d * 0.45) + exp(-d * 0.09) * 0.25) * pulse;
  }
  a = clamp(a, 0.0, 1.0);
  return half4(mix(c2, c1, a) * a, a);
}`,
  starfall: `
half4 main(float2 xy) {
  float a = 0.0;
  float ang = 0.55;
  float2 r = float2(xy.x * cos(ang) + xy.y * sin(ang), -xy.x * sin(ang) + xy.y * cos(ang));
  float lane = 34.0;
  float li = floor(r.y / lane);
  float h = hash(float2(li, 4.0));
  float period = 3.0 + h * 4.0;
  float ph = fract(t / period + h);
  float len = res.x * 1.6;
  float head = ph * len * 1.8 - len * 0.3;
  float along = head - r.x;
  float dy = abs(fract(r.y / lane) - 0.5) * lane;
  if (h > 0.4 && along > 0.0) {
    a += exp(-along * 0.03) * exp(-dy * 1.4) * step(ph, 0.55);
    a += exp(-length(float2(along, dy)) * 0.6) * step(ph, 0.55);
  }
  float2 g = floor(xy / 9.0);
  a += step(0.992, hash(g)) * (0.4 + 0.6 * sin(t * 3.0 + hash(g) * 30.0)) * 0.6;
  a = clamp(a, 0.0, 1.0);
  return half4(mix(c2, c1, a) * a, a);
}`,
  petals: `
half4 main(float2 xy) {
  float a = 0.0; float3 col = float3(0.0);
  for (int L = 0; L < 2; L++) {
    float fl = float(L);
    float s = 54.0 - fl * 16.0;
    float2 q = xy + float2(-t * (16.0 + fl * 10.0), -t * (24.0 + fl * 14.0));
    float2 g = floor(q / s); float2 f = fract(q / s) - 0.5;
    float h = hash(g + fl * 5.0);
    if (h > 0.5) {
      float2 d = f - (hash2(g) - 0.5) * 0.4;
      float an = t * (1.2 + h * 2.0) + h * 6.28;
      float2 rr = float2(d.x * cos(an) - d.y * sin(an), d.x * sin(an) + d.y * cos(an));
      float flip = 0.4 + 0.6 * abs(sin(t * 2.0 + h * 9.0));
      float v = smoothstep(1.0, 0.75, length(rr / float2(0.17 * flip, 0.085))) * (0.9 - fl * 0.25);
      a += v; col += mix(c1, c2, h) * v;
    }
  }
  a = clamp(a, 0.0, 1.0);
  return half4(col, a);
}`,
  bubbles: `
half4 main(float2 xy) {
  float a = 0.0;
  float s = 52.0;
  float2 q = xy + float2(sin(t * 0.8 + xy.y * 0.02) * 6.0, t * 26.0);
  float2 g = floor(q / s); float2 f = fract(q / s);
  float h = hash(g);
  if (h > 0.5) {
    float2 c = 0.3 + 0.4 * hash2(g);
    float rad = (5.0 + h * 9.0) / s;
    float d = length(f - c);
    a += smoothstep(0.012, 0.0, abs(d - rad)) * 0.85;
    a += smoothstep(rad * 0.35, 0.0, length(f - c + rad * 0.45)) * 0.7;
    a += smoothstep(rad, 0.0, d) * 0.08;
  }
  a = clamp(a, 0.0, 1.0);
  return half4(mix(c2, c1, a) * a, a);
}`,
  rain: `
half4 main(float2 xy) {
  float cw = 12.0; float ch = 14.0;
  float colm = floor(xy.x / cw);
  float hc = hash(float2(colm, 2.0));
  if (hc < 0.45) return half4(0.0);
  float sp = 0.25 + hash(float2(colm, 1.0)) * 0.6;
  float head = (fract(t * sp * 0.3 + hc * 3.0) * 1.6 - 0.3) * res.y;
  float trail = head - xy.y;
  float b = trail > 0.0 ? exp(-trail / (res.y * 0.18)) : 0.0;
  float2 cell = float2(colm, floor(xy.y / ch));
  float2 f = fract(xy / float2(cw, ch));
  float glyph = step(0.3, hash(cell + floor(t * 5.0 + hash(cell) * 10.0))) * step(0.2, f.x) * step(f.x, 0.75) * step(0.2, f.y) * step(f.y, 0.8);
  float a = clamp(b * glyph * 0.85 + smoothstep(ch, 0.0, abs(trail)) * glyph, 0.0, 1.0);
  return half4(mix(c2, c1, smoothstep(ch * 2.0, 0.0, abs(trail))) * a, a);
}`,
  sparkles: `
half4 main(float2 xy) {
  float s = 44.0;
  float a = 0.0;
  float2 g = floor(xy / s); float2 f = fract(xy / s);
  float h = hash(g);
  if (h > 0.55) {
    float2 c = 0.2 + 0.6 * hash2(g);
    float2 d = (f - c) * s;
    float tw = pow(max(0.0, sin(t * (1.0 + h * 1.5) + h * 40.0)), 6.0);
    float star = exp(-abs(d.x) * 0.9) * exp(-abs(d.y) * 0.12) + exp(-abs(d.y) * 0.9) * exp(-abs(d.x) * 0.12);
    a = clamp((star + exp(-length(d) * 0.5)) * tw, 0.0, 1.0);
  }
  return half4(mix(c2, c1, a) * a, a);
}`,
  confetti: `
half4 main(float2 xy) {
  float a = 0.0; float3 col = float3(0.0);
  float s = 30.0;
  float2 q = xy + float2(sin(t * 1.3 + xy.y * 0.04) * 10.0, -t * 46.0);
  float2 g = floor(q / s); float2 f = fract(q / s) - 0.5;
  float h = hash(g);
  if (h > 0.45) {
    float2 d = f - (hash2(g) - 0.5) * 0.5;
    float an = t * (3.0 + h * 5.0) + h * 6.28;
    float2 rr = float2(d.x * cos(an) - d.y * sin(an), d.x * sin(an) + d.y * cos(an));
    float w = 0.13 * abs(sin(t * 4.0 + h * 20.0)) + 0.03;
    float v = step(abs(rr.x), w) * step(abs(rr.y), 0.07);
    float3 kc = h < 0.63 ? c1 : (h < 0.81 ? c2 : c3);
    a = v; col = kc * v;
  }
  return half4(col, a);
}`,
  hearts: `
half4 main(float2 xy) {
  float a = 0.0; float3 col = float3(0.0);
  float s = 58.0;
  float2 q = xy + float2(sin(t * 0.9 + xy.y * 0.03) * 9.0, t * 24.0);
  float2 g = floor(q / s); float2 f = fract(q / s) - 0.5;
  float h = hash(g);
  if (h > 0.6) {
    float2 p = (f - (hash2(g) - 0.5) * 0.3) * (3.2 + h * 1.5);
    p.y = -p.y + 0.25;
    float2 pp = float2(abs(p.x), p.y);
    float k = pp.y - sqrt(max(pp.x, 0.0)) * 0.7 ;
    float d = length(float2(pp.x, k * 1.2)) - 0.55;
    float v = smoothstep(0.06, -0.02, d) * (0.7 + 0.3 * sin(t * 4.0 + h * 9.0));
    a = v; col = mix(c1, c2, h) * v;
  }
  return half4(col, a);
}`,
};

// ---------------------------------------------------------------- text fills (name styles)
const TEXT: Record<string, string> = {
  sweep: `
half4 main(float2 xy) {
  float x = xy.x / max(res.x, 1.0) - t * 0.25;
  float k = 0.5 + 0.5 * sin(x * 6.28318);
  float3 col = mix(c1, c2, k);
  col = mix(col, c3, smoothstep(0.7, 1.0, 0.5 + 0.5 * sin(x * 6.28318 * 0.5 + 1.0)) * 0.6);
  return half4(col, 1.0);
}`,
  fire: `
half4 main(float2 xy) {
  float2 uv = xy / res;
  float n = fbm(float2(xy.x * 0.06, xy.y * 0.09 + t * 3.0));
  float i = clamp(n * 1.3 + (1.0 - uv.y) * 0.5 - 0.2, 0.0, 1.0);
  float3 col = mix(c3, c2, smoothstep(0.1, 0.5, i));
  col = mix(col, c1, smoothstep(0.5, 0.9, i));
  return half4(col, 1.0);
}`,
  holo: `
half4 main(float2 xy) {
  float2 uv = xy / res;
  float3 col = iri(uv.x * 0.8 + uv.y * 0.3 + t * 0.15);
  col = mix(col, mix(c1, c2, uv.x), 0.35);
  col += smoothstep(0.08, 0.0, abs(fract(uv.x * 0.5 - t * 0.2) - 0.5)) * 0.6;
  return half4(col, 1.0);
}`,
  chrome: `
half4 main(float2 xy) {
  float2 uv = xy / res;
  float v = uv.y + 0.08 * sin(uv.x * 8.0 + t * 1.5);
  float3 col = v < 0.5 ? mix(float3(0.98), c1 * 0.9 + 0.1, v * 2.0) : mix(c2 * 0.35, float3(0.85), (v - 0.5) * 2.0);
  col += smoothstep(0.06, 0.0, abs(fract(uv.x * 0.6 - t * 0.25) - 0.5)) * 0.5;
  return half4(col, 1.0);
}`,
  gold: `
half4 main(float2 xy) {
  float2 uv = xy / res;
  float v = uv.y + 0.05 * sin(uv.x * 10.0);
  float3 col = mix(c1, c2, smoothstep(0.2, 0.9, v));
  col = mix(col, c3, smoothstep(0.75, 1.0, v));
  col += smoothstep(0.05, 0.0, abs(fract(uv.x * 0.7 - uv.y * 0.2 - t * 0.3) - 0.5)) * 0.8;
  float2 g = floor(xy / 2.0);
  col += step(0.985, hash(g + floor(t * 4.0))) * 0.8;
  return half4(col, 1.0);
}`,
  // Moonlit: cool silver-to-blue, a slow moonbeam sweep and a few twinkling stars inside the letters.
  moon: `
half4 main(float2 xy) {
  float2 uv = xy / res;
  float3 col = mix(c1, c2, smoothstep(0.15, 0.95, uv.y + 0.04 * sin(uv.x * 7.0 + t)));
  col = mix(col, c3, smoothstep(0.7, 1.0, uv.y) * 0.5);
  col += smoothstep(0.1, 0.0, abs(fract(uv.x * 0.4 - t * 0.12) - 0.5)) * 0.45;
  float2 g = floor(xy / 3.0);
  float s = step(0.992, hash(g));
  col += s * (0.5 + 0.5 * sin(t * 3.0 + hash(g + 3.1) * 6.28)) * 0.9;
  return half4(col, 1.0);
}`,
  // Jade Leaf: deep jade to pale celadon with diagonal leaf veins drifting through and a gold glint.
  jade: `
half4 main(float2 xy) {
  float2 uv = xy / res;
  float vein = 0.5 + 0.5 * sin((uv.x * 3.0 + uv.y * 1.4 - t * 0.35) * 6.28318);
  float3 col = mix(c2, c1, smoothstep(0.25, 0.85, vein * 0.6 + (1.0 - uv.y) * 0.5));
  col = mix(col, c2 * 0.7, smoothstep(0.02, 0.0, abs(fract(uv.x * 2.2 + uv.y * 0.9 - t * 0.2) - 0.5)) * 0.5);
  col += c3 * smoothstep(0.045, 0.0, abs(fract(uv.x * 0.6 - uv.y * 0.25 - t * 0.28) - 0.5)) * 0.9;
  return half4(col, 1.0);
}`,
  // Sakura Bloom: blush pink to white with soft petals drifting across the letters.
  sakura: `
half4 main(float2 xy) {
  float2 uv = xy / res;
  float3 col = mix(c1, c2, 0.5 + 0.5 * sin((uv.x * 1.2 - t * 0.2) * 6.28318));
  float2 p = float2(xy.x * 0.11 - t * 1.4, xy.y * 0.16 + t * 0.6);
  float2 cell = floor(p);
  float2 f = fract(p) - 0.5 - (hash2(cell) - 0.5) * 0.5;
  float petal = smoothstep(0.24, 0.12, length(f * float2(1.0, 1.7))) * step(0.55, hash(cell + 7.0));
  col = mix(col, c3, petal * 0.85);
  col += smoothstep(0.07, 0.0, abs(fract(uv.x * 0.5 - t * 0.18) - 0.5)) * 0.25;
  return half4(col, 1.0);
}`,
  // Terminal: phosphor green with scanlines, a faint flicker and a slow refresh band.
  term: `
half4 main(float2 xy) {
  float2 uv = xy / res;
  float scan = 0.88 + 0.12 * step(0.5, fract(xy.y * 0.5));
  float flick = 0.94 + 0.06 * hash(float2(floor(t * 12.0), 1.0));
  float band = smoothstep(0.12, 0.0, abs(fract(uv.y - t * 0.35) - 0.5)) * 0.35;
  float3 col = c1 * scan * flick + c2 * band;
  return half4(col, 1.0);
}`,
};

export type FxKind = 'bg' | 'deco' | 'effect' | 'text';

/** Full SkSL for a cosmetic shader, or null when the key is unknown. */
export function shaderSource(kind: FxKind, key: string): string | null {
  const body = kind === 'bg' ? BG[key] : kind === 'deco' ? DECO[key] : kind === 'effect' ? FX[key] : TEXT[key];
  if (!body) return null;
  return HEAD + (kind === 'deco' ? DECO_HEAD : '') + body;
}

export const SHADER_KEYS = { bg: Object.keys(BG), deco: Object.keys(DECO), effect: Object.keys(FX), text: Object.keys(TEXT) };
