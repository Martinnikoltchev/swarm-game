import { GUARDIAN_CATALOG } from '@game/sim-core';
import type {
  ChorusPreviewState,
  GuardianKind,
  PayloadId,
  RenderState,
  SimEvent,
} from '@game/sim-core';
import {
  drawAtlasSprite2D,
  getLoadedBakedAssets,
  loadBakedAssets,
} from './baked-assets.js';
import type { AtlasFrameRect, AtlasTextureKey, LoadedBakedAssets } from './baked-assets.js';
import type { ArenaRenderer } from './renderer-interface.js';
import { createBurstsFromSimEvent, evaluateBurstAtAge } from './vfx-system.js';
import type { AftermathDecal, ClientBurst, FloatingCallout } from './vfx-system.js';

// ---------------------------------------------------------------------------
// GLSL ES 3.00 Shaders
// ---------------------------------------------------------------------------

const COURTYARD_VERT = `#version 300 es
precision highp float;
in vec2 a_pos;
out vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

const COURTYARD_BAKE_FRAG = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 fragColor;

uniform vec2 u_bakeHalf;
uniform vec2 u_halfArena;
uniform vec4 u_kilns[4];
uniform sampler2D u_terra;
uniform sampler2D u_lime;
uniform sampler2D u_mosaic;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}

vec3 sampleLitStone(sampler2D tex, vec2 uv, vec3 sunDir, float bumpStr) {
  vec3 col = texture(tex, uv).rgb;
  float e = 0.0022;
  float l0 = dot(col, vec3(0.299, 0.587, 0.114));
  float lx = dot(texture(tex, uv + vec2(e, 0.0)).rgb, vec3(0.299, 0.587, 0.114));
  float ly = dot(texture(tex, uv + vec2(0.0, e)).rgb, vec3(0.299, 0.587, 0.114));
  vec3 n = normalize(vec3((l0 - lx) * bumpStr, (l0 - ly) * bumpStr, 1.0));
  float ndl = max(dot(n, sunDir), 0.0);
  return col * mix(vec3(0.76, 0.78, 0.87), vec3(1.13, 1.04, 0.90), ndl);
}

float sdRoundBox(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

void main() {
  vec2 world = (v_uv - 0.5) * u_bakeHalf * 2.0;
  vec3 sunDir = normalize(vec3(-0.62, -0.56, 0.55));
  vec2 ax = abs(world);
  float dArena = sdRoundBox(world, u_halfArena, 18.0);
  float dParapetOuter = sdRoundBox(world, u_halfArena + vec2(74.0, 74.0), 26.0);
  float waterOut = 0.0;
  vec3 color;

  // Macro non-repeating spatial variation
  float macroA = noise2(world * 0.0024 + vec2(3.1, 7.4));
  float macroB = noise2(world * 0.0061 + vec2(-5.2, 2.8));
  float macroC = noise2(world * 0.0155 + vec2(11.3, -4.1));
  vec2 altUv = vec2(world.x * 0.80 - world.y * 0.60, world.x * 0.60 + world.y * 0.80) / 480.0;

  if (dArena > 2.0) {
    vec3 limeCol = sampleLitStone(u_lime, world / 380.0, sunDir, 6.0);
    vec3 limeAlt = sampleLitStone(u_lime, altUv, sunDir, 5.0);
    color = mix(limeCol, limeAlt, macroA * 0.48) * vec3(1.06 + macroB * 0.08, 1.01 + macroB * 0.06, 0.94);
    float dOuterShad = sdRoundBox(world - vec2(44.0, 36.0), u_halfArena + vec2(74.0, 74.0), 26.0);
    float outerCast = smoothstep(28.0, -8.0, dOuterShad) * step(0.0, dParapetOuter);
    color *= mix(vec3(1.0), vec3(0.56, 0.56, 0.72), outerCast * 0.52);

    if (dParapetOuter < 3.0) {
      float pMask = smoothstep(-2.0, 2.5, dArena) * smoothstep(3.0, -2.0, dParapetOuter);
      float wallT = clamp(dArena / 74.0, 0.0, 1.0);
      vec3 parapetTop = limeCol * vec3(1.16, 1.08, 0.95);
      float ribAxis = (abs(world.x) > u_halfArena.x + 12.0 && abs(world.y) < u_halfArena.y + 12.0) ? world.y : world.x;
      float roofRib = sin(ribAxis * 0.24) * 0.5 + 0.5;
      vec3 roofTile = mix(vec3(0.62, 0.26, 0.14), vec3(0.84, 0.39, 0.23), roofRib * 0.72 + 0.18);
      float southFace = smoothstep(u_halfArena.y, u_halfArena.y + 24.0, world.y);
      float eastFace = smoothstep(u_halfArena.x, u_halfArena.x + 24.0, world.x);
      vec3 wallCol = mix(parapetTop, roofTile, smoothstep(0.46, 0.58, wallT));
      wallCol *= mix(vec3(1.08, 1.02, 0.93), vec3(0.64, 0.58, 0.68), max(southFace, eastFace) * 0.65);
      float innerTrim = smoothstep(0.0, 0.08, wallT) * (1.0 - smoothstep(0.08, 0.16, wallT));
      wallCol += vec3(0.13, 0.10, 0.06) * innerTrim;
      float edgeInk = smoothstep(0.90, 0.99, wallT) + (1.0 - smoothstep(0.0, 0.05, wallT));
      wallCol *= mix(1.0, 0.42, clamp(edgeInk, 0.0, 1.0));
      if (world.y < -u_halfArena.y + 4.0 && abs(world.x) < 118.0) {
        float archGlow = smoothstep(118.0, 82.0, abs(world.x));
        wallCol = mix(wallCol, vec3(0.12, 0.07, 0.07), archGlow * 0.92);
      }
      color = mix(color, wallCol, pMask);
    }
  } else {
    // 1. Dual-scale terracotta base (breaks up repeating 320px brick grid completely!)
    vec3 terraA = sampleLitStone(u_terra, world / 315.0, sunDir, 7.6);
    vec3 terraB = sampleLitStone(u_terra, altUv * 1.15 + vec2(0.37, 0.61), sunDir, 5.4);
    vec3 terraCol = mix(terraA, terraB, smoothstep(0.32, 0.72, macroA) * 0.52);
    vec3 limeBlock = sampleLitStone(u_lime, world / 245.0, sunDir, 6.8);
    vec3 limeMacro = sampleLitStone(u_lime, altUv * 0.85, sunDir, 4.8);
    vec3 warmStone = mix(limeBlock, limeMacro, macroB * 0.45) * vec3(1.02, 0.94, 0.83);

    // Richer warm kiln-baked variation & dust drift
    terraCol *= mix(vec3(0.92, 0.82, 0.76), vec3(1.16, 1.02, 0.88), macroA * 0.65 + macroB * 0.35);
    float grit = smoothstep(0.62, 0.85, macroC) * 0.14;
    terraCol = mix(terraCol, vec3(0.76, 0.64, 0.50), grit);

    // 2. Outer weathered sunlit limestone terrace border (contrasts sharply inside 16:9 widescreen!)
    float dBorderBelt = min(abs(world.x) - 575.0, 999.0);
    float outerTerrace = smoothstep(555.0, 625.0, max(ax.x, ax.y * 1.48));
    float stoneRunner = smoothstep(106.0, 88.0, ax.x) * (1.0 - smoothstep(690.0, 700.0, ax.y)); // N-S ceremonial stone causeway!
    float ewRunner = smoothstep(92.0, 74.0, ax.y) * smoothstep(590.0, 560.0, ax.x); // E-W walkway
    float plazaRing = smoothstep(235.0, 195.0, length(world)); // central sanctuary limestone apron
    float walkwayMask = clamp(max(max(stoneRunner, ewRunner * 0.85), max(plazaRing * 0.82, outerTerrace * 0.68)), 0.0, 1.0);
    // Subtle recessed carved groove bordering walkways
    float groove = smoothstep(0.45, 0.52, walkwayMask) * (1.0 - smoothstep(0.52, 0.62, walkwayMask));
    terraCol = mix(terraCol, warmStone, walkwayMask * 0.64);
    terraCol *= (1.0 - groove * 0.16);
    // Keep outer terrace edge distinct from center
    terraCol = mix(terraCol, warmStone * vec3(1.04, 0.99, 0.91), outerTerrace * 0.28 * step(dBorderBelt, 999.0));

    // 3. Central rosette mosaic inlaid into sunlit sanctuary apron
    float rCenter = length(world);
    if (rCenter < 142.0) {
      vec4 mos = texture(u_mosaic, (world / 258.0) + 0.5);
      float edgeFade = smoothstep(138.0, 120.0, rCenter);
      float ringTrim = smoothstep(126.0, 130.0, rCenter) * (1.0 - smoothstep(132.0, 136.0, rCenter));
      vec3 blendedMos = mos.rgb * mix(vec3(0.86, 0.79, 0.72), vec3(1.06, 0.99, 0.89), macroA);
      terraCol = mix(terraCol, blendedMos, mos.a * 0.90 * edgeFade);
      terraCol = mix(terraCol, warmStone * 0.72, ringTrim * 0.75);
    }

    // 4. Kiln circular limestone daises + warm soot/ember aprons
    for (int i = 0; i < 4; i++) {
      vec2 kp = u_kilns[i].xy;
      float kd = length(world - kp);
      if (kd < 92.0) {
        float soot = smoothstep(92.0, 58.0, kd);
        float daisRim = smoothstep(70.0, 52.0, kd);
        float daisBevel = smoothstep(64.0, 58.0, kd) * (1.0 - smoothstep(54.0, 48.0, kd));
        terraCol = mix(terraCol, terraCol * vec3(0.76, 0.66, 0.60), soot * 0.40);
        terraCol = mix(terraCol, warmStone * vec3(1.02, 0.95, 0.86), daisRim * 0.72);
        float bevelLight = dot(normalize(world - kp + 1e-4), sunDir.xy) * 0.5 + 0.5;
        terraCol += daisBevel * mix(vec3(-0.07, -0.05, -0.04), vec3(0.11, 0.08, 0.04), bevelLight);
      }
    }

    // 5. Recessed sunken Mediterranean cistern moat (rounded loop, carved walls, NO vertical N-S water cutting Boss/Hero!)
    float innerX = 430.0;
    float innerY = 262.0;
    float canalHalfW = 19.0;
    float dLoopBox = abs(sdRoundBox(world, vec2(innerX, innerY), 32.0));
    float onSideCanal = max(ax.y, -(ax.x - innerX));
    float canalDist = max(min(dLoopBox, onSideCanal), dArena + 24.0);

    // Broad solid stone causeway bridges on N-S (full Boss & Hero combat axis!) and E-W axes
    float bridgeNS = max(ax.x - 108.0, abs(ax.y - innerY) - 40.0);
    float bridgeEW = max(ax.y - 68.0, abs(ax.x - innerX) - 40.0);
    float bridgeOuterEW = max(ax.y - 62.0, abs(ax.x - 770.0) - 40.0);
    float dBridge = min(min(bridgeNS, bridgeEW), bridgeOuterEW);

    float copingMask = smoothstep(canalHalfW + 14.0, canalHalfW + 10.5, canalDist) * smoothstep(-3.0, 2.0, dBridge);
    float waterMask = smoothstep(canalHalfW + 1.0, canalHalfW - 2.0, canalDist) * smoothstep(-2.0, 2.5, dBridge);

    if (copingMask > 0.001) {
      float blockBevel = smoothstep(canalHalfW + 14.0, canalHalfW + 9.0, canalDist) * smoothstep(canalHalfW + 1.0, canalHalfW + 5.0, canalDist);
      vec3 cope = warmStone * vec3(1.10, 1.02, 0.90);
      float innerDarkLip = smoothstep(canalHalfW + 4.0, canalHalfW - 0.5, canalDist);
      float outerDarkLip = smoothstep(canalHalfW + 10.0, canalHalfW + 13.5, canalDist);
      // Slight wet moss darkening at inner lip
      cope = mix(cope, cope * vec3(0.42, 0.44, 0.40), innerDarkLip * 0.88);
      cope *= mix(1.0, 0.62, outerDarkLip * 0.68);
      cope += vec3(0.08, 0.06, 0.04) * blockBevel;
      terraCol = mix(terraCol, cope, copingMask);
    }

    if (waterMask > 0.001) {
      // Deep sunlit Mediterranean jade-turquoise (NOT neon electric cyan tape!)
      float depth = smoothstep(canalHalfW + 0.5, 2.5, canalDist);
      vec3 shallowCol = vec3(0.14, 0.50, 0.54);
      vec3 deepCol = vec3(0.04, 0.21, 0.30);
      vec3 waterCol = mix(shallowCol, deepCol, depth * 0.78 + 0.12);
      // Subtle recessed stone side-wall drop shadow cast from top-left sun
      vec2 wShift = world - sunDir.xy * 13.0;
      float sLoop = abs(sdRoundBox(wShift, vec2(innerX, innerY), 32.0));
      float sSide = max(abs(wShift.y), -(abs(wShift.x) - innerX));
      float inRecessShadow = smoothstep(canalHalfW - 2.5, canalHalfW + 5.5, max(min(sLoop, sSide), dArena + 24.0));
      waterCol *= mix(1.0, 0.44, inRecessShadow * 0.92);
      float foam = smoothstep(canalHalfW - 2.6, canalHalfW + 0.2, canalDist);
      waterCol = mix(waterCol, vec3(0.68, 0.84, 0.82), foam * 0.30 * (1.0 - inRecessShadow * 0.6));
      terraCol = mix(terraCol, waterCol, waterMask);
      waterOut = waterMask * (1.0 - inRecessShadow * 0.55);
    }

    if (dBridge < 5.0 && canalDist < canalHalfW + 12.0) {
      float bMask = smoothstep(3.0, -1.5, dBridge);
      vec3 bStone = warmStone * vec3(1.12, 1.04, 0.92);
      float curb = smoothstep(-10.0, -4.0, dBridge) * (1.0 - smoothstep(-1.5, 1.5, dBridge));
      float curbEdge = smoothstep(-3.0, 0.0, dBridge);
      bStone = mix(bStone, bStone * vec3(1.08, 1.04, 0.98) + vec3(0.08, 0.06, 0.04), curb * 0.85);
      bStone *= mix(1.0, 0.50, curbEdge * 0.78);
      terraCol = mix(terraCol, bStone, bMask);
    }

    // 6. Signature SUNGLAZE diagonal Mediterranean sunlight vs cool blue-violet architectural shadows!
    float diagSun = dot(world, normalize(vec2(0.76, -0.65)));
    float sunBandA = smoothstep(-180.0, 120.0, diagSun + macroA * 180.0);
    float shadowBand = smoothstep(460.0, 760.0, length(world * vec2(0.78, 1.06)));
    // Soft pergola/arch slat shadows along the upper-left corner
    float slat = smoothstep(0.15, 0.85, sin((world.x + world.y * 1.15) * 0.017) * 0.5 + 0.5);
    float nwCorner = smoothstep(140.0, -560.0, world.x + world.y * 1.25);
    float coolShadow = clamp(shadowBand * 0.42 + nwCorner * slat * 0.28, 0.0, 0.56);
    float innerWallShade = max(
      smoothstep(-u_halfArena.y + 92.0, -u_halfArena.y, world.y) * 0.40,
      smoothstep(-u_halfArena.x + 88.0, -u_halfArena.x, world.x) * 0.34
    );
    coolShadow = max(coolShadow, innerWallShade);
    vec3 warmGrade = vec3(1.18, 1.06, 0.89);
    vec3 coolGrade = vec3(0.68, 0.70, 0.86);
    terraCol *= mix(vec3(1.02, 0.98, 0.93), warmGrade, sunBandA * 0.42);
    terraCol *= mix(vec3(1.0), coolGrade, coolShadow);
    // Warm sunlit bounce in the central sanctuary plaza so Hero & Band pop immediately
    float plazaSun = smoothstep(380.0, 60.0, length(world - vec2(-40.0, -30.0)));
    terraCol += vec3(0.08, 0.06, 0.025) * plazaSun * (1.0 - waterOut);
    color = terraCol;
  }

  fragColor = vec4(clamp(color, 0.0, 1.0), waterOut);
}
`;

