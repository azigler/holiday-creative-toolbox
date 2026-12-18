import * as T from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { BokehPass } from "three/addons/postprocessing/BokehPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";

// Every random choice comes from one fixed integer seed. Motion is periodic in six seconds.
let state = 90210;
const rand = () => {
  state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
  return state / 4294967296;
};
const TAU = Math.PI * 2;
const palettes = {
  cozy: {
    sky: "#111832",
    horizon: "#6c3445",
    snow: "#e6e8ef",
    rock: "#33425c",
    wood: "#713f43",
    roof: "#a33e45",
    glow: "#ffb954",
    accent: "#ed6252",
    tree: "#174c4a",
    water: "#326c83",
  },
  frosty: {
    sky: "#071a3b",
    horizon: "#326085",
    snow: "#d5f7ff",
    rock: "#35506e",
    wood: "#426087",
    roof: "#3f8ea3",
    glow: "#b6ecff",
    accent: "#799eff",
    tree: "#245470",
    water: "#3c92b5",
  },
  neon: {
    sky: "#170d36",
    horizon: "#5e2569",
    snow: "#c3e9ff",
    rock: "#39315a",
    wood: "#55427c",
    roof: "#d72d85",
    glow: "#ff5cce",
    accent: "#39ffe0",
    tree: "#14656b",
    water: "#336da0",
  },
  candy: {
    sky: "#27163b",
    horizon: "#98516e",
    snow: "#ffe4ef",
    rock: "#6b557b",
    wood: "#a26a85",
    roof: "#cf779b",
    glow: "#ffdc92",
    accent: "#7affcf",
    tree: "#398b7f",
    water: "#65bbc0",
  },
};
let scene,
  camera,
  renderer,
  composer,
  options,
  p,
  post,
  snow,
  stars,
  aurora,
  fireworks;
const bulbs = [],
  glints = [],
  billboards = [],
  smoke = [];
const mat = (c, roughness = 0.8, metalness = 0) =>
  new T.MeshStandardMaterial({
    color: c,
    roughness,
    metalness,
    flatShading: true,
  });
const emit = (c, strength = 2) =>
  new T.MeshStandardMaterial({
    color: c,
    emissive: c,
    emissiveIntensity: strength,
    roughness: 0.35,
  });