// Ultra-fast 1-tap composite shader reading pre-baked static courtyard (rgb=lit scene, a=waterMask)
const COURTYARD_FRAG = `#version 300 es
precision mediump float;
in vec2 v_uv;
out vec4 fragColor;

uniform vec2 u_res;
uniform vec2 u_cam;
uniform float u_scale;
uniform vec2 u_bakeHalf;
uniform float u_time;
uniform float u_hasLights;
uniform sampler2D u_baked;
uniform sampler2D u_lime;
uniform vec4 u_kilns[4];
uniform vec4 u_pillars[4];
uniform vec4 u_bossLight;
uniform vec4 u_flashLight;

void main() {
  vec2 screenPx = vec2(v_uv.x * u_res.x, (1.0 - v_uv.y) * u_res.y);
  vec2 world = u_cam + (screenPx - u_res * 0.5) / u_scale;
  vec2 bUv = world / (u_bakeHalf * 2.0) + 0.5;

  vec4 b = texture(u_baked, clamp(bUv, 0.0, 1.0));
  vec3 color = b.rgb;
  float waterMask = b.a;
  if (bUv.x < 0.0 || bUv.x > 1.0 || bUv.y < 0.0 || bUv.y > 1.0) {
    color = texture(u_lime, world / 380.0).rgb * 1.02;
    waterMask = 0.0;
  }

  if (waterMask > 0.05) {
    float f1 = abs(sin(world.x * 0.09 + world.y * 0.045 + u_time * 1.05) + cos(world.y * 0.11 - world.x * 0.055 - u_time * 0.72));
    float d = max(0.0, 1.0 - f1);
    float lacy = d * d * d;
    color += vec3(0.14, 0.28, 0.28) * lacy * waterMask * 0.44;
  }

  if (u_hasLights > 0.5) {
    for (int i = 0; i < 4; i++) {
      vec4 k = u_kilns[i];
      if (k.w > 0.1) {
        vec2 dv = world - k.xy;
        float t = max(0.0, 1.0 - dot(dv, dv) / 56000.0);
        color += vec3(0.42, 0.20, 0.04) * (t * t) * k.w;
      }
    }
    for (int i = 0; i < 4; i++) {
      vec4 p = u_pillars[i];
      if (p.z > 0.05) {
        vec2 dv = world - p.xy;
        float t = max(0.0, 1.0 - dot(dv, dv) / 22000.0);
        color += vec3(0.10, 0.36, 0.40) * (t * t) * p.z;
      }
    }
    if (u_bossLight.z > 0.01) {
      vec2 dv = world - u_bossLight.xy;
      float t = max(0.0, 1.0 - dot(dv, dv) / 72000.0);
      vec3 bCol = u_bossLight.w > 0.5 ? vec3(0.42, 0.28, 0.06) : vec3(0.36, 0.09, 0.05);
      color += bCol * (t * t) * u_bossLight.z;
    }
    if (u_flashLight.z > 0.01) {
      vec2 dv = world - u_flashLight.xy;
      float t = max(0.0, 1.0 - dot(dv, dv) / (u_flashLight.w * u_flashLight.w * 1.6));
      color += vec3(0.34, 0.30, 0.22) * (t * t) * u_flashLight.z;
    }
  }

  fragColor = vec4(color, 1.0);
}
`;

const SPRITE_VERT = `#version 300 es
precision highp float;
in vec2 a_pos;
in vec2 a_uv;
in vec4 a_tint;
in vec4 a_fx;   // x=flash01, y=gilded01, z=crackFrac01, w=mode(0=lit,1=shadow,2=shattered,3=heroHit)
uniform vec2 u_res;
uniform vec2 u_cam;
uniform float u_scale;
out vec2 v_uv;
out vec4 v_tint;
out vec4 v_fx;
void main() {
  vec2 sp = (a_pos - u_cam) * u_scale + u_res * 0.5;
  vec2 clip = vec2(sp.x / u_res.x * 2.0 - 1.0, 1.0 - sp.y / u_res.y * 2.0);
  gl_Position = vec4(clip, 0.0, 1.0);
  v_uv = a_uv;
  v_tint = a_tint;
  v_fx = a_fx;
}
`;

const SPRITE_FRAG = `#version 300 es
precision mediump float;
in vec2 v_uv;
in vec4 v_tint;
in vec4 v_fx;
uniform sampler2D u_tex;
uniform vec2 u_texSize;
uniform float u_time;
out vec4 fragColor;

float hash21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.12);
  return fract(p.x * p.y);
}

void main() {
  vec4 tex = texture(u_tex, v_uv);
  float mode = v_fx.w;

  // Mode 1: Oblique Mediterranean sun-cast ground shadow silhouette
  if (mode > 0.5 && mode < 1.5) {
    if (tex.a < 0.12) discard;
    fragColor = vec4(v_tint.rgb, tex.a * v_tint.a);
    return;
  }

  float flash = v_fx.x;
  float gilded = v_fx.y;
  float crackFrac = v_fx.z;
  vec2 px = 1.0 / max(u_texSize, vec2(1.0));

  // Strictly Gild-Fused 3-piece guardians receive a molten-gold outer contour outline!
  if (gilded > 0.5 && tex.a < 0.45 && mode < 0.5) {
    float maxNb = 0.0;
    float r = 2.6;
    maxNb = max(maxNb, texture(u_tex, v_uv + vec2(r * px.x, 0.0)).a);
    maxNb = max(maxNb, texture(u_tex, v_uv - vec2(r * px.x, 0.0)).a);
    maxNb = max(maxNb, texture(u_tex, v_uv + vec2(0.0, r * px.y)).a);
    maxNb = max(maxNb, texture(u_tex, v_uv - vec2(0.0, r * px.y)).a);
    float d = 1.9;
    maxNb = max(maxNb, texture(u_tex, v_uv + vec2(d * px.x, d * px.y)).a);
    maxNb = max(maxNb, texture(u_tex, v_uv + vec2(-d * px.x, d * px.y)).a);
    maxNb = max(maxNb, texture(u_tex, v_uv + vec2(d * px.x, -d * px.y)).a);
    maxNb = max(maxNb, texture(u_tex, v_uv + vec2(-d * px.x, -d * px.y)).a);
    if (maxNb > 0.45) {
      float pulse = 0.85 + 0.15 * sin(u_time * 5.2 + v_uv.y * 8.0);
      fragColor = vec4(vec3(1.0, 0.81, 0.22) * pulse, maxNb * 0.96 * v_tint.a);
      return;
    }
  }

  if (tex.a < 0.04) discard;

  vec3 col = tex.rgb * v_tint.rgb;

  // Mode 2: Shattered guardian ghost stone pedestal silhouette
  if (mode > 1.5 && mode < 2.5) {
    float luma = dot(col, vec3(0.299, 0.587, 0.114));
    vec3 stone = mix(vec3(luma), vec3(0.45, 0.43, 0.40), 0.72);
    fragColor = vec4(stone, tex.a * v_tint.a * 0.46);
    return;
  }

  // Sunlit upper-left rim specular (extra pop on dark enemy silhouettes vs terracotta grout!)
  if (tex.a > 0.5) {
    float rimAlpha = texture(u_tex, v_uv + vec2(-2.2 * px.x, -2.0 * px.y)).a;
    if (rimAlpha < 0.35) {
      float lum = dot(col, vec3(0.299, 0.587, 0.114));
      float boost = lum < 0.28 ? 1.75 : 1.0;
      col += vec3(0.23, 0.19, 0.12) * boost;
    }
  }

  // Gild-Fused inner warm shimmer sheen (strictly Gild-Fused!)
  if (gilded > 0.5) {
    float band = smoothstep(0.32, 0.5, sin((v_uv.x + v_uv.y) * 9.0 - u_time * 3.4) * 0.5 + 0.5);
    col = mix(col, vec3(1.0, 0.86, 0.36), 0.18 + band * 0.20);
  }

  // Visible procedural dark ceramic crack fissures when damaged (Hero or Guardians!)
  if (crackFrac > 0.05) {
    vec2 cell = v_uv * (18.0 + crackFrac * 8.0);
    vec2 ci = floor(cell);
    vec2 cf = fract(cell);
    float d1 = abs(cf.x - 0.5 + (hash21(ci) - 0.5) * 0.5);
    float d2 = abs(cf.y - 0.5 + (hash21(ci + 13.7) - 0.5) * 0.5);
    float line = smoothstep(0.065, 0.015, min(d1, d2 * 1.15));
    float mask = step(1.0 - crackFrac * 0.75, hash21(ci * 2.1));
    col = mix(col, vec3(0.09, 0.05, 0.04), line * mask * 0.88);
  }

  // Hit flash (ivory for enemies/guardians, crimson alert for Hero cracks!)
  if (mode > 2.5 && mode < 3.5) {
    col = mix(col, vec3(1.0, 0.24, 0.32), flash * 0.78);
  } else {
    col = mix(col, vec3(1.0, 0.97, 0.88), flash * 0.80);
  }

  fragColor = vec4(clamp(col, 0.0, 1.0), tex.a * v_tint.a);
}
`;

const SDF_VERT = `#version 300 es
precision highp float;
in vec2 a_pos;
in vec2 a_local;
in vec4 a_color;
in vec4 a_params; // x=kind, y=p1, z=p2, w=p3
uniform vec2 u_res;
uniform vec2 u_cam;
uniform float u_scale;
uniform float u_screenSpace;
out vec2 v_local;
out vec4 v_color;
out vec4 v_params;
void main() {
  vec2 sp = u_screenSpace > 0.5 ? a_pos : ((a_pos - u_cam) * u_scale + u_res * 0.5);
  vec2 clip = vec2(sp.x / u_res.x * 2.0 - 1.0, 1.0 - sp.y / u_res.y * 2.0);
  gl_Position = vec4(clip, 0.0, 1.0);
  v_local = a_local;
  v_color = a_color;
  v_params = a_params;
}
`;

const SDF_FRAG = `#version 300 es
precision mediump float;
in vec2 v_local;
in vec4 v_color;
in vec4 v_params;
out vec4 fragColor;

void main() {
  float kind = v_params.x;
  float p1 = v_params.y;
  float p2 = v_params.z;
  float p3 = v_params.w;
  float r = length(v_local);

  // 0: Soft radial glow / shadow disc / dust mote
  if (kind < 0.5) {
    float fall = pow(max(0.0, 1.0 - r), max(0.35, p1));
    if (fall < 0.005) discard;
    fragColor = vec4(v_color.rgb, v_color.a * fall);
    return;
  }

  // 1: Crisp ring / locator / dashed aura (p1=thickness, p2=dashCount)
  if (kind < 1.5) {
    float outer = 1.0;
    float inner = 1.0 - max(0.03, p1);
    float ring = smoothstep(outer, outer - 0.06, r) * smoothstep(inner - 0.06, inner, r);
    if (p2 > 0.5) {
      float ang = atan(v_local.y, v_local.x);
      float dash = smoothstep(0.0, 0.14, sin(ang * p2) + 0.18);
      ring *= dash;
    }
    if (ring < 0.01) discard;
    fragColor = vec4(v_color.rgb, v_color.a * ring);
    return;
  }

  // 2: High-contrast Crimson Thrower Danger Ring (p1=progress01, p2=isBoss)
  if (kind < 2.5) {
    if (r > 1.03) discard;
    float prog = clamp(p1, 0.0, 1.0);
    float baseFill = smoothstep(1.0, 0.96, r) * 0.17;
    float innerFill = smoothstep(prog + 0.03, prog - 0.02, r) * (0.24 + prog * 0.34);
    float rimWidth = p2 > 0.5 ? 0.075 : 0.065;
    float outerRim = smoothstep(1.0, 0.96, r) * smoothstep(1.0 - rimWidth - 0.03, 1.0 - rimWidth, r);
    float ang = atan(v_local.y, v_local.x); // -pi..pi, angle from +X
    float sweep = mod(ang + 1.5707963, 6.2831853) / 6.2831853;
    float sweptArc = outerRim * step(sweep, prog);
    float innerEdge = smoothstep(prog + 0.03, prog + 0.005, r) * smoothstep(prog - 0.045, prog - 0.018, r);

    vec3 col = vec3(0.95, 0.12, 0.25);
    float alpha = baseFill + innerFill + outerRim * 0.42;
    col = mix(col, vec3(1.0, 0.22, 0.36), clamp(sweptArc * 1.4, 0.0, 1.0));
    alpha = max(alpha, sweptArc * 0.96);
    col = mix(col, vec3(1.0, 0.92, 0.94), clamp(innerEdge * 0.9, 0.0, 1.0));
    alpha = max(alpha, innerEdge * 0.92);
    fragColor = vec4(col, clamp(alpha, 0.0, 0.98) * v_color.a);
    return;
  }

  // 3: Heavy / Boss Slam Telegraph Cone (p1=halfArc, p2=progress01)
  if (kind < 3.5) {
    if (r > 1.02) discard;
    float ang = abs(atan(v_local.y, v_local.x));
    if (ang > p1 + 0.04) discard;
    float edgeAng = smoothstep(p1 + 0.03, p1 - 0.025, ang);
    float prog = clamp(p2, 0.0, 1.0);
    float fill = smoothstep(1.0, 0.96, r) * 0.22 * edgeAng;
    float pFill = smoothstep(prog + 0.02, prog - 0.02, r) * 0.36 * edgeAng;
    float outerArc = smoothstep(1.0, 0.97, r) * smoothstep(0.91, 0.95, r) * edgeAng;
    float sideEdge = smoothstep(p1 - 0.06, p1 - 0.01, ang) * smoothstep(p1 + 0.02, p1 - 0.01, ang) * smoothstep(1.0, 0.95, r);
    float alpha = max(fill + pFill, max(outerArc, sideEdge) * 0.92);
    vec3 col = mix(vec3(0.96, 0.14, 0.26), vec3(1.0, 0.88, 0.90), max(outerArc, sideEdge) * 0.35);
    fragColor = vec4(col, clamp(alpha, 0.0, 0.96) * v_color.a);
    return;
  }

  // 4: Sweeping Glazed Ceramic Slash / Cleave Arc (p1=halfArc, p2=thickness, p3=innerFade)
  if (kind < 4.5) {
    float ang = abs(atan(v_local.y, v_local.x));
    if (ang > p1 + 0.04 || r > 1.02) discard;
    float taper = pow(max(0.0, 1.0 - ang / max(0.1, p1)), 0.65);
    float thick = p2 * (0.4 + 0.6 * taper);
    float outer = 0.98;
    float inner = outer - thick;
    float arc = smoothstep(outer + 0.03, outer - 0.03, r) * smoothstep(inner - 0.06, inner + 0.02, r);
    float leadEdge = smoothstep(outer, outer - 0.04, r) * smoothstep(outer - thick * 0.42, outer - thick * 0.12, r) * taper;
    vec3 col = mix(v_color.rgb, vec3(1.0, 0.98, 0.92), leadEdge * 0.72);
    float alpha = arc * taper * v_color.a;
    if (alpha < 0.01) discard;
    fragColor = vec4(col, clamp(alpha, 0.0, 1.0));
    return;
  }

  // 5: Piercing Lance / Beam Capsule (p1=coreFrac)
  if (kind < 5.5) {
    float dy = abs(v_local.y);
    float dx = max(0.0, abs(v_local.x) - 0.82) / 0.18;
    float d = length(vec2(dx, dy));
    if (d > 1.0) discard;
    float glow = pow(max(0.0, 1.0 - d), 1.4);
    float core = smoothstep(max(0.12, p1), 0.05, dy) * smoothstep(1.0, 0.82, abs(v_local.x));
    vec3 col = mix(v_color.rgb, vec3(1.0, 0.99, 0.95), core * 0.82);
    fragColor = vec4(col, clamp(glow + core * 0.6, 0.0, 1.0) * v_color.a);
    return;
  }

  // 6: Sharp Ceramic Shatter Shard / Diamond Spark
  if (kind < 6.5) {
    float dm = abs(v_local.x) * 1.45 + abs(v_local.y) * 0.85;
    if (dm > 1.0) discard;
    float shade = 0.7 + 0.3 * (1.0 - v_local.x * 0.5 - v_local.y * 0.5);
    fragColor = vec4(clamp(v_color.rgb * shade, 0.0, 1.0), v_color.a * smoothstep(1.0, 0.82, dm));
    return;
  }

  // 7: Soft Capsule Ribbon Segment (Chorus Charge Light)
  if (kind < 7.5) {
    float d = abs(v_local.y);
    float glow = smoothstep(1.0, 0.0, d);
    float core = smoothstep(max(0.18, p1), 0.04, d);
    vec3 col = mix(v_color.rgb, vec3(1.0, 0.99, 0.94), core * 0.75);
    fragColor = vec4(col, (glow * 0.48 + core * 0.76) * v_color.a);
    return;
  }

  // 8: Critical Low-HP Screen-Edge Vignette
  float vig = smoothstep(p1, 1.0, length(v_local * vec2(0.88, 1.0)));
  if (vig < 0.01) discard;
  fragColor = vec4(v_color.rgb, v_color.a * vig * vig);
}
`;

// ---------------------------------------------------------------------------
// Shader & Geometry Helpers
// ---------------------------------------------------------------------------

function compileShader(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader {
  const s = gl.createShader(type);
  if (!s) throw new Error('WebGL2 createShader failed.');
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(s) ?? 'unknown';
    gl.deleteShader(s);
    throw new Error(`WebGL2 shader compile error: ${info}`);
  }
  return s;
}

function createProgram(gl: WebGL2RenderingContext, vsSrc: string, fsSrc: string): WebGLProgram {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
  const prog = gl.createProgram();
  if (!prog) throw new Error('WebGL2 createProgram failed.');
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    const info = gl.getProgramInfoLog(prog) ?? 'unknown';
    gl.deleteProgram(prog);
    throw new Error(`WebGL2 program link error: ${info}`);
  }
  return prog;
}

function hexToRgb01(hex: string): [number, number, number] {
  const clean = hex.startsWith('#') ? hex.slice(1) : hex;
  if (clean.length === 6) {
    const n = parseInt(clean, 16);
    if (!Number.isNaN(n)) {
      return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
    }
  }
  return [1, 0.96, 0.88];
}

function createWhiteFallbackTexture(gl: WebGL2RenderingContext): WebGLTexture {
  const tex = gl.createTexture();
  if (!tex) throw new Error('createTexture failed');
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RGBA,
    1,
    1,
    0,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    new Uint8Array([140, 88, 60, 255]),
  );
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
  return tex;
}

interface GpuTextureEntry {
  readonly tex: WebGLTexture;
  readonly width: number;
  readonly height: number;
}

interface SpriteDrawCmd {
  readonly sortY: number;
  readonly atlasKey: AtlasTextureKey;
  readonly frame: AtlasFrameRect;
  readonly cx: number;
  readonly footY: number;
  readonly drawW: number;
  readonly drawH: number;
  readonly flipX: boolean;
  readonly tiltRad: number;
  readonly r: number;
  readonly g: number;
  readonly b: number;
  readonly a: number;
  readonly flash01: number;
  readonly gilded01: number;
  readonly crackFrac01: number;
  readonly mode: number; // 0=lit, 1=shadow, 2=shattered, 3=heroHit
}

// Decorative Mediterranean cypress + bougainvillea + amphorae clusters along perimeter terrace walls (strictly outside arena!)
const PERIMETER_FOLIAGE: ReadonlyArray<{ readonly x: number; readonly y: number; readonly s: number; readonly flip: boolean }> = [
  { x: -1148, y: -640, s: 1.15, flip: false },
  { x: 1148, y: -640, s: 1.15, flip: true },
  { x: -1148, y: 615, s: 1.18, flip: true },
  { x: 1148, y: 615, s: 1.18, flip: false },
  { x: -840, y: -746, s: 0.94, flip: false },
  { x: -580, y: -754, s: 0.84, flip: true },
  { x: 580, y: -754, s: 0.84, flip: false },
  { x: 840, y: -746, s: 0.94, flip: true },
  { x: -680, y: 742, s: 0.95, flip: true },
  { x: 0, y: 746, s: 1.02, flip: false },
  { x: 680, y: 742, s: 0.95, flip: false },
  { x: -1148, y: -180, s: 0.92, flip: false },
  { x: -1148, y: 210, s: 0.94, flip: true },
  { x: 1148, y: -180, s: 0.92, flip: true },
  { x: 1148, y: 210, s: 0.94, flip: false },
];

// ---------------------------------------------------------------------------
// Unified WebGL2 2.5D Renderer + Crisp Diegetic 2D Overlay
// ---------------------------------------------------------------------------