function mesh(g, m, x = 0, y = 0, z = 0, parent = scene) {
  const a = new T.Mesh(g, m);
  a.position.set(x, y, z);
  parent.add(a);
  return a;
}
function box(x, y, z, w, h, d, c, parent = scene) {
  return mesh(
    new T.BoxGeometry(w, h, d),
    typeof c === "string" ? mat(c) : c,
    x,
    y,
    z,
    parent,
  );
}
function ball(x, y, z, r, c, parent = scene) {
  return mesh(
    new T.IcosahedronGeometry(r, 1),
    typeof c === "string" ? mat(c) : c,
    x,
    y,
    z,
    parent,
  );
}
function cyl(x, y, z, a, b, h, c, n = 12, parent = scene) {
  return mesh(
    new T.CylinderGeometry(a, b, h, n),
    typeof c === "string" ? mat(c) : c,
    x,
    y,
    z,
    parent,
  );
}
function line(points, color, radius = 0.025) {
  return mesh(
    new T.TubeGeometry(
      new T.CatmullRomCurve3(points.map((v) => new T.Vector3(...v))),
      40,
      radius,
      5,
      false,
    ),
    mat(color),
  );
}
function light(x, y, z, color, power = 12) {
  const a = new T.PointLight(color, power, 9, 2);
  a.position.set(x, y, z);
  scene.add(a);
}
function glow(x, y, z, color, radius = 0.07) {
  const a = ball(x, y, z, radius, emit(color, 3));
  bulbs.push({ a, phase: rand() * TAU });
  return a;
}
function tree(x, z, h = 3) {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const ctx = c.getContext("2d"),
    grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "#10263d77");
  grad.addColorStop(1, "#10263d00");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const patch = mesh(
    new T.PlaneGeometry(h * 0.8, h * 0.8),
    new T.MeshBasicMaterial({
      map: new T.CanvasTexture(c),
      transparent: true,
      depthWrite: false,
    }),
    x,
    0.15,
    z,
  );
  patch.rotation.x = -Math.PI / 2;
  cyl(x, 0.6, z, 0.13, 0.19, 1.2, p.wood);
  for (let j = 0; j < 4; j++) {
    const y = 0.7 + j * h * 0.2,
      r = h * (0.35 - j * 0.065);
    cyl(x, y + h * 0.18, z, 0, r, h * 0.6, p.tree, 7);
    cyl(x, y + h * 0.25, z, 0, r * 0.77, h * 0.34, p.snow, 7);
  }
  for (let j = 0; j < 13; j++) {
    const a = j * 2.4,
      y = 0.8 + (j * h) / 16,
      r = h * 0.33 * (1 - j / 18);
    glow(
      x + Math.cos(a) * r,
      y,
      z + Math.sin(a) * r,
      j % 2 ? p.glow : p.accent,
      0.045,
    );
  }
  ball(x, h * 1.05, z, 0.13, emit(p.glow, 4));
}
function gift(x, y, z, s, c) {
  box(x, y + s / 2, z, s, s, s * 0.8, c);
  box(x, y + s / 2 + 0.01, z, s * 0.15, s + 0.035, s * 0.83, p.glow);
  box(x, y + s + 0.02, z, s + 0.025, 0.06, s * 0.17, p.glow);
  const bow = mesh(
    new T.TorusGeometry(s * 0.16, 0.035, 5, 10),
    mat(p.glow),
    x,
    y + s + 0.12,
    z,
  );
  bow.scale.set(1.8, 0.7, 1);
}
function windowPane(x, y, z, w = 0.48, h = 0.65, turn = 0) {
  const g = new T.Group();
  g.position.set(x, y, z);
  g.rotation.y = turn;
  scene.add(g);
  box(0, 0, 0, w + 0.15, h + 0.15, 0.12, p.wood, g);
  box(0, 0, 0.075, w, h, 0.05, emit(p.glow, 3.2), g);
  box(0, 0, 0.12, 0.045, h, 0.04, p.wood, g);
  box(0, 0, 0.12, w, 0.045, 0.04, p.wood, g);
  box(0, -h / 2 - 0.08, 0.1, w + 0.22, 0.12, 0.22, p.snow, g);
}
function lantern(x, z) {
  cyl(x, 1, z, 0.045, 0.08, 2, p.rock);
  box(x, 2.07, z, 0.3, 0.42, 0.3, emit(p.glow, 1.5));
  cyl(x, 2.4, z, 0, 0.29, 0.25, p.roof, 4);
  light(x, 1.8, z, p.glow, 8);
}
function sign(y = 1.1, z = 4.2, ice = false) {
  const c = document.createElement("canvas");
  c.width = 2048;
  c.height = 384;
  const ctx = c.getContext("2d");
  ctx.fillStyle = ice
    ? "#184255"
    : options.scene === "cabin"
      ? "#30232b"
      : "#241b35";
  ctx.beginPath();
  ctx.roundRect(8, 8, 2032, 368, 60);
  ctx.fill();
  ctx.strokeStyle = p.glow;
  ctx.lineWidth = 8;
  ctx.stroke();
  // Bulbs on all four edges, with room for the two-line message inside.
  let bulb = 0;
  const marqueeBulb = (x, y) => {
    const color = bulb++ % 3 ? p.glow : p.accent;
    ctx.shadowColor = color;
    ctx.shadowBlur = 22;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, 9, 0, TAU);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#fff8e8";
    ctx.beginPath();
    ctx.arc(x - 1, y - 1, 3, 0, TAU);
    ctx.fill();
  };
  for (let x = 64; x <= 1984; x += 64)
    for (const y of [36, 348]) marqueeBulb(x, y);
  for (const x of [36, 2012])
    for (let y = 100; y < 320; y += 62) marqueeBulb(x, y);
  ctx.fillStyle = "#fff4dc";
  ctx.shadowColor = p.glow;
  ctx.shadowBlur = 18;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  let lines = [options.message];
  ctx.font = "600 150px Fredoka";
  if (ctx.measureText(options.message).width > 1880) {
    const chars = Array.from(options.message),
      middle = Math.floor(chars.length / 2);
    const spaces = chars
      .map((c, i) => (c === " " ? i : -1))
      .filter((i) => i > 0 && i < chars.length - 1);
    const split =
      spaces.sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle))[0] ??
      middle;
    lines = [
      chars.slice(0, split).join("").trim(),
      chars.slice(split).join("").trim(),
    ];
  }
  let size = lines.length === 2 ? 118 : 150;
  ctx.font = `600 ${size}px Fredoka`;
  while (
    Math.max(...lines.map((line) => ctx.measureText(line).width)) > 1880 &&
    size > 28
  ) {
    size -= 2;
    ctx.font = `600 ${size}px Fredoka`;
  }
  lines.forEach((line, i) =>
    ctx.fillText(line, 1024, lines.length === 1 ? 205 : 127 + i * 145),
  );
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  const holder = new T.Group();
  holder.position.set(0, y, z);
  scene.add(holder);
  mesh(
    new T.PlaneGeometry(6.4, 1.2),
    new T.MeshStandardMaterial({
      map: tex,
      emissiveMap: tex,
      emissive: "#ffffff",
      emissiveIntensity: 1.3,
      transparent: true,
      side: T.DoubleSide,
    }),
    0,
    0,
    0,
    holder,
  );
  billboards.push(holder);
  const length = Math.max(0.4, y - 0.7);
  for (const x of [-2.6, 2.6])
    cyl(x, -0.55 - length / 2, 0, 0.055, 0.055, length, p.rock, 12, holder);
}
function stringLights(points, count = 22) {
  const curve = new T.CatmullRomCurve3(points.map((v) => new T.Vector3(...v)));
  mesh(new T.TubeGeometry(curve, 50, 0.018, 4, false), mat(p.rock));
  for (let i = 0; i <= count; i++) {
    const a = curve.getPoint(i / count);
    glow(a.x, a.y - 0.06, a.z, i % 3 === 0 ? p.accent : p.glow);
  }
}
function cabin() {
  box(-0.6, 1.3, -0.5, 3.5, 2.6, 2.8, p.wood);
  for (let i = 0; i < 12; i++)
    box(-0.6, 0.2 + i * 0.21, -0.5, 3.65, 0.11, 2.95, i % 2 ? p.wood : p.roof);
  const roof = new T.Group();
  roof.position.set(-0.6, 2.6, -0.5);
  scene.add(roof);
  for (const s of [-1, 1]) {
    const a = box(s * 0.99, 0.61, 0, 2.4, 0.19, 3.5, p.roof, roof);
    a.rotation.z = -s * 0.55;
    const b = box(s * 0.99, 0.76, 0, 2.5, 0.13, 3.6, p.snow, roof);
    b.rotation.z = -s * 0.55;
  }
  windowPane(-1.55, 1.4, 0.99, 0.7, 0.9);
  windowPane(0.4, 1.4, 0.99, 0.7, 0.9);
  windowPane(1.18, 1.45, -0.3, 0.6, 0.8, Math.PI / 2);
  box(-0.6, 0.8, 1.03, 0.62, 1.55, 0.14, p.roof);
  glow(-0.42, 0.8, 1.15, p.glow, 0.04);
  for (let i = 0; i < 3; i++)
    box(-0.6, 0.07 + i * 0.1, 1.7 - i * 0.2, 1.1, 0.18, 0.5, p.snow);
  cyl(-0.6, 1.9, 1.18, 0.26, 0.26, 0.08, p.tree, 12).rotation.x = Math.PI / 2;
  for (let i = 0; i < 8; i++)
    glow(
      -0.6 + 0.24 * Math.cos((i * TAU) / 8),
      1.9 + 0.24 * Math.sin((i * TAU) / 8),
      1.25,
      p.accent,
      0.04,
    );
  box(0.2, 3.7, -0.9, 0.5, 1.25, 0.55, p.rock);
  box(0.2, 4.33, -0.9, 0.67, 0.12, 0.69, p.snow);
  for (let i = 0; i < 8; i++) {
    const a = ball(0.2, 4.55 + i * 0.22, -0.9, 0.14 + i * 0.035, mat(p.snow));
    a.material.transparent = true;
    a.material.opacity = 0.13 * (1 - i / 10);
    smoke.push(a);
  }
  stringLights(
    [
      [-2.5, 2.8, 1.25],
      [-0.6, 3.6, 1.25],
      [1.3, 2.8, 1.25],
    ],
    26,
  );
  tree(-3.5, -1.8, 3.5);
  tree(2.8, -0.8, 4.2);
  tree(-3.7, 1.6, 2.2);
  tree(1.5, -3.5, 2.5);
  gift(1.9, 0.15, 2.1, 0.65, p.accent);
  gift(2.5, 0.15, 2.5, 0.45, p.roof);
  lantern(-2.8, 2.6);
  sign();
  light(-0.3, 2, 2, p.glow, 25);
}
function rooftop() {
  for (let i = 0; i < 7; i++) {
    const x = -4.6 + i * 1.5,
      h = 1.7 + rand() * 2.2,
      z = -2.2 - rand();
    box(x, h / 2, z, 1.2, h, 1.3, i % 2 ? p.wood : p.rock);
    box(x, h + 0.05, z, 1.38, 0.15, 1.5, p.snow);
    for (let y = 0.5; y < h - 0.3; y += 0.55)
      for (const dx of [-0.3, 0.3])
        box(
          x + dx,
          y,
          z + 0.66,
          0.21,
          0.31,
          0.035,
          emit(rand() > 0.2 ? p.glow : p.accent, 1.2),
        );
    if (i % 2) cyl(x, h + 0.4, z, 0.3, 0.3, 0.7, p.roof, 8);
  }
  box(0, 0.45, 1.1, 7.8, 0.9, 4.1, p.rock);
  box(0, 0.94, 1.1, 8, 0.12, 4.3, p.snow);
  for (const x of [-3.8, 3.8]) box(x, 1.2, 1.1, 0.16, 0.55, 4.2, p.wood);
  tree(1.65, 0.6, 3.3);
  for (let i = 0; i < 5; i++)
    gift(
      0.3 + i * 0.55,
      1.05,
      1.8 + rand() * 0.5,
      0.4 + rand() * 0.2,
      i % 2 ? p.roof : p.accent,
    );
  for (const x of [-3.6, 3.6]) {
    cyl(x, 2.3, 0.1, 0.045, 0.065, 2.6, p.rock);
    cyl(x, 2.3, 2.7, 0.045, 0.065, 2.6, p.rock);
  }
  stringLights(
    [
      [-3.6, 3.6, 0.1],
      [0, 2.85, 0.1],
      [3.6, 3.6, 0.1],
    ],
    26,
  );
  stringLights(
    [
      [-3.6, 3.6, 2.7],
      [0, 2.9, 2.7],
      [3.6, 3.6, 2.7],
    ],
    26,
  );
  box(-1.9, 1.35, 1.2, 1.8, 0.2, 0.6, p.roof);
  for (const x of [-2.5, -1.3]) box(x, 1.15, 1.2, 0.1, 0.35, 0.5, p.wood);
  sign(1.65, 4.7);
  light(0, 2, 1, p.glow, 10);
}
function lake() {
  const ice = cyl(0, 0.13, 0.4, 4.6, 4.6, 0.15, mat(p.water, 0.17, 0.48), 64);
  ice.scale.z = 0.7;
  for (let i = 0; i < 16; i++) {
    const x = (rand() - 0.5) * 6.4,
      z = (rand() - 0.5) * 3.5;
    line(
      [
        [x, 0.23, z],
        [x + 0.45, 0.23, z + 0.25],
        [x + 0.6, 0.23, z + 0.65],
      ],
      p.snow,
      0.008,
    );
  }
  for (let i = 0; i < 7; i++) {
    const a = 0.25 + i * 0.45;
    tree(Math.cos(a) * 4.5, -Math.sin(a) * 3.3, 1.6 + rand() * 1.2);
  }
  // A small warming hut on the bank, a footbridge, and an empty skating route.
  box(-3, 0.75, 0.7, 1.35, 1.5, 1.4, p.wood);
  cyl(-3, 1.8, 0.7, 0, 1.15, 0.9, p.roof, 4).rotation.y = Math.PI / 4;
  windowPane(-3, 0.9, 1.43, 0.7, 0.65);
  for (let i = 0; i < 9; i++)
    box(2.3, 0.3, -0.8 + i * 0.34, 1.15, 0.14, 0.28, p.wood);
  for (const x of [1.7, 2.9]) {
    for (const z of [-0.8, 1.9]) cyl(x, 0.7, z, 0.035, 0.05, 1, p.wood);
    line(
      [
        [x, 1.05, -0.8],
        [x, 1.05, 1.9],
      ],
      p.glow,
      0.035,
    );
  }
  for (let i = 0; i < 6; i++) {
    const a = (i * TAU) / 6;
    lantern(Math.cos(a) * 4.6, Math.sin(a) * 2.8);
  }
  gift(-3.7, 0.15, 1.8, 0.5, p.accent);
  stringLights(
    [
      [-4, 3.3, -1.4],
      [0, 2.8, -2],
      [4, 3.3, -1.4],
    ],
    30,
  );
  sign(0.95, 3.9, true);
}
function lighthouse() {
  const water = cyl(0, 0.15, 0.25, 5.5, 5.7, 0.3, mat(p.water, 0.2, 0.55), 64);
  water.scale.z = 0.78;
  for (let i = 0; i < 22; i++) {
    const x = (rand() - 0.5) * 9,
      z = (rand() - 0.5) * 6;
    if (x > 0 && z < 1) continue;
    const a = mesh(
      new T.TorusGeometry(0.3 + rand() * 0.35, 0.012, 3, 30, Math.PI),
      emit(p.accent, 0.25),
      x,
      0.32,
      z,
    );
    a.rotation.x = -Math.PI / 2;
    a.scale.y = 0.5;
  }
  const rock = cyl(1.1, 0.5, -0.6, 2.25, 2.6, 1, p.rock, 9);
  rock.rotation.y = 0.2;
  cyl(1.1, 1.03, -0.6, 2.25, 2.25, 0.12, p.snow, 9);
  cyl(1.1, 3.1, -0.6, 0.59, 0.95, 4.2, p.snow, 16);
  for (let i = 0; i < 4; i++)
    cyl(
      1.1,
      1.6 + i * 0.85,
      -0.6,
      0.91 - i * 0.07,
      0.94 - i * 0.07,
      0.28,
      p.roof,
      16,
    );
  cyl(1.1, 5.15, -0.6, 1, 0.85, 0.18, p.rock, 16);
  cyl(1.1, 5.55, -0.6, 0.58, 0.58, 0.7, emit(p.glow, 1.1), 12);
  for (let i = 0; i < 8; i++) {
    const a = (i * TAU) / 8;
    cyl(
      1.1 + 0.65 * Math.cos(a),
      5.55,
      -0.6 + 0.65 * Math.sin(a),
      0.035,
      0.035,
      0.8,
      p.rock,
    );
  }
  cyl(1.1, 6.1, -0.6, 0, 0.95, 0.55, p.roof, 12);
  glow(1.1, 6.43, -0.6, p.glow, 0.12);
  light(1.1, 5.55, -0.6, p.glow, 28);
  // Fixed translucent light shafts keep the beacon's silhouette calm and the loop exact.
  for (const s of [-1, 1]) {
    const a = mesh(
      new T.ConeGeometry(1.2, 5, 24, 1, true),
      new T.ShaderMaterial({
        uniforms: { color: { value: new T.Color(p.glow) } },
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
        blending: T.AdditiveBlending,
        vertexShader:
          "varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
        fragmentShader:
          "varying vec2 vUv;uniform vec3 color;void main(){gl_FragColor=vec4(color,.045*sin(vUv.y*3.14159));}",
      }),
      1.1 + s * 2.5,
      5.55,
      -0.6,
    );
    a.rotation.z = (s * Math.PI) / 2;
  }
  box(-1.5, 0.85, -1.2, 1.9, 1.4, 1.6, p.wood);
  cyl(-1.5, 1.8, -1.2, 0, 1.5, 0.8, p.roof, 4).rotation.y = Math.PI / 4;
  windowPane(-1.5, 0.95, -0.36, 0.8, 0.65);
  for (let i = 0; i < 12; i++)
    box(-2.4 + i * 0.26, 0.4, 2, 0.22, 0.15, 1, p.wood);
  for (const x of [-2.5, 0.5])
    for (const z of [1.4, 2.6]) {
      cyl(x, 0.4, z, 0.08, 0.08, 1, p.wood);
      glow(x, 0.98, z, p.glow);
    }
  tree(3, -1, 2.2);
  tree(-3, -2.5, 2.3);
  stringLights(
    [
      [-3, 2.6, -0.4],
      [-0.6, 2.1, 0.2],
      [2.5, 3.1, 0.2],
    ],
    24,
  );
  sign(0.9, 4);
  gift(3, 0.2, 1.8, 0.45, p.accent);
}
// Soft optical sprites: tapered star points and circular, defocused highlights.
function opticalTexture(star = false) {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const ctx = c.getContext("2d");
  const halo = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  halo.addColorStop(0, "#ffffff");
  halo.addColorStop(star ? 0.08 : 0.28, star ? "#ffffffcc" : "#ffffff99");
  halo.addColorStop(0.55, "#ffffff22");
  halo.addColorStop(1, "#ffffff00");
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, 128, 128);
  if (star) {
    ctx.shadowColor = "white";
    ctx.shadowBlur = 8;
    ctx.fillStyle = "white";
    ctx.beginPath();
    ctx.moveTo(64, 3);
    ctx.quadraticCurveTo(68, 58, 114, 64);
    ctx.quadraticCurveTo(68, 70, 64, 125);
    ctx.quadraticCurveTo(60, 70, 14, 64);
    ctx.quadraticCurveTo(60, 58, 64, 3);
    ctx.fill();
  }
  return new T.CanvasTexture(c);
}
function particles(count, size, color, opacity = 0.8) {
  const a = new Float32Array(count * 3),
    seeds = [];
  for (let i = 0; i < count; i++) {
    const v = [(rand() - 0.5) * 22, rand() * 14 - 2, (rand() - 0.5) * 17];
    a.set(v, i * 3);
    seeds.push({ x: v[0], y: v[1], z: v[2], phase: rand() * TAU });
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.BufferAttribute(a, 3));
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 32;
  const ctx = canvas.getContext("2d"),
    g = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
  g.addColorStop(0, "#fff");
  g.addColorStop(0.3, "#fffd");
  g.addColorStop(1, "#fff0");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 32, 32);
  const obj = new T.Points(
    geo,
    new T.PointsMaterial({
      size,
      color,
      map: new T.CanvasTexture(canvas),
      transparent: true,
      opacity,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  );
  scene.add(obj);
  return { obj, seeds };
}
function weather() {
  stars = particles(180, 0.07, p.snow, 0.65);
  for (let i = 0; i < stars.seeds.length; i++) {
    const s = stars.seeds[i];
    s.z = -8 - rand() * 5;
    s.y = 3 + rand() * 10;
    stars.obj.geometry.attributes.position.array.set([s.x, s.y, s.z], i * 3);
  }
  if (options.weather === "snow")
    snow = [
      particles(240, 0.09, "#ffffff", 0.65),
      particles(65, 0.2, p.snow, 0.32),
      particles(16, 0.45, p.snow, 0.13),
    ];
  if (options.weather === "aurora") {
    aurora = [];
    for (let i = 0; i < 3; i++) {
      const m = new T.ShaderMaterial({
        uniforms: {
          phase: { value: 0 },
          color: { value: new T.Color(i % 2 ? p.glow : p.accent) },
          offset: { value: i * 1.9 },
        },
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
        blending: T.AdditiveBlending,
        vertexShader:
          "varying vec2 vUv; uniform float phase; uniform float offset; void main(){vUv=uv;vec3 p=position;p.z+=sin(p.x*.6+phase+offset)*.8;p.y+=sin(p.x*.45+phase+offset)*.65;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}",
        fragmentShader:
          "varying vec2 vUv;uniform vec3 color; uniform float phase; void main(){float ribbon=pow(.5+.5*sin(vUv.x*140.+sin(vUv.x*21.+phase)*3.),2.);float edge=sin(vUv.y*3.14159);float fade=sin(vUv.x*3.14159);gl_FragColor=vec4(color,edge*fade*(.12+.35*ribbon));}",
      });
      const a = mesh(
        new T.PlaneGeometry(21, 3.2, 100, 12),
        m,
        0,
        5.1 + i * 0.55,
        -6.5 - i,
      );
      aurora.push(a);
    }
  }
  if (options.weather === "fireworks") {
    fireworks = [];
    for (let j = 0; j < 4; j++) {
      const rays = [];
      for (let i = 0; i < 72; i++) {
        const a = rand() * TAU,
          b = Math.acos(2 * rand() - 1);
        rays.push(
          new T.Vector3(
            Math.cos(a) * Math.sin(b),
            Math.sin(a) * Math.sin(b),
            Math.cos(b),
          ),
        );
      }
      const geom = new T.BufferGeometry();
      geom.setAttribute(
        "position",
        new T.BufferAttribute(new Float32Array(rays.length * 10 * 3), 3),
      );
      const obj = new T.Points(
        geom,
        new T.PointsMaterial({
          color: new T.Color(j % 2 ? p.glow : p.accent).multiplyScalar(3.5),
          size: 0.12,
          map: opticalTexture(),
          vertexColors: true,
          transparent: true,
          depthWrite: false,
          blending: T.AdditiveBlending,
        }),
      );
      const colors = new Float32Array(rays.length * 10 * 3);
      for (let i = 0; i < rays.length; i++)
        for (let k = 0; k < 10; k++)
          colors.fill(Math.pow(1 - k / 10, 1.8), (i * 10 + k) * 3, (i * 10 + k + 1) * 3);
      geom.setAttribute("color", new T.BufferAttribute(colors, 3));
      scene.add(obj);
      const flash = new T.PointLight(j % 2 ? p.glow : p.accent, 0, 26, 1.5);
      flash.position.set(-5.4 + j * 3.3, 4.8, -2);
      scene.add(flash);
      fireworks.push({
        flash,
        obj,
        rays,
        center: new T.Vector3(-5.4 + j * 3.3, 5.2 + (j % 2) * 0.8, -5.5),
        offset: j * 0.23,
      });
    }
  }
}
window.setup = async (o) => {
  options = o;
  p = palettes[o.palette];
  await document.fonts.load("600 100px Fredoka");
  scene = new T.Scene();
  scene.fog = new T.FogExp2(p.sky, 0.018);
  const bg = document.createElement("canvas");
  bg.width = 8;
  bg.height = 512;
  const ctx = bg.getContext("2d");
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, p.sky);
  g.addColorStop(0.7, p.horizon);
  g.addColorStop(1, p.sky);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 8, 512);
  scene.background = new T.CanvasTexture(bg);
  scene.background.colorSpace = T.SRGBColorSpace;
  camera = new T.PerspectiveCamera(36, 16 / 9, 0.1, 100);
  renderer = new T.WebGLRenderer({
    antialias: true,
    preserveDrawingBuffer: true,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(1);
  renderer.setSize(480, 270);
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.85;
  document.body.append(renderer.domElement);
  scene.add(new T.HemisphereLight(p.snow, p.roof, 1.1));
  const key = new T.DirectionalLight("#ffecd8", 2);
  key.position.set(-3, 8, 5);
  scene.add(key);
  const rim = new T.DirectionalLight(p.accent, 1.6);
  rim.position.set(6, 3, -6);
  scene.add(rim);
  // Floating, faceted plinth with a luminous edge and layered strata.
  const base = cyl(0, -0.75, 0, 6, 4.7, 1.5, p.rock, 12);
  base.scale.z = 0.77;
  const edge = cyl(0, -0.18, 0, 6.05, 6.0, 0.09, emit(p.accent, 0.6), 12);
  edge.scale.z = 0.77;
  const cap = cyl(0, 0.02, 0, 6, 6, 0.22, p.snow, 12);
  cap.scale.z = 0.77;
  for (let i = 0; i < 24; i++) {
    const a = rand() * TAU;
    ball(
      Math.cos(a) * 5.5,
      -0.7 - rand() * 0.6,
      Math.sin(a) * 3.9,
      0.3 + rand() * 0.4,
      p.rock,
    );
  }
  ({ cabin, rooftop, lake, lighthouse })[o.scene]();
  for (let i = 0; i < 28; i++) {
    const a = rand() * TAU,
      r = 4.7 + rand() * 0.7;
    const x = Math.cos(a) * r,
      z = Math.sin(a) * r * 0.7;
    if (z > 2.7 && Math.abs(x) < 3.2) continue;
    const mound = ball(x, 0.17, z, 0.12 + rand() * 0.19, p.snow);
    mound.scale.y = 0.45;
  }
  if (o.scene === "cabin")
    for (let i = 0; i < 7; i++) {
      const stone = cyl(
        -0.7 + Math.sin(i * 0.6) * 0.25,
        0.17,
        1.7 + i * 0.25,
        0.23,
        0.27,
        0.05,
        p.rock,
        7,
      );
      stone.scale.z = 0.65;
    }
  // A solid full moon with a soft halo, rather than an open arc.
  const moonHalo = new T.Sprite(new T.SpriteMaterial({
    map: opticalTexture(), color: p.glow, opacity: 0.28,
    transparent: true, depthWrite: false, blending: T.AdditiveBlending,
  }));
  moonHalo.position.set(-5.5, 6.2, -5.1);
  moonHalo.scale.set(3.4, 3.4, 1);
  scene.add(moonHalo);
  mesh(new T.SphereGeometry(0.62, 32, 24), emit("#ffe8b5", 1.5), -5.5, 6.2, -5);
  weather();
  const starTexture = opticalTexture(true), discTexture = opticalTexture();
  const n = Math.round(o.sparkle * 1.2);
  for (let i = 0; i < n; i++) {
    const far = i % 3 === 0;
    const a = new T.Sprite(new T.SpriteMaterial({
      map: far ? discTexture : starTexture,
      color: i % 2 ? p.glow : p.accent,
      opacity: far ? 0.28 : 0.85,
      transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    }));
    a.position.set((rand() - 0.5) * 19, 0.4 + rand() * 9,
      far ? -9 - rand() * 6 : (rand() - 0.5) * 8);
    const size = far ? 0.55 + rand() * 0.65 : 0.18 + rand() * 0.24;
    scene.add(a);
    glints.push({ a, size, phase: rand() * TAU });
  }
  composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  // Drafts keep soft sprites and optical edge blur without a second depth render.
  if (!o.draft) {
    composer.addPass(
      new BokehPass(scene, camera, {
        focus: 18.5,
        aperture: 0.0003,
        maxblur: 0.012,
      }),
    );
  }
  if (!o.draft) {
    composer.addPass(
      new UnrealBloomPass(
        new T.Vector2(480, 270),
        0.55 + o.sparkle / 450,
        0.65,
        1.6,
      ),
    );
  }
  // A small optical blur grows away from the focus band; grain stays deterministic.
  const grainBytes = new Uint8Array(128 * 128 * 4);
  for (let i = 0; i < grainBytes.length; i += 4) {
    const n = Math.floor(rand() * 256);
    grainBytes.set([n, n, n, 255], i);
  }
  const grainTexture = new T.DataTexture(grainBytes, 128, 128);
  grainTexture.wrapS = grainTexture.wrapT = T.RepeatWrapping;
  grainTexture.magFilter = grainTexture.minFilter = T.NearestFilter;
  grainTexture.needsUpdate = true;
  post = new ShaderPass({
    uniforms: {
      tDiffuse: { value: null },
      grain: { value: grainTexture },
      resolution: { value: new T.Vector2(480, 270) },
      phase: { value: 0 },
      draftGlow: { value: o.draft ? 0.65 + o.sparkle / 500 : 0 },
    },
    vertexShader:
      "varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    fragmentShader: `
      uniform sampler2D tDiffuse;
      uniform sampler2D grain;
      uniform vec2 resolution;
      uniform float draftGlow;
      varying vec2 vUv;
      void main() {
        vec2 uv = vUv;
        float blur = smoothstep(.18, .5, abs(uv.y - .48)) * 1.2;
        vec2 d = blur / resolution;
        vec3 c = texture2D(tDiffuse, uv).rgb * .4;
        c += (texture2D(tDiffuse, uv + vec2(d.x, d.y)).rgb
          + texture2D(tDiffuse, uv - vec2(d.x, d.y)).rgb
          + texture2D(tDiffuse, uv + vec2(d.x, -d.y)).rgb
          + texture2D(tDiffuse, uv + vec2(-d.x, d.y)).rgb) * .15;
        // One small glow kernel replaces the multi-resolution bloom chain in drafts.
        if (draftGlow > 0.) {
          vec3 glow = vec3(0.);
          float weights = 0.;
          for (int y = -2; y <= 2; y++) {
            for (int x = -2; x <= 2; x++) {
              vec2 tap = vec2(float(x), float(y));
              float weight = exp(-dot(tap, tap) / 3.);
              glow += max(texture2D(tDiffuse, uv + tap * 2. / resolution).rgb - 1., 0.) * weight;
              weights += weight;
            }
          }
          c += glow * draftGlow / weights;
        }
        float vignette = 1. - .3 * pow(length((uv - .5) * 1.1), 1.5);
        float noise = texture2D(grain, gl_FragCoord.xy / 128.).r - .5;
        gl_FragColor = vec4(c * vignette + noise * .008, 1.);
      }`,
  });
  composer.addPass(post);
  composer.addPass(new OutputPass());
};
window.resize = (w, h) => {
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  composer.setSize(w, h);
  post.uniforms.resolution.value.set(w, h);
};
window.frame = (time) => {
  // Reduce time to one cycle, including the endpoint, to give an exact visual seam.
  const t = ((time % 6) + 6) % 6,
    phase = (t / 6) * TAU;
  camera.position.set(
    8.1 + Math.sin(phase) * 0.65,
    7.2 + Math.cos(phase) * 0.12,
    15.8 + Math.cos(phase) * 0.45,
  );
  camera.lookAt(0, 2.1, 0);
  for (const a of billboards)
    a.rotation.y = Math.atan2(camera.position.x, camera.position.z);
  for (const { a, phase: offset } of bulbs)
    a.material.emissiveIntensity =
      3.6 + (options.sparkle / 100) * 0.65 * Math.sin(phase + offset);
  for (const { a, size, phase: offset } of glints) {
    a.quaternion.copy(camera.quaternion);
    a.scale.setScalar(
      size * (0.4 + 0.6 * Math.pow(0.5 + 0.5 * Math.sin(phase + offset), 3)),
    );
  }
  for (let i = 0; i < smoke.length; i++)
    smoke[i].position.x = 0.2 + Math.sin(phase + i * 0.5) * 0.15;
  if (snow)
    for (let layer = 0; layer < snow.length; layer++) {
      const { obj, seeds } = snow[layer],
        a = obj.geometry.attributes.position;
      for (let i = 0; i < seeds.length; i++) {
        const s = seeds[i];
        a.setXYZ(
          i,
          s.x + 0.5 * Math.sin(phase + s.phase),
          ((((s.y + 2 - (t * 14) / 6) % 14) + 14) % 14) - 2,
          s.z,
        );
      }
      a.needsUpdate = true;
    }
  stars.obj.material.opacity = 0.55 + 0.12 * Math.sin(phase);
  if (aurora) for (const a of aurora) a.material.uniforms.phase.value = phase;
  if (fireworks)
    for (const f of fireworks) {
      const age = (t / 6 + f.offset) % 1,
        a = f.obj.geometry.attributes.position;
      for (let i = 0; i < f.rays.length; i++)
        for (let j = 0; j < 10; j++) {
          const ageTrail = Math.max(0, age - j * 0.012),
            r = 3.0 * Math.sin((Math.min(ageTrail / 0.7, 1) * Math.PI) / 2);
          const v = f.rays[i];
          a.setXYZ(
            i * 10 + j,
            f.center.x + v.x * r,
            f.center.y + v.y * r - ageTrail * ageTrail * 1.2,
            f.center.z + v.z * r,
          );
        }
      a.needsUpdate = true;
      f.flash.intensity = 28 * Math.pow(1 - age, 2) * Math.sin(Math.min(age / 0.09, 1) * Math.PI / 2);
      f.obj.material.opacity =
        Math.sin((Math.min(age / 0.12, 1) * Math.PI) / 2) *
        Math.pow(1 - age, 0.65);
    }
  composer.render();
};