export class SunlitWebGL2Renderer implements ArenaRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly diegeticLayer: HTMLDivElement;
  private readonly dPips: HTMLDivElement[] = [];
  private readonly dReforms: Array<{ root: HTMLDivElement; arc: SVGCircleElement }> = [];
  private readonly dKilnBadges: Array<{
    root: HTMLDivElement;
    dotRepair: HTMLSpanElement;
    dotAfford: HTMLSpanElement;
  }> = [];
  private readonly dCallouts: HTMLDivElement[] = [];
  private readonly dOpeningBanner: HTMLDivElement;
  private readonly dBossWrap: HTMLDivElement;
  private readonly dBossFill: HTMLDivElement;
  private readonly dBossLabel: HTMLDivElement;
  private readonly dBossTag: HTMLDivElement;
  private readonly dChevrons: Array<{
    root: HTMLDivElement;
    text: HTMLSpanElement;
    arrow: HTMLSpanElement;
  }> = [];
  private readonly gl: WebGL2RenderingContext;

  private readonly courtyardProg: WebGLProgram;
  private readonly courtyardBakeProg: WebGLProgram;
  private readonly courtyardVao: WebGLVertexArrayObject;
  private readonly courtyardLocs: {
    res: WebGLUniformLocation | null;
    cam: WebGLUniformLocation | null;
    scale: WebGLUniformLocation | null;
    bakeHalf: WebGLUniformLocation | null;
    time: WebGLUniformLocation | null;
    hasLights: WebGLUniformLocation | null;
    baked: WebGLUniformLocation | null;
    lime: WebGLUniformLocation | null;
    kilns: WebGLUniformLocation | null;
    pillars: WebGLUniformLocation | null;
    bossLight: WebGLUniformLocation | null;
    flashLight: WebGLUniformLocation | null;
  };
  private readonly bakedCourtyardTex: WebGLTexture;
  private bakedCourtyardKey = '';
  private readonly bakeHalfW = 1350;
  private readonly bakeHalfH = 950;

  private readonly spriteProg: WebGLProgram;
  private readonly spriteVao: WebGLVertexArrayObject;
  private readonly spriteVbo: WebGLBuffer;
  private readonly spriteBuf = new Float32Array(26000);
  private readonly spriteLocs: {
    res: WebGLUniformLocation | null;
    cam: WebGLUniformLocation | null;
    scale: WebGLUniformLocation | null;
    tex: WebGLUniformLocation | null;
    texSize: WebGLUniformLocation | null;
    time: WebGLUniformLocation | null;
  };

  private readonly sdfProg: WebGLProgram;
  private readonly sdfVao: WebGLVertexArrayObject;
  private readonly sdfVbo: WebGLBuffer;
  private readonly sdfBuf = new Float32Array(26000);
  private readonly sdfLocs: {
    res: WebGLUniformLocation | null;
    cam: WebGLUniformLocation | null;
    scale: WebGLUniformLocation | null;
    screenSpace: WebGLUniformLocation | null;
  };

  private readonly fallbackTex: WebGLTexture;
  private readonly mosaicTex: WebGLTexture;
  private assets: LoadedBakedAssets | null = null;
  private textures: Partial<Record<AtlasTextureKey, GpuTextureEntry>> = {};
  public readonly ready: Promise<void>;

  private cssWidth = 1280;
  private cssHeight = 800;
  private lastRenderTick = -1;

  private burstIdSeq = 1;
  private bursts: ClientBurst[] = [];
  private decals: AftermathDecal[] = [];
  private callouts: FloatingCallout[] = [];

  private readonly enemyFlashUntil = new Map<number, number>();
  private readonly guardianFlashUntil = new Map<number, number>();
  private readonly guardianPulseUntil = new Map<number, number>();
  private readonly pillarPulseUntil = new Map<number, number>();
  private heroHitFlashUntil = -1;
  private heroVignetteFlashUntil = -1;

  private shakePower = 0;
  private shakeUntilTick = -1;
  private shakeDuration = 1;
  private camX = 0;
  private camY = 0;
  private camInitialized = false;

  public constructor(canvas: HTMLCanvasElement, _overlayEl?: HTMLElement) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: false,
      premultipliedAlpha: false,
    });
    if (!gl) {
      throw new Error('WebGL2 context is unavailable on #game-canvas.');
    }
    this.gl = gl;

    const existingLayer = document.getElementById('hud-diegetic-layer') as HTMLDivElement | null;
    if (existingLayer) {
      this.diegeticLayer = existingLayer;
    } else {
      const layer = document.createElement('div');
      layer.id = 'hud-diegetic-layer';
      layer.setAttribute('aria-hidden', 'true');
      canvas.parentElement?.insertBefore(layer, canvas.nextSibling);
      this.diegeticLayer = layer;
    }
    this.diegeticLayer.hidden = true;
    this.diegeticLayer.innerHTML = '';

    // Pre-allocate small reusable DOM pools (zero allocations during combat frames)
    for (let i = 0; i < 4; i += 1) {
      const pip = document.createElement('div');
      pip.className = 'd-pip';
      pip.hidden = true;
      this.diegeticLayer.appendChild(pip);
      this.dPips.push(pip);

      const ref = document.createElement('div');
      ref.className = 'd-reform';
      ref.hidden = true;
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('viewBox', '0 0 30 30');
      svg.setAttribute('width', '30');
      svg.setAttribute('height', '30');
      const bgRing = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      bgRing.setAttribute('cx', '15');
      bgRing.setAttribute('cy', '15');
      bgRing.setAttribute('r', '12.5');
      bgRing.setAttribute('fill', 'none');
      bgRing.setAttribute('stroke', 'rgba(20,12,8,0.72)');
      bgRing.setAttribute('stroke-width', '3.8');
      const fgArc = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      fgArc.setAttribute('cx', '15');
      fgArc.setAttribute('cy', '15');
      fgArc.setAttribute('r', '12.5');
      fgArc.setAttribute('fill', 'none');
      fgArc.setAttribute('stroke', '#82e8d4');
      fgArc.setAttribute('stroke-width', '2.5');
      fgArc.setAttribute('transform', 'rotate(-90 15 15)');
      const circ = 2 * Math.PI * 12.5;
      fgArc.setAttribute('stroke-dasharray', String(circ));
      fgArc.setAttribute('stroke-dashoffset', String(circ));
      svg.appendChild(bgRing);
      svg.appendChild(fgArc);
      ref.appendChild(svg);
      this.diegeticLayer.appendChild(ref);
      this.dReforms.push({ root: ref, arc: fgArc });

      const kb = document.createElement('div');
      kb.className = 'd-kiln-badge';
      kb.hidden = true;
      kb.textContent = 'KILN · E';
      const dotR = document.createElement('span');
      dotR.className = 'd-kiln-dot repair';
      dotR.hidden = true;
      const dotA = document.createElement('span');
      dotA.className = 'd-kiln-dot afford';
      dotA.hidden = true;
      kb.appendChild(dotR);
      kb.appendChild(dotA);
      this.diegeticLayer.appendChild(kb);
      this.dKilnBadges.push({ root: kb, dotRepair: dotR, dotAfford: dotA });
    }

    for (let i = 0; i < 16; i += 1) {
      const c = document.createElement('div');
      c.className = 'd-callout';
      c.hidden = true;
      this.diegeticLayer.appendChild(c);
      this.dCallouts.push(c);
    }

    const banner = document.createElement('div');
    banner.className = 'd-opening-banner';
    banner.textContent = 'HOLD THE TERRACE  ·  BREAK THE WARDEN';
    banner.hidden = true;
    this.diegeticLayer.appendChild(banner);
    this.dOpeningBanner = banner;

    const bossWrap = document.createElement('div');
    bossWrap.className = 'd-boss-wrap';
    bossWrap.hidden = true;
    const bossBar = document.createElement('div');
    bossBar.className = 'd-boss-bar';
    const bossFill = document.createElement('div');
    bossFill.className = 'd-boss-fill';
    bossBar.appendChild(bossFill);
    for (const frac of ['33%', '66%']) {
      const notch = document.createElement('div');
      notch.className = 'd-boss-notch';
      notch.style.left = frac;
      bossBar.appendChild(notch);
    }
    const bossLabel = document.createElement('div');
    bossLabel.className = 'd-boss-label';
    bossBar.appendChild(bossLabel);
    const bossTag = document.createElement('div');
    bossTag.className = 'd-boss-tag';
    bossTag.hidden = true;
    bossWrap.appendChild(bossBar);
    bossWrap.appendChild(bossTag);
    this.diegeticLayer.appendChild(bossWrap);
    this.dBossWrap = bossWrap;
    this.dBossFill = bossFill;
    this.dBossLabel = bossLabel;
    this.dBossTag = bossTag;

    for (let i = 0; i < 3; i += 1) {
      const root = document.createElement('div');
      root.className = 'd-chevron';
      root.hidden = true;
      const text = document.createElement('span');
      const arrow = document.createElement('span');
      arrow.className = 'd-chevron-arrow';
      root.appendChild(text);
      root.appendChild(arrow);
      this.diegeticLayer.appendChild(root);
      this.dChevrons.push({ root, text, arrow });
    }

    // Compile programs
    this.courtyardProg = createProgram(gl, COURTYARD_VERT, COURTYARD_FRAG);
    this.courtyardBakeProg = createProgram(gl, COURTYARD_VERT, COURTYARD_BAKE_FRAG);
    this.spriteProg = createProgram(gl, SPRITE_VERT, SPRITE_FRAG);
    this.sdfProg = createProgram(gl, SDF_VERT, SDF_FRAG);

    const bTex = gl.createTexture();
    if (!bTex) throw new Error('WebGL2 baked courtyard texture init failed');
    this.bakedCourtyardTex = bTex;
    gl.bindTexture(gl.TEXTURE_2D, bTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([122, 74, 52, 0]));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

    // Courtyard fullscreen quad VAO
    const cv = gl.createVertexArray();
    const cb = gl.createBuffer();
    if (!cv || !cb) throw new Error('WebGL2 VAO/VBO init failed');
    this.courtyardVao = cv;
    gl.bindVertexArray(cv);
    gl.bindBuffer(gl.ARRAY_BUFFER, cb);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW,
    );
    const cPos = gl.getAttribLocation(this.courtyardProg, 'a_pos');
    gl.enableVertexAttribArray(cPos);
    gl.vertexAttribPointer(cPos, 2, gl.FLOAT, false, 0, 0);

    this.courtyardLocs = {
      res: gl.getUniformLocation(this.courtyardProg, 'u_res'),
      cam: gl.getUniformLocation(this.courtyardProg, 'u_cam'),
      scale: gl.getUniformLocation(this.courtyardProg, 'u_scale'),
      bakeHalf: gl.getUniformLocation(this.courtyardProg, 'u_bakeHalf'),
      time: gl.getUniformLocation(this.courtyardProg, 'u_time'),
      hasLights: gl.getUniformLocation(this.courtyardProg, 'u_hasLights'),
      baked: gl.getUniformLocation(this.courtyardProg, 'u_baked'),
      lime: gl.getUniformLocation(this.courtyardProg, 'u_lime'),
      kilns: gl.getUniformLocation(this.courtyardProg, 'u_kilns'),
      pillars: gl.getUniformLocation(this.courtyardProg, 'u_pillars'),
      bossLight: gl.getUniformLocation(this.courtyardProg, 'u_bossLight'),
      flashLight: gl.getUniformLocation(this.courtyardProg, 'u_flashLight'),
    };

    // Sprite batch VAO (12 floats per vertex: pos2, uv2, tint4, fx4)
    const sv = gl.createVertexArray();
    const sb = gl.createBuffer();
    if (!sv || !sb) throw new Error('WebGL2 sprite VAO init failed');
    this.spriteVao = sv;
    this.spriteVbo = sb;
    gl.bindVertexArray(sv);
    gl.bindBuffer(gl.ARRAY_BUFFER, sb);
    gl.bufferData(gl.ARRAY_BUFFER, this.spriteBuf.byteLength, gl.DYNAMIC_DRAW);
    const sStride = 12 * 4;
    const sPos = gl.getAttribLocation(this.spriteProg, 'a_pos');
    const sUv = gl.getAttribLocation(this.spriteProg, 'a_uv');
    const sTint = gl.getAttribLocation(this.spriteProg, 'a_tint');
    const sFx = gl.getAttribLocation(this.spriteProg, 'a_fx');
    gl.enableVertexAttribArray(sPos);
    gl.vertexAttribPointer(sPos, 2, gl.FLOAT, false, sStride, 0);
    gl.enableVertexAttribArray(sUv);
    gl.vertexAttribPointer(sUv, 2, gl.FLOAT, false, sStride, 8);
    gl.enableVertexAttribArray(sTint);
    gl.vertexAttribPointer(sTint, 4, gl.FLOAT, false, sStride, 16);
    gl.enableVertexAttribArray(sFx);
    gl.vertexAttribPointer(sFx, 4, gl.FLOAT, false, sStride, 32);

    this.spriteLocs = {
      res: gl.getUniformLocation(this.spriteProg, 'u_res'),
      cam: gl.getUniformLocation(this.spriteProg, 'u_cam'),
      scale: gl.getUniformLocation(this.spriteProg, 'u_scale'),
      tex: gl.getUniformLocation(this.spriteProg, 'u_tex'),
      texSize: gl.getUniformLocation(this.spriteProg, 'u_texSize'),
      time: gl.getUniformLocation(this.spriteProg, 'u_time'),
    };

    // SDF batch VAO (12 floats per vertex: pos2, local2, color4, params4)
    const dv = gl.createVertexArray();
    const db = gl.createBuffer();
    if (!dv || !db) throw new Error('WebGL2 SDF VAO init failed');
    this.sdfVao = dv;
    this.sdfVbo = db;
    gl.bindVertexArray(dv);
    gl.bindBuffer(gl.ARRAY_BUFFER, db);
    gl.bufferData(gl.ARRAY_BUFFER, this.sdfBuf.byteLength, gl.DYNAMIC_DRAW);
    const dPos = gl.getAttribLocation(this.sdfProg, 'a_pos');
    const dLoc = gl.getAttribLocation(this.sdfProg, 'a_local');
    const dCol = gl.getAttribLocation(this.sdfProg, 'a_color');
    const dPar = gl.getAttribLocation(this.sdfProg, 'a_params');
    gl.enableVertexAttribArray(dPos);
    gl.vertexAttribPointer(dPos, 2, gl.FLOAT, false, sStride, 0);
    gl.enableVertexAttribArray(dLoc);
    gl.vertexAttribPointer(dLoc, 2, gl.FLOAT, false, sStride, 8);
    gl.enableVertexAttribArray(dCol);
    gl.vertexAttribPointer(dCol, 4, gl.FLOAT, false, sStride, 16);
    gl.enableVertexAttribArray(dPar);
    gl.vertexAttribPointer(dPar, 4, gl.FLOAT, false, sStride, 32);

    this.sdfLocs = {
      res: gl.getUniformLocation(this.sdfProg, 'u_res'),
      cam: gl.getUniformLocation(this.sdfProg, 'u_cam'),
      scale: gl.getUniformLocation(this.sdfProg, 'u_scale'),
      screenSpace: gl.getUniformLocation(this.sdfProg, 'u_screenSpace'),
    };

    gl.bindVertexArray(null);
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

    this.fallbackTex = createWhiteFallbackTexture(gl);
    const transparent = gl.createTexture();
    if (!transparent) throw new Error('createTexture failed');
    gl.bindTexture(gl.TEXTURE_2D, transparent);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      1,
      1,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      new Uint8Array([0, 0, 0, 0]),
    );
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.mosaicTex = transparent;

    this.resize();
    this.ready = loadBakedAssets()
      .then((loaded) => {
        this.assets = loaded;
        this.uploadTextures(loaded);
      })
      .catch((err) => {
        console.error('[SunlitWebGL2Renderer] Failed to load atlases:', err);
      });
  }

  private uploadTextures(loaded: LoadedBakedAssets): void {
    const gl = this.gl;
    const keys = Object.keys(loaded.images) as AtlasTextureKey[];
    for (const key of keys) {
      const img = loaded.images[key];
      const tex = gl.createTexture();
      if (!tex) continue;
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 0);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      const isTile = key === 'terracotta_floor' || key === 'limestone_apron';
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, isTile ? gl.REPEAT : gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, isTile ? gl.REPEAT : gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, isTile ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      if (isTile) gl.generateMipmap(gl.TEXTURE_2D);
      this.textures[key] = { tex, width: img.naturalWidth || img.width, height: img.naturalHeight || img.height };
    }

    // Crop dedicated plaza_mosaic texture from atlas_actors for clean direct sampling in courtyard shader
    const mosaicFrame = loaded.manifest.frames['plaza_mosaic'];
    if (mosaicFrame) {
      const [sx, sy, sw, sh] = mosaicFrame.px;
      const off = document.createElement('canvas');
      off.width = sw;
      off.height = sh;
      const octx = off.getContext('2d');
      if (octx) {
        octx.drawImage(loaded.images.atlas_actors, sx, sy, sw, sh, 0, 0, sw, sh);
        gl.bindTexture(gl.TEXTURE_2D, this.mosaicTex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, off);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.generateMipmap(gl.TEXTURE_2D);
      }
    }
  }

  public resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    const width = Math.max(320, Math.floor(rect.width || window.innerWidth || 1280));
    const height = Math.max(240, Math.floor(rect.height || window.innerHeight || 800));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.cssWidth = width;
    this.cssHeight = height;
    this.canvas.width = Math.floor(width * dpr);
    this.canvas.height = Math.floor(height * dpr);
    this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
  }

  public resetCosmetics(): void {
    this.bursts = [];
    this.decals = [];
    this.callouts = [];
    this.enemyFlashUntil.clear();
    this.guardianFlashUntil.clear();
    this.guardianPulseUntil.clear();
    this.pillarPulseUntil.clear();
    this.heroHitFlashUntil = -1;
    this.heroVignetteFlashUntil = -1;
    this.shakePower = 0;
    this.shakeUntilTick = -1;
    this.shakeDuration = 1;
    this.camX = 0;
    this.camY = 0;
    this.camInitialized = false;
    this.lastRenderTick = -1;
  }

  private addShake(tick: number, power: number, durationTicks: number): void {
    const currentRem =
      this.shakeUntilTick > tick
        ? this.shakePower * ((this.shakeUntilTick - tick) / Math.max(1, this.shakeDuration))
        : 0;
    if (power >= currentRem) {
      this.shakePower = power;
      this.shakeDuration = Math.max(4, durationTicks);
      this.shakeUntilTick = tick + this.shakeDuration;
    }
  }

  private pushCallout(
    x: number,
    y: number,
    text: string,
    color: string,
    tick: number,
    scale: number,
  ): void {
    let cy = y;
    for (let iter = 0; iter < 4; iter += 1) {
      const hit = this.callouts.some((c) => Math.abs(c.x - x) < 96 && Math.abs(c.y - cy) < 24);
      if (!hit) break;
      cy -= 24;
    }
    this.callouts.push({
      id: this.burstIdSeq++,
      x,
      y: cy,
      text,
      color,
      bornTick: tick,
      lifeTicks: 48,
      scale,
    });
  }

  public ingestSimEvents(events: readonly SimEvent[], tick: number): void {
    if (tick < this.lastRenderTick) this.resetCosmetics();
    for (let i = 0; i < events.length; i += 1) {
      const ev = events[i];
      if (!ev) continue;
      const created = createBurstsFromSimEvent(ev, tick, () => this.burstIdSeq++);
      for (let b = 0; b < created.length; b += 1) {
        const item = created[b];
        if (item) this.bursts.push(item);
      }
      switch (ev.type) {
        case 'enemy_hit':
          this.enemyFlashUntil.set(ev.enemyId, tick + 7);
          break;
        case 'enemy_killed':
          this.decals.push({
            id: this.burstIdSeq++,
            x: ev.x,
            y: ev.y,
            bornTick: tick,
            lifeTicks: ev.role === 'heavy' || ev.role === 'boss' ? 260 : 160,
            radius: ev.role === 'boss' ? 48 : ev.role === 'heavy' ? 32 : 16,
            kind: 'shards',
          });
          if (ev.role === 'heavy') this.addShake(tick, 6, 10);
          break;
        case 'chorus_strike':
          if (ev.isFull) this.addShake(tick, 5.2, 10);
          break;
        case 'guardian_attack':
          this.guardianPulseUntil.set(ev.guardianId, tick + 12);
          break;
        case 'guardian_crack':
          this.guardianFlashUntil.set(ev.guardianId, tick + 10);
          this.addShake(tick, 3.2, 8);
          break;
        case 'guardian_shatter': {
          const def = GUARDIAN_CATALOG[ev.guardianKind];
          this.guardianFlashUntil.set(ev.guardianId, tick + 14);
          this.addShake(tick, 7.5, 14);
          this.decals.push({
            id: this.burstIdSeq++,
            x: ev.x,
            y: ev.y,
            bornTick: tick,
            lifeTicks: 260,
            radius: 34,
            kind: 'shards',
          });
          this.pushCallout(ev.x, ev.y, 'SHATTER!', ev.gilded ? '#ffdf5e' : def.highlight, tick, 1.16);
          break;
        }
        case 'guardian_reform':
          this.guardianPulseUntil.set(ev.guardianId, tick + 16);
          this.pushCallout(ev.x, ev.y, 'REFORMED!', '#c8f8ec', tick, 1.08);
          break;
        case 'hero_crack':
          this.heroHitFlashUntil = tick + 16;
          this.heroVignetteFlashUntil = tick + 28;
          this.addShake(tick, 9.5, 16);
          break;
        case 'hero_down':
          this.heroHitFlashUntil = tick + 30;
          this.heroVignetteFlashUntil = tick + 45;
          this.addShake(tick, 14, 22);
          break;
        case 'heavy_slam':
          this.decals.push({
            id: this.burstIdSeq++,
            x: ev.targetX,
            y: ev.targetY,
            bornTick: tick,
            lifeTicks: 220,
            radius: ev.role === 'boss' ? 66 : 52,
            kind: 'scorch',
          });
          this.addShake(tick, ev.role === 'boss' ? 11 : 7.5, 15);
          break;
        case 'heavy_interrupt':
          this.addShake(tick, 8.5, 14);
          this.pushCallout(ev.x, ev.y, 'INTERRUPT!', '#fff8d4', tick, 1.28);
          break;
        case 'combo_trigger':
          if (ev.combo === 'flash_kiln') {
            this.decals.push({
              id: this.burstIdSeq++,
              x: ev.x,
              y: ev.y,
              bornTick: tick,
              lifeTicks: 220,
              radius: 48,
              kind: 'scorch',
            });
            this.addShake(tick, 7.2, 12);
            this.pushCallout(ev.x, ev.y, 'FLASH-KILN!', '#ffb95e', tick, 1.24);
          } else if (ev.combo === 'steam') {
            this.addShake(tick, 4.5, 9);
            this.pushCallout(ev.x, ev.y, 'STEAM!', '#bff6ff', tick, 1.15);
          } else {
            this.addShake(tick, 4.0, 8);
            this.pushCallout(ev.x, ev.y, 'BRITTLE!', '#9eeaff', tick, 1.12);
          }
          break;
        case 'pillar_pulse':
          this.pillarPulseUntil.set(ev.pillarId, tick + 18);
          this.pushCallout(ev.x, ev.y, 'ECHO!', '#90f5e6', tick, 1.1);
          break;
        case 'kiln_ring':
          this.addShake(tick, 6.5, 14);
          break;
        case 'gild_fuse':
          if (ev.guardianId > 0) this.guardianPulseUntil.set(ev.guardianId, tick + 22);
          this.addShake(tick, 8.0, 14);
          this.pushCallout(ev.x, ev.y, 'GILD-FUSED!', '#ffdf5e', tick, 1.32);
          break;
        case 'boss_arrive':
          this.addShake(tick, 12, 22);
          this.pushCallout(ev.x, ev.y, 'KILN-WARDEN!', '#ff9688', tick, 1.34);
          break;
        case 'boss_break':
          this.addShake(tick, 10.5, 18);
          this.decals.push({
            id: this.burstIdSeq++,
            x: ev.x,
            y: ev.y,
            bornTick: tick,
            lifeTicks: 280,
            radius: 44,
            kind: 'shards',
          });
          this.pushCallout(ev.x, ev.y, 'CARAPACE BREAK!', '#ffe5a8', tick, 1.24);
          break;
        case 'victory':
          this.addShake(tick, 9, 20);
          this.pushCallout(ev.x, ev.y, 'WARDEN SHATTERED!', '#fff4bd', tick, 1.38);
          break;
        default:
          break;
      }
    }
    if (this.bursts.length > 140) this.bursts = this.bursts.slice(-140);
    if (this.decals.length > 26) this.decals = this.decals.slice(-26);
    if (this.callouts.length > 12) this.callouts = this.callouts.slice(-12);
  }

  private pruneCosmetics(tick: number): void {
    if (tick < this.lastRenderTick) this.resetCosmetics();
    this.lastRenderTick = tick;
    this.bursts = this.bursts.filter((b) => tick >= b.bornTick && tick - b.bornTick < b.lifeTicks);
    this.decals = this.decals.filter((d) => tick >= d.bornTick && tick - d.bornTick < d.lifeTicks);
    this.callouts = this.callouts.filter((c) => tick >= c.bornTick && tick - c.bornTick < c.lifeTicks);
    for (const [id, until] of this.enemyFlashUntil) if (until <= tick) this.enemyFlashUntil.delete(id);
    for (const [id, until] of this.guardianFlashUntil) if (until <= tick) this.guardianFlashUntil.delete(id);
    for (const [id, until] of this.guardianPulseUntil) if (until <= tick) this.guardianPulseUntil.delete(id);
    for (const [id, until] of this.pillarPulseUntil) if (until <= tick) this.pillarPulseUntil.delete(id);
  }

  private getFlash01(untilTick: number | undefined, currentTick: number, span: number): number {
    if (untilTick === undefined || untilTick <= currentTick) return 0;
    return Math.max(0, Math.min(1, (untilTick - currentTick) / Math.max(1, span)));
  }

  private getShakeOffset(tick: number): { x: number; y: number } {
    if (this.shakeUntilTick <= tick || this.shakePower <= 0.05) return { x: 0, y: 0 };
    const frac = Math.max(0, Math.min(1, (this.shakeUntilTick - tick) / Math.max(1, this.shakeDuration)));
    const amp = this.shakePower * frac * frac;
    const angle = tick * 2.39996 + this.shakePower;
    return { x: Math.cos(angle) * amp, y: Math.sin(angle * 1.31) * amp };
  }

  // Push one SDF quad into sdfBuf (cursor returned)
  private pushSdfQuad(
    cursor: number,
    cx: number,
    cy: number,
    halfW: number,
    halfH: number,
    angleRad: number,
    r: number,
    g: number,
    b: number,
    a: number,
    kind: number,
    p1 = 0,
    p2 = 0,
    p3 = 0,
  ): number {
    if (cursor + 72 > this.sdfBuf.length) return cursor;
    const ca = Math.cos(angleRad);
    const sa = Math.sin(angleRad);
    const buf = this.sdfBuf;

    const write = (idx: number, lx: number, ly: number): void => {
      const wx = cx + lx * halfW * ca - ly * halfH * sa;
      const wy = cy + lx * halfW * sa + ly * halfH * ca;
      buf[idx] = wx;
      buf[idx + 1] = wy;
      buf[idx + 2] = lx;
      buf[idx + 3] = ly;
      buf[idx + 4] = r;
      buf[idx + 5] = g;
      buf[idx + 6] = b;
      buf[idx + 7] = a;
      buf[idx + 8] = kind;
      buf[idx + 9] = p1;
      buf[idx + 10] = p2;
      buf[idx + 11] = p3;
    };

    write(cursor, -1, -1);
    write(cursor + 12, 1, -1);
    write(cursor + 24, -1, 1);
    write(cursor + 36, -1, 1);
    write(cursor + 48, 1, -1);
    write(cursor + 60, 1, 1);
    return cursor + 72;
  }

  private pushRibbonSeg(
    cursor: number,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    halfWidth: number,
    r: number,
    g: number,
    b: number,
    a: number,
    coreFrac: number,
  ): number {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len = Math.hypot(dx, dy);
    if (len < 0.5) return cursor;
    return this.pushSdfQuad(
      cursor,
      (x0 + x1) * 0.5,
      (y0 + y1) * 0.5,
      len * 0.5,
      halfWidth,
      Math.atan2(dy, dx),
      r,
      g,
      b,
      a,
      7,
      coreFrac,
    );
  }

  private flushSdf(
    cursor: number,
    camX: number,
    camY: number,
    scale: number,
    additive: boolean,
    screenSpace = false,
  ): void {
    if (cursor <= 0) return;
    const gl = this.gl;
    gl.useProgram(this.sdfProg);
    gl.bindVertexArray(this.sdfVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.sdfVbo);
    gl.bufferData(gl.ARRAY_BUFFER, this.sdfBuf.subarray(0, cursor), gl.STREAM_DRAW);
    gl.uniform2f(this.sdfLocs.res, this.cssWidth, this.cssHeight);
    gl.uniform2f(this.sdfLocs.cam, camX, camY);
    gl.uniform1f(this.sdfLocs.scale, scale);
    gl.uniform1f(this.sdfLocs.screenSpace, screenSpace ? 1.0 : 0.0);
    if (additive) gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    else gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArrays(gl.TRIANGLES, 0, cursor / 12);
    if (additive) gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  }

  private flushSpriteBatch(
    cmds: SpriteDrawCmd[],
    camX: number,
    camY: number,
    scale: number,
    timeSec: number,
  ): void {
    if (cmds.length === 0) return;
    const gl = this.gl;
    gl.useProgram(this.spriteProg);
    gl.bindVertexArray(this.spriteVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.spriteVbo);
    gl.uniform2f(this.spriteLocs.res, this.cssWidth, this.cssHeight);
    gl.uniform2f(this.spriteLocs.cam, camX, camY);
    gl.uniform1f(this.spriteLocs.scale, scale);
    gl.uniform1f(this.spriteLocs.time, timeSec);
    gl.uniform1i(this.spriteLocs.tex, 0);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.activeTexture(gl.TEXTURE0);

    let i = 0;
    while (i < cmds.length) {
      let cursor = 0;
      const runs: Array<{ texEntry: GpuTextureEntry; startVert: number; countVert: number }> = [];

      while (i < cmds.length) {
        const c = cmds[i];
        if (!c) {
          i += 1;
          continue;
        }
        const texEntry = this.textures[c.atlasKey];
        if (!texEntry) {
          i += 1;
          continue;
        }
        if (cursor + 72 > this.spriteBuf.length) break;

        const hw = c.drawW * 0.5;
        const anchorOffY = c.drawH * c.frame.anchorY;
        const topY = -anchorOffY;
        const botY = c.drawH - anchorOffY;
        const u0 = c.flipX ? c.frame.u1 : c.frame.u0;
        const u1 = c.flipX ? c.frame.u0 : c.frame.u1;
        const v0 = c.frame.v0;
        const v1 = c.frame.v1;
        const ca = Math.cos(c.tiltRad);
        const sa = Math.sin(c.tiltRad);
        const isShadow = c.mode === 1;
        // Directional Mediterranean sun (+0.46, +0.24 oblique cast shadow skew!)
        const skewTopX = isShadow ? c.drawH * 0.44 : 0;
        const skewBotX = isShadow ? c.drawH * 0.04 : 0;
        const shadTopY = isShadow ? topY * 0.42 : topY;
        const shadBotY = isShadow ? botY * 0.42 : botY;

        const write = (idx: number, lx: number, ly: number, u: number, v: number): void => {
          const sx = lx + (ly < 0 ? skewTopX : skewBotX);
          const sy = ly < 0 ? shadTopY : shadBotY;
          const wx = c.cx + sx * ca - sy * sa;
          const wy = c.footY + sx * sa + sy * ca;
          this.spriteBuf[idx] = wx;
          this.spriteBuf[idx + 1] = wy;
          this.spriteBuf[idx + 2] = u;
          this.spriteBuf[idx + 3] = v;
          this.spriteBuf[idx + 4] = c.r;
          this.spriteBuf[idx + 5] = c.g;
          this.spriteBuf[idx + 6] = c.b;
          this.spriteBuf[idx + 7] = c.a;
          this.spriteBuf[idx + 8] = c.flash01;
          this.spriteBuf[idx + 9] = c.gilded01;
          this.spriteBuf[idx + 10] = c.crackFrac01;
          this.spriteBuf[idx + 11] = c.mode;
        };

        const startVert = cursor / 12;
        write(cursor, -hw, topY, u0, v0);
        write(cursor + 12, hw, topY, u1, v0);
        write(cursor + 24, -hw, botY, u0, v1);
        write(cursor + 36, -hw, botY, u0, v1);
        write(cursor + 48, hw, topY, u1, v0);
        write(cursor + 60, hw, botY, u1, v1);
        cursor += 72;

        const lastRun = runs[runs.length - 1];
        if (lastRun && lastRun.texEntry === texEntry) {
          lastRun.countVert += 6;
        } else {
          runs.push({ texEntry, startVert, countVert: 6 });
        }
        i += 1;
      }

      if (cursor > 0) {
        gl.bufferData(gl.ARRAY_BUFFER, this.spriteBuf.subarray(0, cursor), gl.STREAM_DRAW);
        let boundTex: WebGLTexture | null = null;
        for (const run of runs) {
          if (boundTex !== run.texEntry.tex) {
            boundTex = run.texEntry.tex;
            gl.bindTexture(gl.TEXTURE_2D, run.texEntry.tex);
            gl.uniform2f(this.spriteLocs.texSize, run.texEntry.width, run.texEntry.height);
          }
          gl.drawArrays(gl.TRIANGLES, run.startVert, run.countVert);
        }
      }
    }
  }

  public render(state: RenderState): void {
    const dtTicks = this.lastRenderTick >= 0 && state.tick >= this.lastRenderTick
      ? Math.min(180, Math.max(1, state.tick - this.lastRenderTick))
      : 1;
    this.pruneCosmetics(state.tick);
    const gl = this.gl;
    const w = this.cssWidth;
    const h = this.cssHeight;
    const timeSec = state.tick / 60;
    const halfW = state.arena.halfWidth;
    const halfH = state.arena.halfHeight;

    const scale = Math.min(w / 1160, h / 740);
    const halfViewW = (w * 0.5) / scale;
    const halfViewH = (h * 0.5) / scale;

    const marginX = 115;
    const marginTop = 165;
    const marginBottom = 115;
    const minCamX = Math.min(0, -(halfW + marginX - halfViewW));
    const maxCamX = Math.max(0, halfW + marginX - halfViewW);
    const minCamY = Math.min(0, -(halfH + marginTop - halfViewH));
    const maxCamY = Math.max(0, halfH + marginBottom - halfViewH);

    // Smart camera framing:
    // - On Title screen: center Hero/Band/Plaza cleanly inside open showcase window!
    // - During active Boss fights: frame midpoint so towering Kiln-Warden stays strictly below the top HUD/HP bar!
    let targetCamX = state.hero.x;
    let targetCamY = state.hero.y;
    if (state.phase === 'title') {
      targetCamX = 0;
      targetCamY = -28;
    } else if (state.boss.spawned && !state.boss.defeated) {
      const bossEntity = state.enemies.find((e) => e.role === 'boss');
      if (bossEntity) {
        const dxB = bossEntity.x - state.hero.x;
        const dyB = bossEntity.y - state.hero.y;
        const biasX = Math.max(-220, Math.min(220, dxB * 0.45));
        const biasY = Math.max(-260, Math.min(200, dyB * 0.52 - (dyB < 40 ? 48 : 0)));
        targetCamX += biasX;
        targetCamY += biasY;
      }
    }
    targetCamX = Math.max(minCamX, Math.min(maxCamX, targetCamX));
    targetCamY = Math.max(minCamY, Math.min(maxCamY, targetCamY));

    if (
      !this.camInitialized ||
      state.tick <= 1 ||
      state.phase === 'title' ||
      dtTicks >= 20 ||
      Math.hypot(targetCamX - this.camX, targetCamY - this.camY) > 400
    ) {
      this.camX = targetCamX;
      this.camY = targetCamY;
      this.camInitialized = true;
    } else {
      const alpha = 1 - Math.pow(0.86, dtTicks);
      this.camX += (targetCamX - this.camX) * alpha;
      this.camY += (targetCamY - this.camY) * alpha;
    }

    const shake = this.getShakeOffset(state.tick);
    const camX = this.camX - shake.x;
    const camY = this.camY - shake.y;

    // -----------------------------------------------------------------------
    // Pass 1: Pre-baked static courtyard FBO + fast live caustics & point lights
    // -----------------------------------------------------------------------
    const bakeKey = `${halfW}x${halfH}:${this.textures.terracotta_floor ? 1 : 0}:${this.textures.limestone_apron ? 1 : 0}`;
    if (this.bakedCourtyardKey !== bakeKey) {
      const fboW = 2048;
      const fboH = 1440;
      const fbo = gl.createFramebuffer();
      gl.bindTexture(gl.TEXTURE_2D, this.bakedCourtyardTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, fboW, fboH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.bakedCourtyardTex, 0);
      gl.viewport(0, 0, fboW, fboH);
      gl.disable(gl.BLEND);
      gl.useProgram(this.courtyardBakeProg);
      gl.bindVertexArray(this.courtyardVao);
      gl.uniform2f(gl.getUniformLocation(this.courtyardBakeProg, 'u_bakeHalf'), this.bakeHalfW, this.bakeHalfH);
      gl.uniform2f(gl.getUniformLocation(this.courtyardBakeProg, 'u_halfArena'), halfW, halfH);
      const bkKilns = new Float32Array(16);
      for (let i = 0; i < 4; i += 1) {
        const k = state.kilns[i];
        if (!k) continue;
        bkKilns[i * 4] = k.x;
        bkKilns[i * 4 + 1] = k.y;
      }
      gl.uniform4fv(gl.getUniformLocation(this.courtyardBakeProg, 'u_kilns'), bkKilns);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.textures.terracotta_floor?.tex ?? this.fallbackTex);
      gl.uniform1i(gl.getUniformLocation(this.courtyardBakeProg, 'u_terra'), 0);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this.textures.limestone_apron?.tex ?? this.fallbackTex);
      gl.uniform1i(gl.getUniformLocation(this.courtyardBakeProg, 'u_lime'), 1);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, this.mosaicTex);
      gl.uniform1i(gl.getUniformLocation(this.courtyardBakeProg, 'u_mosaic'), 2);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.deleteFramebuffer(fbo);
      gl.viewport(0, 0, this.canvas.width, this.canvas.height);
      this.bakedCourtyardKey = bakeKey;
    }

    gl.useProgram(this.courtyardProg);
    gl.bindVertexArray(this.courtyardVao);
    gl.disable(gl.BLEND);
    gl.uniform2f(this.courtyardLocs.res, w, h);
    gl.uniform2f(this.courtyardLocs.cam, camX, camY);
    gl.uniform1f(this.courtyardLocs.scale, scale);
    gl.uniform2f(this.courtyardLocs.bakeHalf, this.bakeHalfW, this.bakeHalfH);
    gl.uniform1f(this.courtyardLocs.time, timeSec);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.bakedCourtyardTex);
    gl.uniform1i(this.courtyardLocs.baked, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.textures.limestone_apron?.tex ?? this.fallbackTex);
    gl.uniform1i(this.courtyardLocs.lime, 1);

    let hasLights = false;
    const kilnData = new Float32Array(16);
    for (let i = 0; i < 4; i += 1) {
      const k = state.kilns[i];
      if (!k) continue;
      kilnData[i * 4] = k.x;
      kilnData[i * 4 + 1] = k.y;
      kilnData[i * 4 + 2] = state.economy.kilnHeat01;
      const wVal = state.economy.kilnHot
        ? 0.90 + 0.10 * Math.sin(timeSec * 4.2 + i * 1.7)
        : state.economy.kilnHeat01 > 0.25
          ? state.economy.kilnHeat01 * 0.25
          : 0.0;
      if (wVal > 0.1) hasLights = true;
      kilnData[i * 4 + 3] = wVal;
    }
    gl.uniform4fv(this.courtyardLocs.kilns, kilnData);

    const pillarData = new Float32Array(16);
    for (let i = 0; i < 4; i += 1) {
      const p = state.pillars[i];
      if (!p) continue;
      const pp = this.getFlash01(this.pillarPulseUntil.get(p.id), state.tick, 18);
      if (pp > 0.05) hasLights = true;
      pillarData[i * 4] = p.x;
      pillarData[i * 4 + 1] = p.y;
      pillarData[i * 4 + 2] = pp;
      pillarData[i * 4 + 3] = 1.0;
    }
    gl.uniform4fv(this.courtyardLocs.pillars, pillarData);

    const bossEnt = state.boss.spawned && !state.boss.defeated
      ? state.enemies.find((e) => e.role === 'boss')
      : undefined;
    if (bossEnt) hasLights = true;
    gl.uniform4f(
      this.courtyardLocs.bossLight,
      bossEnt?.x ?? 0,
      bossEnt?.y ?? -halfH,
      bossEnt ? (state.boss.staggered ? 0.9 : 0.65) : 0.0,
      state.boss.staggered ? 1.0 : 0.0,
    );

    const strikeAge = state.tick - state.chorus.lastStrikeTick;
    const strikeLight = strikeAge >= 0 && strikeAge < 18 ? 1.0 - strikeAge / 18 : 0.0;
    if (strikeLight > 0.01) hasLights = true;
    gl.uniform4f(
      this.courtyardLocs.flashLight,
      state.hero.x,
      state.hero.y,
      strikeLight * 0.85,
      195,
    );
    gl.uniform1f(this.courtyardLocs.hasLights, hasLights ? 1.0 : 0.0);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.enable(gl.BLEND);

    // -----------------------------------------------------------------------
    // Pass 2: Ground-Space Decals, Telegraphs, Chorus Ribbon & Hero Locator
    // -----------------------------------------------------------------------
    let gCur = 0;
    // Aftermath decals (fast fading, strictly beneath crimson telegraphs!)
    for (const d of this.decals) {
      const age = state.tick - d.bornTick;
      const life = Math.max(1, d.lifeTicks);
      const fade = Math.max(0, 1 - age / life);
      if (d.kind === 'scorch') {
        gCur = this.pushSdfQuad(gCur, d.x, d.y, d.radius, d.radius * 0.82, 0, 0.14, 0.08, 0.06, fade * 0.42, 0, 1.3);
      } else {
        gCur = this.pushSdfQuad(gCur, d.x, d.y, d.radius * 0.72, d.radius * 0.48, d.id * 0.7, 0.24, 0.19, 0.16, fade * 0.36, 6);
      }
    }

    // Kiln hot ring / warm aura indicator on ground
    for (const k of state.kilns) {
      if (state.economy.kilnHot) {
        const pulse = 1 + Math.sin(state.tick * 0.14 + k.id) * 0.06;
        gCur = this.pushSdfQuad(gCur, k.x, k.y + 8, 68 * pulse, 52 * pulse, 0, 1.0, 0.66, 0.20, 0.68, 1, 0.08, 12);
        gCur = this.pushSdfQuad(gCur, k.x, k.y + 8, 76, 58, 0, 1.0, 0.52, 0.12, 0.28, 0, 1.6);
      } else if (state.economy.kilnHeat01 >= 0.45) {
        const f = state.economy.kilnHeat01;
        gCur = this.pushSdfQuad(gCur, k.x, k.y + 8, 56, 44, 0, 0.92, 0.62, 0.28, 0.24 * f, 1, 0.06, 10);
      }
    }

    // Resonant Pillar turquoise aura ring
    for (const p of state.pillars) {
      const pp = this.getFlash01(this.pillarPulseUntil.get(p.id), state.tick, 18);
      gCur = this.pushSdfQuad(
        gCur,
        p.x,
        p.y + 6,
        52 + pp * 40,
        38 + pp * 30,
        0,
        0.34,
        0.90,
        0.94,
        0.24 + pp * 0.52,
        1,
        0.09,
        0,
      );
    }

    // Heavy & Boss Slam Telegraph Cones (crimson, clipped optically near arena)
    for (const e of state.enemies) {
      if ((e.role !== 'heavy' && e.role !== 'boss') || e.intent !== 'windup') continue;
      const aimAngle = Math.atan2(e.facingY, e.facingX);
      const halfArc = e.role === 'boss' ? 0.85 : 0.72;
      const range = e.role === 'boss' ? 215 : 175;
      gCur = this.pushSdfQuad(
        gCur,
        e.x,
        e.y,
        range,
        range,
        aimAngle,
        0.96,
        0.16,
        0.28,
        0.95,
        3,
        halfArc,
        e.windupProgress01,
      );
      // Aim lock dashed guide line
      gCur = this.pushRibbonSeg(gCur, e.x, e.y, e.targetX, e.targetY, 3.2, 1.0, 0.36, 0.44, 0.68, 0.38);
      if (e.interruptibleNow) {
        const pulse = 1 + Math.sin(state.tick * 0.32) * 0.08;
        gCur = this.pushSdfQuad(
          gCur,
          e.x,
          e.y + 8,
          (e.radius * 1.65 + 12) * pulse,
          (e.radius * 0.96 + 8) * pulse,
          0,
          1.0,
          0.96,
          0.82,
          0.92,
          1,
          0.11,
          12,
        );
      }
    }

    // Hero Tier-1 Ground Locator Ring (easiest object on screen to find!)
    const readyPulse = state.chorus.readyFull ? 1 + Math.sin(state.tick * 0.24) * 0.07 : 1;
    gCur = this.pushSdfQuad(
      gCur,
      state.hero.x,
      state.hero.y + 6,
      34 * readyPulse,
      21 * readyPulse,
      0,
      state.chorus.readyFull ? 1.0 : 0.86,
      state.chorus.readyFull ? 0.98 : 0.94,
      state.chorus.readyFull ? 0.88 : 1.0,
      state.chorus.readyFull ? 0.85 : 0.56,
      1,
      0.13,
      0,
    );

    // Charging Chorus Light braided curve ribbon connecting Hero -> 1 -> 2 -> ...
    if (state.chorus.mode === 'chorus') {
      const standing = state.guardians.filter((g) => !g.shattered);
      if (standing.length > 0) {
        const drawSeg = (x0: number, y0: number, x1: number, y1: number, frac: number, lit: boolean): void => {
          gCur = this.pushRibbonSeg(gCur, x0, y0, x1, y1, 2.5, 0.98, 0.94, 0.84, 0.16, 0.4);
          if (frac <= 0.02) return;
          const ex = x0 + (x1 - x0) * frac;
          const ey = y0 + (y1 - y0) * frac;
          const full = state.chorus.readyFull;
          gCur = this.pushRibbonSeg(
            gCur,
            x0,
            y0,
            ex,
            ey,
            full ? 6.8 : 4.8,
            full ? 1.0 : lit ? 0.98 : 0.62,
            full ? 0.97 : lit ? 0.90 : 0.84,
            full ? 0.82 : lit ? 0.72 : 0.96,
            full ? 0.88 : lit ? 0.76 : 0.62,
            0.34,
          );
          const beadT = ((state.tick * 0.032) % 1) * frac;
          gCur = this.pushSdfQuad(
            gCur,
            x0 + (x1 - x0) * beadT,
            y0 + (y1 - y0) * beadT,
            full ? 8.5 : 6.0,
            full ? 8.5 : 6.0,
            0,
            1.0,
            0.98,
            0.90,
            0.95,
            0,
            1.8,
          );
        };
        const g0 = standing[0];
        if (g0) drawSeg(state.hero.x, state.hero.y + 4, g0.x, g0.y + 4, g0.chargeFraction, g0.lit);
        for (let i = 1; i < standing.length; i += 1) {
          const prev = standing[i - 1];
          const cur = standing[i];
          if (prev && cur) drawSeg(prev.x, prev.y + 4, cur.x, cur.y + 4, cur.chargeFraction, cur.lit);
        }
      }
    }

    // Subtle soft ground shadows under standing guardians & enemies inside SDF buffer
    // (combined with oblique sprite cast shadows below for rock-solid grounding!)
    this.flushSdf(gCur, camX, camY, scale, false, false);

    // -----------------------------------------------------------------------
    // Pass 3: Y-Sorted Baked Painted Sprites + Oblique Sun Cast Shadows
    // -----------------------------------------------------------------------
    const litCmds: SpriteDrawCmd[] = [];
    const shadowCmds: SpriteDrawCmd[] = [];
    const frames = this.assets?.manifest.frames;

    if (frames) {
      const pushActor = (
        frameName: string,
        atlasKey: AtlasTextureKey,
        cx: number,
        footY: number,
        drawSize: number,
        opts?: {
          flipX?: boolean;
          tiltRad?: number;
          squashX?: number;
          squashY?: number;
          r?: number;
          g?: number;
          b?: number;
          a?: number;
          flash01?: number;
          gilded01?: number;
          crackFrac01?: number;
          mode?: number;
          castShadow?: boolean;
          shadowAlpha?: number;
          sortY?: number;
        },
      ): void => {
        const frame = frames[frameName];
        if (!frame) return;
        const dw = drawSize * (opts?.squashX ?? 1);
        const dh = drawSize * (opts?.squashY ?? 1);
        const flipX = opts?.flipX ?? false;
        const tilt = opts?.tiltRad ?? 0;
        const sy = opts?.sortY ?? footY;
        if (opts?.castShadow !== false) {
          shadowCmds.push({
            sortY: sy - 0.1,
            atlasKey,
            frame,
            cx,
            footY: footY + 1,
            drawW: dw * 1.02,
            drawH: dh * 0.92,
            flipX,
            tiltRad: tilt,
            r: 0.10,
            g: 0.08,
            b: 0.15,
            a: opts?.shadowAlpha ?? 0.34,
            flash01: 0,
            gilded01: 0,
            crackFrac01: 0,
            mode: 1,
          });
        }
        litCmds.push({
          sortY: sy,
          atlasKey,
          frame,
          cx,
          footY,
          drawW: dw,
          drawH: dh,
          flipX,
          tiltRad: tilt,
          r: opts?.r ?? 1,
          g: opts?.g ?? 1,
          b: opts?.b ?? 1,
          a: opts?.a ?? 1,
          flash01: opts?.flash01 ?? 0,
          gilded01: opts?.gilded01 ?? 0,
          crackFrac01: opts?.crackFrac01 ?? 0,
          mode: opts?.mode ?? 0,
        });
      };

      // Decorative Mediterranean Cypress & Amphorae outside the raised parapet walls
      for (const f of PERIMETER_FOLIAGE) {
        pushActor('cypress', 'atlas_actors', f.x, f.y, 128 * f.s, {
          flipX: f.flip,
          shadowAlpha: 0.30,
        });
      }

      // Minute-0 Kiln-Warden looming menacingly behind northern fortress archway before arrival
      if (!state.boss.spawned && !state.boss.defeated) {
        const loomBob = Math.sin(timeSec * 1.8) * 3;
        pushActor('boss', 'sprite_boss', 0, -halfH + 4 + loomBob, 152, {
          r: 0.72,
          g: 0.68,
          b: 0.68,
          a: 0.94,
          castShadow: false,
          sortY: -halfH - 50,
        });
      }

      // Kilns (Cold vs roaring amber Hot)
      for (const k of state.kilns) {
        const hot = state.economy.kilnHot;
        const pulse = hot ? 1 + Math.sin(timeSec * 5.0 + k.id) * 0.025 : 1;
        pushActor(hot ? 'kiln_hot' : 'kiln_cold', 'atlas_actors', k.x, k.y + 22, 128, {
          squashX: pulse,
          squashY: hot ? 1 / pulse : 1,
          shadowAlpha: 0.38,
          sortY: k.y + 12,
        });
      }

      // Resonant Stone Pillars
      for (const p of state.pillars) {
        const pp = this.getFlash01(this.pillarPulseUntil.get(p.id), state.tick, 18);
        pushActor('pillar', 'atlas_actors', p.x, p.y + 24, 112, {
          squashX: 1 + pp * 0.06,
          squashY: 1 + pp * 0.08,
          flash01: pp * 0.48,
          shadowAlpha: 0.38,
          sortY: p.y + 14,
        });
      }

      // Drops (XP gem, hammered bronze coin, aqua shard crystal)
      for (const d of state.drops) {
        const bob = Math.sin(d.ageTicks * 0.14 + d.id * 0.9) * 2.6;
        const frameKey = d.kind === 'xp' ? 'drop_xp' : d.kind === 'gold' ? 'drop_gold' : 'drop_shard';
        const sz = d.kind === 'shard' ? 34 : d.kind === 'gold' ? 28 : 19;
        pushActor(frameKey, 'atlas_actors', d.x, d.y + 6 + bob, sz, {
          castShadow: true,
          shadowAlpha: 0.24,
          sortY: d.y - 4,
          r: d.kind === 'xp' ? 0.92 : 1,
          g: d.kind === 'xp' ? 1.0 : 1,
          b: d.kind === 'xp' ? 0.96 : 1,
        });
      }

      // Enemies (Swarmer, Thrower, Heavy, monumental Kiln-Warden Boss)
      for (const e of state.enemies) {
        const eFlash = this.getFlash01(this.enemyFlashUntil.get(e.id), state.tick, 7);
        const flipX = e.facingX < -0.05;
        const walkBob = Math.sin(timeSec * (e.role === 'swarmer' ? 14 : 7) + e.id * 1.3);
        const windupPull = e.intent === 'windup' ? -0.14 * e.windupProgress01 : 0;
        const staggerTilt = e.intent === 'stagger' ? Math.sin(timeSec * 22 + e.id) * 0.12 : 0;
        const hitTilt = flipX ? -windupPull : windupPull;

        if (e.role === 'boss') {
          pushActor('boss', 'sprite_boss', e.x, e.y + 42, 206, {
            flipX,
            tiltRad: hitTilt + staggerTilt,
            squashX: 1 + walkBob * 0.025 + (e.intent === 'windup' ? 0.08 * e.windupProgress01 : 0),
            squashY: 1 - walkBob * 0.025 - (e.intent === 'windup' ? 0.06 * e.windupProgress01 : 0),
            flash01: eFlash,
            r: e.intent === 'stagger' ? 1.0 : 1,
            g: e.intent === 'stagger' ? 0.90 : 1,
            b: e.intent === 'stagger' ? 0.72 : 1,
            shadowAlpha: 0.44,
            sortY: e.y + 20,
          });
        } else if (e.role === 'heavy') {
          pushActor('heavy', 'atlas_actors', e.x, e.y + 26, 108, {
            flipX,
            tiltRad: hitTilt + staggerTilt,
            squashX: 1 + walkBob * 0.03,
            squashY: 1 - walkBob * 0.03,
            flash01: eFlash,
            shadowAlpha: 0.40,
            sortY: e.y + 12,
          });
        } else if (e.role === 'thrower') {
          pushActor('thrower', 'atlas_actors', e.x, e.y + 18, 74, {
            flipX,
            tiltRad: walkBob * 0.04,
            flash01: eFlash,
            shadowAlpha: 0.36,
            sortY: e.y + 6,
          });
        } else {
          pushActor('swarmer', 'atlas_actors', e.x, e.y + 14, 54, {
            flipX,
            tiltRad: walkBob * 0.06,
            squashX: 1 + walkBob * 0.04,
            squashY: 1 - walkBob * 0.04,
            flash01: eFlash,
            shadowAlpha: 0.33,
            sortY: e.y,
          });
        }
      }

      // 12 Guardians (rich unique glazes, molten-gold outline shader STRICTLY for Gild-Fused!)
      for (const g of state.guardians) {
        if (g.shattered) {
          // Rendered cleanly as cracked ceramic shards + circular reform timer badge (no murky ghost body!)
          continue;
        }
        const gPulse = this.getFlash01(this.guardianPulseUntil.get(g.id), state.tick, 12);
        const gFlash = this.getFlash01(this.guardianFlashUntil.get(g.id), state.tick, 10);
        const flipX = g.facingX < -0.05;
        const bob = Math.sin(timeSec * 4.5 + g.slotIndex * 1.4);
        const sz = (g.gilded ? 90 : 82) * (1 + gPulse * 0.14);
        const crackFrac = g.maxCracks > 0 ? g.cracks / g.maxCracks : 0;

        pushActor(g.kind, 'atlas_guardians', g.x, g.y + 22 + bob * 2.1, sz, {
          flipX,
          tiltRad: bob * 0.03,
          squashX: 1 + gPulse * 0.08,
          squashY: 1 - gPulse * 0.06,
          flash01: gFlash,
          gilded01: g.gilded ? 1.0 : 0.0,
          crackFrac01: crackFrac,
          mode: 0,
          castShadow: true,
          shadowAlpha: 0.35,
          sortY: g.y + 8,
        });
      }

      // Heroic Kiln-Warden Player Champion (#1 unmistakable figure on screen!)
      const heroFlash = this.getFlash01(this.heroHitFlashUntil, state.tick, 16);
      const strikeSwing = Math.max(0, 1 - (state.tick - state.chorus.lastStrikeTick) / 14);
      const heroFlipX = state.hero.facingX < -0.08;
      const heroSpeed = Math.hypot(state.hero.vx, state.hero.vy);
      const heroBob = heroSpeed > 25 ? Math.sin(timeSec * 13) * 3.0 : Math.sin(timeSec * 3.8) * 1.4;
      const heroCrackFrac = state.hero.maxCracks > 0 ? state.hero.crackCount / state.hero.maxCracks : 0;
      const heroInvulnBlink = state.hero.invulnTicks > 0 && Math.floor(state.tick / 3) % 2 === 0 ? 0.68 : 1.0;

      pushActor('hero', 'atlas_actors', state.hero.x, state.hero.y + 26 + heroBob, 96, {
        flipX: heroFlipX,
        tiltRad: heroFlipX ? -strikeSwing * 0.14 : strikeSwing * 0.14,
        squashX: 1 + strikeSwing * 0.12,
        squashY: 1 - strikeSwing * 0.08,
        a: heroInvulnBlink,
        flash01: heroFlash,
        crackFrac01: heroCrackFrac,
        mode: heroFlash > 0.05 ? 3 : 0,
        shadowAlpha: 0.40,
        sortY: state.hero.y + 10,
      });
    }

    // Flush oblique ground shadows FIRST beneath all upright painted bodies
    this.flushSpriteBatch(shadowCmds, camX, camY, scale, timeSec);
    // True Y-sorted upright painted sprites
    litCmds.sort((a, b) => a.sortY - b.sortY);
    this.flushSpriteBatch(litCmds, camX, camY, scale, timeSec);

    // -----------------------------------------------------------------------
    // Pass 4: Crisp Additive Combat VFX, Embers, Dust Motes & Top-Layer Hazards
    // -----------------------------------------------------------------------
    let vCur = 0;

    // Subtle crisp shattered guardian stone-ring & ceramic shard markers on the floor
    for (const g of state.guardians) {
      if (!g.shattered) continue;
      const def = GUARDIAN_CATALOG[g.kind];
      const [gr, gg, gb] = hexToRgb01(def.color);
      vCur = this.pushSdfQuad(vCur, g.x, g.y + 10, 26, 15, 0, 0.14, 0.08, 0.06, 0.55, 1, 0.22, 0);
      for (let k = 0; k < 5; k += 1) {
        const ang = (k / 5) * Math.PI * 2 + g.slotIndex * 0.8;
        vCur = this.pushSdfQuad(
          vCur,
          g.x + Math.cos(ang) * 18,
          g.y + 10 + Math.sin(ang) * 9,
          7,
          4,
          ang,
          gr,
          gg,
          gb,
          0.90,
          6,
        );
      }
    }

    for (let i = 0; i < this.bursts.length; i += 1) {
      const raw = this.bursts[i];
      if (!raw) continue;
      const ev = evaluateBurstAtAge(raw, state.tick - raw.bornTick);
      if (!ev) continue;
      const [cr, cg, cb] = hexToRgb01(ev.gilded ? '#ffcb2e' : ev.color);
      const a = Math.max(0, Math.min(1, ev.alpha01));
      if (ev.kind === 'guardian_cleave' || ev.kind === 'hero_strike') {
        const isHero = ev.kind === 'hero_strike';
        const rad = ev.radius * (isHero ? 1.08 : 1.12);
        const halfA = isHero ? Math.max(0.95, ev.halfArc) : Math.max(0.78, ev.halfArc);
        const cy = ev.y - 6;
        // Bold outer saturated glaze crescent + razor-bright sunlit leading edge + flying sparks
        vCur = this.pushSdfQuad(vCur, ev.x, cy, rad * 1.06, rad * 1.06, ev.angle, cr * 0.45, cg * 0.45, cb * 0.45, a * 0.55, 4, halfA + 0.06, 0.34);
        vCur = this.pushSdfQuad(vCur, ev.x, cy, rad, rad, ev.angle, cr, cg, cb, a * 0.98, 4, halfA, isHero ? 0.25 : 0.30);
        vCur = this.pushSdfQuad(vCur, ev.x, cy, rad * 0.99, rad * 0.99, ev.angle, 1.0, 0.98, 0.92, a * 0.92, 4, halfA * 0.85, 0.11);
        for (let k = -1; k <= 1; k += 2) {
          const sa = ev.angle + k * halfA * 0.62;
          vCur = this.pushSdfQuad(vCur, ev.x + Math.cos(sa) * rad * 0.88, cy + Math.sin(sa) * rad * 0.88, 9, 4.5, sa, 1.0, 0.96, 0.86, a * 0.9, 6);
        }
      } else if (ev.kind === 'guardian_lance' || ev.kind === 'guardian_volley' || ev.kind === 'guardian_boomerang') {
        const sy = ev.y - 10;
        const dx = ev.targetX - ev.x;
        const dy = ev.targetY - sy;
        const dist = Math.max(36, Math.hypot(dx, dy));
        const ang = Math.atan2(dy, dx);
        // Bright muzzle flare anchored tightly at caster beak/chest!
        vCur = this.pushSdfQuad(vCur, ev.x, sy, 16, 16, 0, cr, cg, cb, a * 0.92, 0, 2.0);
        vCur = this.pushSdfQuad(vCur, ev.x, sy, 8, 8, 0, 1.0, 0.99, 0.95, a * 0.95, 0, 1.4);
        vCur = this.pushSdfQuad(
          vCur,
          (ev.x + ev.targetX) * 0.5,
          (sy + ev.targetY) * 0.5,
          dist * 0.52,
          ev.kind === 'guardian_lance' ? 18 : 13,
          ang,
          cr,
          cg,
          cb,
          a * 0.98,
          5,
          0.38,
        );
      } else if (ev.kind === 'shard_shatter' || ev.kind === 'swarmer_pop') {
        const count = ev.kind === 'shard_shatter' ? 7 : 4;
        for (let k = 0; k < count; k += 1) {
          const ang = (k / count) * Math.PI * 2 + ev.id * 0.7;
          const dist = ev.radius * (0.4 + 0.65 * (1 - a));
          vCur = this.pushSdfQuad(
            vCur,
            ev.x + Math.cos(ang) * dist,
            ev.y + Math.sin(ang) * dist,
            ev.kind === 'shard_shatter' ? 9 : 6,
            ev.kind === 'shard_shatter' ? 5 : 3.5,
            ang,
            cr,
            cg,
            cb,
            a,
            6,
          );
        }
      } else {
        // Sharp shockwave rings (no oversized cloudy white disc washout!)
        vCur = this.pushSdfQuad(vCur, ev.x, ev.y, ev.radius, ev.radius, 0, cr, cg, cb, a * 0.92, 1, 0.09, 0);
        if (ev.radius < 110) {
          vCur = this.pushSdfQuad(vCur, ev.x, ev.y, ev.radius * 0.52, ev.radius * 0.52, 0, cr, cg, cb, a * 0.24, 0, 2.0);
        }
      }
    }

    // Rising Hot Kiln amber embers + gentle sunlit dust motes
    for (const k of state.kilns) {
      if (!state.economy.kilnHot) continue;
      for (let m = 0; m < 4; m += 1) {
        const phase = (timeSec * 0.75 + m * 0.25 + k.id * 0.19) % 1;
        const ex = k.x + Math.sin(phase * 6.2 + m + k.id) * 18;
        const ey = k.y - 18 - phase * 64;
        vCur = this.pushSdfQuad(vCur, ex, ey, 5.5, 5.5, 0, 1.0, 0.68, 0.24, (1 - phase) * 0.78, 0, 1.6);
      }
    }
    // Floating sunlit Mediterranean pollen / dust motes drifting across viewport
    for (let m = 0; m < 18; m += 1) {
      const mx = camX + ((((m * 211 + timeSec * 14) % (halfViewW * 2.2)) + halfViewW * 2.2) % (halfViewW * 2.2)) - halfViewW * 1.1;
      const my = camY + ((((m * 157 - timeSec * 9) % (halfViewH * 2.2)) + halfViewH * 2.2) % (halfViewH * 2.2)) - halfViewH * 1.1;
      const flicker = 0.22 + 0.18 * Math.sin(timeSec * 2.1 + m * 1.7);
      vCur = this.pushSdfQuad(vCur, mx, my, 4.2, 4.2, 0, 1.0, 0.94, 0.74, flicker, 0, 1.5);
    }

    // Subtle Boss chimney steam puffs
    if (bossEnt) {
      for (let m = 0; m < 4; m += 1) {
        const phase = (timeSec * 0.8 + m * 0.25) % 1;
        const sx = bossEnt.x + (m % 2 === 0 ? -18 : 18) + Math.sin(phase * 5 + m) * 12;
        const sy = bossEnt.y - 72 - phase * 48;
        vCur = this.pushSdfQuad(vCur, sx, sy, 10 + phase * 14, 10 + phase * 14, 0, 1.0, 0.62, 0.34, (1 - phase) * 0.32, 0, 1.8);
      }
    }
    this.flushSdf(vCur, camX, camY, scale, true, false);

    // Top-priority Crimson Enemy Danger Rings (ZERO puddles ever cover them!)
    let hCur = 0;
    for (const hz of state.hazards) {
      if (hz.sourceX !== null && hz.sourceY !== null && !hz.fromBoss) {
        const mx = (hz.sourceX + hz.x) * 0.5;
        const my = (hz.sourceY + hz.y) * 0.5 - 38;
        hCur = this.pushRibbonSeg(hCur, hz.sourceX, hz.sourceY - 16, mx, my, 2.2, 1.0, 0.28, 0.42, 0.66, 0.45);
        hCur = this.pushRibbonSeg(hCur, mx, my, hz.x, hz.y, 2.2, 1.0, 0.28, 0.42, 0.66, 0.45);
      }
      hCur = this.pushSdfQuad(
        hCur,
        hz.x,
        hz.y,
        hz.radius,
        hz.radius,
        0,
        1.0,
        0.16,
        0.28,
        1.0,
        2,
        hz.progress01,
        hz.fromBoss ? 1.0 : 0.0,
      );
    }
    this.flushSdf(hCur, camX, camY, scale, false, false);

    // Screen-space Low-HP Critical Vignette directly inside WebGL2
    const remaining = state.hero.maxCracks - state.hero.crackCount;
    const isCritical = state.phase === 'playing' && remaining === 1;
    const hitFlash = this.getFlash01(this.heroVignetteFlashUntil, state.tick, 28);
    if (isCritical || hitFlash > 0.01) {
      const pulse = isCritical ? 0.58 + 0.42 * Math.sin(state.tick * 0.16) : 0;
      const ea = Math.min(0.68, pulse * 0.44 + hitFlash * 0.46);
      const vOnly = this.pushSdfQuad(
        0,
        w * 0.5,
        h * 0.5,
        w * 0.5,
        h * 0.5,
        0,
        0.78,
        0.10,
        0.16,
        ea,
        8,
        isCritical ? 0.58 : 0.68,
      );
      this.flushSdf(vOnly, camX, camY, scale, false, true);
    }

    // -----------------------------------------------------------------------
    // Pass 5: Crisp Screen-Space Diegetic Text & Callout Overlay (2D canvas)
    // -----------------------------------------------------------------------
    this.renderOverlay(state, w, h, camX, camY, scale);
  }

  private renderOverlay(
    state: RenderState,
    w: number,
    h: number,
    camX: number,
    camY: number,
    scale: number,
  ): void {
    if (state.phase === 'title') {
      if (!this.diegeticLayer.hidden) this.diegeticLayer.hidden = true;
      return;
    }
    if (this.diegeticLayer.hidden) this.diegeticLayer.hidden = false;

    const toScreenX = (wx: number): number => (wx - camX) * scale + w * 0.5;
    const toScreenY = (wy: number): number => (wy - camY) * scale + h * 0.5;

    // 1. Guardian Chorus line order pips (1, 2, 3, 4) — gold rim STRICTLY when Gild-Fused!
    let pipUsed = 0;
    let refUsed = 0;
    if (state.chorus.mode === 'chorus') {
      const circ = 2 * Math.PI * 12.5;
      for (const g of state.guardians) {
        if (g.shattered) {
          const refEl = this.dReforms[refUsed++];
          if (!refEl) continue;
          const sx = toScreenX(g.x);
          const sy = toScreenY(g.y + 8);
          const frac = Math.max(0, Math.min(1, 1 - g.reformTicksRemaining / 660));
          refEl.root.hidden = false;
          refEl.root.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0)`;
          refEl.arc.setAttribute('stroke-dashoffset', (circ * (1 - frac)).toFixed(2));
          continue;
        }
        const pip = this.dPips[pipUsed++];
        if (!pip) continue;
        const sx = toScreenX(g.x + 20);
        const sy = toScreenY(g.y + 18);
        pip.hidden = false;
        pip.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0)`;
        const label = String(g.slotIndex + 1);
        if (pip.textContent !== label) pip.textContent = label;
        const cls = g.gilded ? 'd-pip gilded' : g.lit ? 'd-pip lit' : 'd-pip';
        if (pip.className !== cls) pip.className = cls;
      }
    }
    for (let i = pipUsed; i < this.dPips.length; i += 1) {
      const el = this.dPips[i];
      if (el && !el.hidden) el.hidden = true;
    }
    for (let i = refUsed; i < this.dReforms.length; i += 1) {
      const el = this.dReforms[i];
      if (el && !el.root.hidden) el.root.hidden = true;
    }

    // 2. Hot Kiln crisp prompt badge when Hot & on-screen
    let kilnUsed = 0;
    if (state.economy.kilnHot && state.phase === 'playing') {
      for (const k of state.kilns) {
        const sx = toScreenX(k.x);
        const sy = toScreenY(k.y + 34);
        if (sx < 24 || sx > w - 24 || sy < 52 || sy > h - 24) continue;
        const kb = this.dKilnBadges[kilnUsed++];
        if (!kb) continue;
        kb.root.hidden = false;
        kb.root.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0)`;
        kb.dotRepair.hidden = !state.economy.needsRepair;
        kb.dotAfford.hidden = !state.economy.canAffordPiece;
        kb.dotAfford.style.left = state.economy.needsRepair ? '16px' : '5px';
      }
    }
    for (let i = kilnUsed; i < this.dKilnBadges.length; i += 1) {
      const el = this.dKilnBadges[i];
      if (el && !el.root.hidden) el.root.hidden = true;
    }

    // 3. Floating combat callouts
    let calloutUsed = 0;
    for (const c of this.callouts) {
      const el = this.dCallouts[calloutUsed++];
      if (!el) break;
      const age = state.tick - c.bornTick;
      const t = Math.max(0, Math.min(1, age / Math.max(1, c.lifeTicks)));
      const sx = toScreenX(c.x);
      const sy = toScreenY(c.y - 26 - t * 28);
      const alpha = t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3;
      el.hidden = false;
      if (el.textContent !== c.text) el.textContent = c.text;
      el.style.color = c.color;
      el.style.opacity = alpha.toFixed(2);
      el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -50%) scale(${c.scale.toFixed(2)})`;
    }
    for (let i = calloutUsed; i < this.dCallouts.length; i += 1) {
      const el = this.dCallouts[i];
      if (el && !el.hidden) el.hidden = true;
    }

    // 4. Fixed Opening Hook Banner — cleanly in TOP screen space below Chorus plaque, NEVER over Hero!
    const showBanner =
      state.phase === 'playing' &&
      state.tick <= 140 &&
      !(state.boss.spawned && !state.boss.defeated);
    if (showBanner) {
      const alpha = state.tick < 85 ? 1 : Math.max(0, 1 - (state.tick - 85) / 55);
      this.dOpeningBanner.hidden = false;
      this.dOpeningBanner.style.opacity = (alpha * 0.96).toFixed(2);
    } else if (!this.dOpeningBanner.hidden) {
      this.dOpeningBanner.hidden = true;
    }

    // 5. Screen-space compact Kiln-Warden Boss HP bar (tucked neatly below top HUD plaques!)
    if (state.boss.spawned && !state.boss.defeated) {
      const hp = Math.max(0, Math.min(1, state.boss.hpRatio));
      this.dBossWrap.hidden = false;
      this.dBossFill.style.width = `${(hp * 100).toFixed(1)}%`;
      const bossText = `KILN-WARDEN  ${Math.round(hp * 100)}%`;
      if (this.dBossLabel.textContent !== bossText) this.dBossLabel.textContent = bossText;
      if (state.boss.staggered || state.boss.armored) {
        const tag = state.boss.staggered
          ? 'EXPOSED  +35% DMG'
          : `ARMORED  PHASE ${state.boss.breakPhase + 1}/3`;
        const cls = state.boss.staggered ? 'd-boss-tag staggered' : 'd-boss-tag armored';
        this.dBossTag.hidden = false;
        if (this.dBossTag.textContent !== tag) this.dBossTag.textContent = tag;
        if (this.dBossTag.className !== cls) this.dBossTag.className = cls;
      } else if (!this.dBossTag.hidden) {
        this.dBossTag.hidden = true;
      }
    } else if (!this.dBossWrap.hidden) {
      this.dBossWrap.hidden = true;
    }

    // 6. Off-screen directional KILN & WARDEN edge chevrons
    let chevUsed = 0;
    if (state.phase === 'playing') {
      const minX = 56;
      const maxX = w - 56;
      const minY = state.boss.spawned && !state.boss.defeated ? 124 : 84;
      const maxY = h - 46;
      const cx = w * 0.5;
      const cy = h * 0.5;

      const placeChevron = (
        tx: number,
        ty: number,
        label: string,
        fill: string,
        stroke: string,
        textColor: string,
      ): void => {
        const sx = toScreenX(tx);
        const sy = toScreenY(ty);
        if (sx >= 34 && sx <= w - 34 && sy >= 54 && sy <= h - 34) return;
        const ch = this.dChevrons[chevUsed++];
        if (!ch) return;
        const dx = sx - cx;
        const dy = sy - cy;
        const ang = Math.atan2(dy, dx);
        const tX = dx !== 0 ? (dx > 0 ? (maxX - cx) / dx : (minX - cx) / dx) : 9999;
        const tY = dy !== 0 ? (dy > 0 ? (maxY - cy) / dy : (minY - cy) / dy) : 9999;
        const t = Math.min(tX, tY);
        const px = Math.max(minX, Math.min(maxX, cx + dx * t));
        const py = Math.max(minY, Math.min(maxY, cy + dy * t));
        const distMeters = Math.max(
          1,
          Math.round(Math.hypot(tx - state.hero.x, ty - state.hero.y) / 32),
        );
        const fullLabel = `${label} ${distMeters}m`;
        const approxW = Math.max(68, Math.round(fullLabel.length * 6.2 + 16));
        ch.root.hidden = false;
        ch.root.style.background = fill;
        ch.root.style.borderColor = stroke;
        ch.root.style.color = textColor;
        ch.root.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0) translate(-50%, -50%)`;
        if (ch.text.textContent !== fullLabel) ch.text.textContent = fullLabel;
        const ax = Math.cos(ang) * (approxW * 0.5 + 8);
        const ay = Math.sin(ang) * 16;
        ch.arrow.style.color = stroke;
        ch.arrow.style.transform = `translate(-50%, -50%) translate(${ax.toFixed(1)}px, ${ay.toFixed(1)}px) rotate(${ang.toFixed(3)}rad)`;
      };

      if (state.economy.kilnHot || state.economy.kilnHeat01 >= 0.85) {
        let onScreenKilns = 0;
        for (const k of state.kilns) {
          const sx = toScreenX(k.x);
          const sy = toScreenY(k.y);
          if (sx >= 24 && sx <= w - 24 && sy >= 44 && sy <= h - 24) {
            onScreenKilns += 1;
          }
        }
        if (onScreenKilns === 0) {
          const sorted = [...state.kilns].sort(
            (a, b) =>
              Math.hypot(a.x - state.hero.x, a.y - state.hero.y) -
              Math.hypot(b.x - state.hero.x, b.y - state.hero.y),
          );
          let shown = 0;
          for (const k of sorted) {
            if (shown >= 2) break;
            placeChevron(
              k.x,
              k.y,
              state.economy.kilnHot ? 'KILN' : 'WARM',
              state.economy.kilnHot ? 'rgba(62, 30, 14, 0.94)' : 'rgba(42, 28, 18, 0.86)',
              state.economy.kilnHot ? '#e8a248' : '#b8854b',
              '#fff3db',
            );
            shown += 1;
          }
        }
      }
      if (state.boss.spawned && !state.boss.defeated) {
        const b = state.enemies.find((e) => e.role === 'boss');
        if (b) {
          placeChevron(b.x, b.y, 'WARDEN', 'rgba(86, 16, 26, 0.95)', '#ff4762', '#ffeef2');
        }
      }
    }
    for (let i = chevUsed; i < this.dChevrons.length; i += 1) {
      const el = this.dChevrons[i];
      if (el && !el.root.hidden) el.root.hidden = true;
    }
  }

  /**
   * Live Level-Up Chorus Preview rendered using the exact same baked terracotta floor
   * and painterly character/guardian/enemy atlases as the live WebGL2 arena!
   */
  public renderPreview(
    targetCanvas: HTMLCanvasElement,
    previewState: ChorusPreviewState,
    hoveredPayloadId?: PayloadId,
    synergyBadgeText?: string,
  ): void {
    const rect = targetCanvas.getBoundingClientRect();
    const cssW = Math.round(rect.width);
    const cssH = Math.round(rect.height);
    if (cssW >= 40 && cssH >= 40) {
      if (targetCanvas.width !== cssW) targetCanvas.width = cssW;
      if (targetCanvas.height !== cssH) targetCanvas.height = cssH;
    }
    const ctx = targetCanvas.getContext('2d');
    if (!ctx) return;
    const w = targetCanvas.width;
    const h = targetCanvas.height;
    ctx.clearRect(0, 0, w, h);

    const assets = getLoadedBakedAssets();
    if (assets) {
      const tile = assets.images.terracotta_floor;
      const pat = ctx.createPattern(tile, 'repeat');
      if (pat) {
        ctx.save();
        ctx.scale(0.32, 0.32);
        ctx.fillStyle = pat;
        ctx.fillRect(0, 0, w / 0.32, h / 0.32);
        ctx.restore();
      } else {
        ctx.fillStyle = '#6f422c';
        ctx.fillRect(0, 0, w, h);
      }
    } else {
      ctx.fillStyle = '#6f422c';
      ctx.fillRect(0, 0, w, h);
    }

    // Warm Mediterranean top-left sunlit glaze gradient
    const sun = ctx.createLinearGradient(0, 0, w, h);
    sun.addColorStop(0, 'rgba(255, 232, 184, 0.16)');
    sun.addColorStop(1, 'rgba(22, 12, 14, 0.24)');
    ctx.fillStyle = sun;
    ctx.fillRect(0, 0, w, h);

    const enemyFlash = new Map<number, number>();
    const guardianPulse = new Map<number, number>();
    const previewBursts: ClientBurst[] = [];
    let previewId = 10000;
    for (let i = 0; i < previewState.previewTimelineEvents.length; i += 1) {
      const item = previewState.previewTimelineEvents[i];
      if (!item) continue;
      if (item.event.type === 'enemy_hit' && item.ageTicks <= 7) {
        enemyFlash.set(item.event.enemyId, Math.max(enemyFlash.get(item.event.enemyId) ?? 0, 1 - item.ageTicks / 7));
      } else if (item.event.type === 'guardian_attack' && item.ageTicks <= 12) {
        guardianPulse.set(item.event.guardianId, Math.max(guardianPulse.get(item.event.guardianId) ?? 0, 1 - item.ageTicks / 12));
      }
      const spawned = createBurstsFromSimEvent(item.event, item.emittedAtCycleTick, () => previewId++);
      for (const raw of spawned) {
        const eb = evaluateBurstAtAge(raw, item.ageTicks);
        if (eb) previewBursts.push(eb);
      }
    }

    ctx.save();
    ctx.translate(w * 0.46, h * 0.56);
    const scale = Math.min(w / 460, h / 185);
    ctx.scale(scale, scale);

    // Subtle Chorus ribbon inside preview
    const standing = previewState.guardians.filter((g) => !g.shattered);
    if (standing.length > 0) {
      ctx.strokeStyle = 'rgba(255, 246, 214, 0.78)';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(previewState.hero.x, previewState.hero.y + 4);
      for (const g of standing) ctx.lineTo(g.x, g.y + 4);
      ctx.stroke();
    }

    // Heavy danger cone
    for (const e of previewState.enemies) {
      if (e.role === 'heavy' && e.intent === 'windup') {
        ctx.save();
        ctx.translate(e.x, e.y);
        ctx.rotate(Math.atan2(e.facingY, e.facingX));
        ctx.fillStyle = `rgba(235, 32, 62, ${(0.24 + e.windupProgress01 * 0.25).toFixed(2)})`;
        ctx.strokeStyle = '#ff304e';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, 150, -0.72, 0.72);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }

    const drawSpriteCentered = (key: string, x: number, y: number, sz: number, flipX = false, flash = 0): void => {
      if (!assets) return;
      // Soft contact shadow
      ctx.fillStyle = 'rgba(22, 12, 18, 0.36)';
      ctx.beginPath();
      ctx.ellipse(x + 4, y + sz * 0.32, sz * 0.36, sz * 0.14, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.save();
      ctx.translate(x, y);
      if (flipX) ctx.scale(-1, 1);
      if (flash > 0.1) ctx.filter = `brightness(${1 + flash * 0.8})`;
      drawAtlasSprite2D(ctx, assets, key, -sz * 0.5, -sz * 0.62, sz, sz);
      ctx.restore();
    };

    for (const e of previewState.enemies) {
      const sz = e.role === 'heavy' ? 84 : e.role === 'thrower' ? 58 : 44;
      drawSpriteCentered(e.role, e.x, e.y, sz, e.facingX < 0, enemyFlash.get(e.id) ?? 0);
    }
    for (const g of previewState.guardians) {
      const pulse = guardianPulse.get(g.id) ?? 0;
      drawSpriteCentered(g.kind, g.x, g.y, (g.gilded ? 68 : 62) * (1 + pulse * 0.1), g.facingX < 0);
    }
    // Hero ground locator ring
    ctx.strokeStyle = 'rgba(232, 245, 255, 0.72)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(previewState.hero.x, previewState.hero.y + 18, 28, 13, 0, 0, Math.PI * 2);
    ctx.stroke();
    drawSpriteCentered('hero', previewState.hero.x, previewState.hero.y, 70, previewState.hero.facingX < 0);

    // Burst VFX overlays (layered glowing crescents, tapered beams & sparks matching live WebGL2!)
    for (const b of previewBursts) {
      const alpha = Math.max(0, Math.min(1, b.alpha01));
      const baseColor = b.gilded ? '#ffcb2e' : b.color;
      ctx.save();
      ctx.lineCap = 'round';
      if (b.kind === 'guardian_cleave' || b.kind === 'hero_strike') {
        const rad = b.radius * 0.90;
        const wOuter = b.kind === 'hero_strike' ? 16 : 14;
        // Soft outer glaze glow
        ctx.globalAlpha = alpha * 0.34;
        ctx.strokeStyle = baseColor;
        ctx.lineWidth = wOuter * 1.55;
        ctx.beginPath();
        ctx.arc(b.x, b.y - 4, rad, b.angle - b.halfArc, b.angle + b.halfArc);
        ctx.stroke();
        // Saturated crescent body
        ctx.globalAlpha = alpha * 0.92;
        ctx.strokeStyle = baseColor;
        ctx.lineWidth = wOuter * 0.72;
        ctx.beginPath();
        ctx.arc(b.x, b.y - 4, rad, b.angle - b.halfArc * 0.96, b.angle + b.halfArc * 0.96);
        ctx.stroke();
        // Razor-bright sunlit leading edge
        ctx.globalAlpha = alpha * 0.96;
        ctx.strokeStyle = '#fff9eb';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.arc(b.x, b.y - 4, rad + wOuter * 0.14, b.angle - b.halfArc * 0.85, b.angle + b.halfArc * 0.85);
        ctx.stroke();
        // Spark diamonds at arc tips
        ctx.fillStyle = '#fff4d4';
        for (const sgn of [-1, 1]) {
          const sa = b.angle + sgn * b.halfArc * 0.72;
          const sx = b.x + Math.cos(sa) * rad;
          const sy = b.y - 4 + Math.sin(sa) * rad;
          ctx.beginPath();
          ctx.arc(sx, sy, 3.2, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (b.kind === 'guardian_lance' || b.kind === 'guardian_volley') {
        const sy = b.y - 10;
        // Muzzle flare at guardian beak/chest
        const flare = ctx.createRadialGradient(b.x, sy, 1, b.x, sy, 16);
        flare.addColorStop(0, '#fffef5');
        flare.addColorStop(0.45, baseColor);
        flare.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.globalAlpha = alpha * 0.92;
        ctx.fillStyle = flare;
        ctx.beginPath();
        ctx.arc(b.x, sy, 16, 0, Math.PI * 2);
        ctx.fill();
        // Outer luminous beam bloom
        ctx.globalAlpha = alpha * 0.36;
        ctx.strokeStyle = baseColor;
        ctx.lineWidth = 14;
        ctx.beginPath();
        ctx.moveTo(b.x, sy);
        ctx.lineTo(b.targetX, b.targetY);
        ctx.stroke();
        // Saturated beam body
        ctx.globalAlpha = alpha * 0.92;
        ctx.lineWidth = 6.5;
        ctx.beginPath();
        ctx.moveTo(b.x, sy);
        ctx.lineTo(b.targetX, b.targetY);
        ctx.stroke();
        // White-hot inner core
        ctx.globalAlpha = alpha * 0.98;
        ctx.strokeStyle = '#fffef4';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(b.x, sy);
        ctx.lineTo(b.targetX, b.targetY);
        ctx.stroke();
      } else {
        ctx.globalAlpha = alpha * 0.42;
        ctx.strokeStyle = baseColor;
        ctx.lineWidth = 9;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = alpha * 0.95;
        ctx.strokeStyle = '#fff7e6';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.restore();

    if (hoveredPayloadId) {
      const fallbackLabel =
        hoveredPayloadId === 'crescendo_echo'
          ? 'ECHO ×2 GHOST ARC'
          : hoveredPayloadId === 'tempo_spark'
            ? '+35% CHORUS TEMPO'
            : hoveredPayloadId === 'twin_arc'
              ? '+30% REACH & ARC'
              : hoveredPayloadId === 'breaker_wedge'
                ? 'BONUS VS WINDUP'
                : hoveredPayloadId === 'seeded_burst'
                  ? 'PLANTS POP-SEEDS'
                  : hoveredPayloadId === 'resin_coat'
                    ? 'RESIN · +EMBER / +TIDE'
                    : hoveredPayloadId === 'kiln_ember'
                      ? 'EMBER · +RESIN / +TIDE'
                      : 'TIDE · +EMBER / +RESIN';
      const deltaLabel = synergyBadgeText && synergyBadgeText.length > 0 ? synergyBadgeText : fallbackLabel;
      ctx.save();
      ctx.font = '800 9.5px system-ui, sans-serif';
      const textW = ctx.measureText(deltaLabel).width;
      const pillW = Math.max(138, Math.min(w - 16, Math.ceil(textW) + 20));
      ctx.fillStyle = 'rgba(26, 14, 9, 0.90)';
      ctx.strokeStyle = synergyBadgeText?.startsWith('COMBO:') ? '#56e0c2' : '#c89b52';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(w - pillW - 8, 8, pillW, 21, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = synergyBadgeText?.startsWith('COMBO:') ? '#d8fff4' : '#ffefc8';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(deltaLabel, w - pillW * 0.5 - 8, 19);
      ctx.restore();
    }
  }

  public dispose(): void {
    const gl = this.gl;
    gl.deleteProgram(this.courtyardProg);
    gl.deleteProgram(this.courtyardBakeProg);
    gl.deleteTexture(this.bakedCourtyardTex);
    gl.deleteProgram(this.spriteProg);
    gl.deleteProgram(this.sdfProg);
  }
}

export function getAtlasGuardianKinds(): readonly GuardianKind[] {
  return Object.keys(GUARDIAN_CATALOG) as GuardianKind[];
}
