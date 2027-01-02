import { ARENA_PROPS, COMBAT_CONSTANTS, GUARDIAN_CATALOG } from '@game/sim-core';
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
uniform sampler2D u_bossSeal;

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
  return col * mix(vec3(0.75, 0.77, 0.88), vec3(1.14, 1.04, 0.90), ndl);
}

float sdRoundBox(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

float sdOctagon(vec2 p, float r) {
  vec2 k = vec2(-0.9238795325, 0.3826834324);
  p = abs(p);
  p -= 2.0 * min(dot(vec2(k.x, k.y), p), 0.0) * vec2(k.x, k.y);
  p -= 2.0 * min(dot(vec2(-k.x, k.y), p), 0.0) * vec2(-k.x, k.y);
  p -= vec2(clamp(p.x, -0.41421356 * r, 0.41421356 * r), r);
  return length(p) * sign(p.y);
}

void main() {
  vec2 world = (v_uv - 0.5) * u_bakeHalf * 2.0;
  vec3 sunDir = normalize(vec3(-0.62, -0.54, 0.56));
  vec2 ax = abs(world);
  float dArena = sdRoundBox(world, u_halfArena, 18.0);
  float dParapetOuter = sdRoundBox(world, u_halfArena + vec2(82.0, 82.0), 26.0);
  float waterOut = 0.0;
  vec3 color;

  // Multi-octave domain-warped variation so repeated brick silhouettes never show
  float macroA = noise2(world * 0.0022 + vec2(3.1, 7.4));
  float macroB = noise2(world * 0.0058 + vec2(-5.2, 2.8));
  float macroC = noise2(world * 0.0145 + vec2(11.3, -4.1));
  float macroD = noise2(world * 0.0290 + vec2(-8.7, 13.4));
  vec2 warp = vec2(macroB - 0.5, macroA - 0.5) * 44.0;
  vec2 altUv = vec2((world.x + warp.x) * 0.80 - (world.y + warp.y) * 0.60, (world.x + warp.x) * 0.60 + (world.y + warp.y) * 0.80) / 510.0;
  vec2 rot3Uv = vec2((world.x - warp.y) * 0.52 + (world.y + warp.x) * 0.85, -(world.x - warp.y) * 0.85 + (world.y + warp.x) * 0.52) / 390.0;

  if (dArena > 2.0) {
    vec3 limeCol = sampleLitStone(u_lime, world / 380.0, sunDir, 6.2);
    vec3 limeAlt = sampleLitStone(u_lime, altUv, sunDir, 5.2);
    color = mix(limeCol, limeAlt, macroA * 0.54) * vec3(1.06 + macroB * 0.08, 1.00 + macroB * 0.06, 0.92);
    float dOuterShad = sdRoundBox(world - vec2(48.0, 38.0), u_halfArena + vec2(82.0, 82.0), 26.0);
    float outerCast = smoothstep(30.0, -8.0, dOuterShad) * step(0.0, dParapetOuter);
    color *= mix(vec3(1.0), vec3(0.54, 0.55, 0.72), outerCast * 0.54);

    if (dParapetOuter < 3.0) {
      float pMask = smoothstep(-2.0, 2.5, dArena) * smoothstep(3.0, -2.0, dParapetOuter);
      float wallT = clamp(dArena / 82.0, 0.0, 1.0);
      vec3 parapetTop = limeCol * vec3(1.16, 1.08, 0.94);
      float ribAxis = (abs(world.x) > u_halfArena.x + 12.0 && abs(world.y) < u_halfArena.y + 12.0) ? world.y : world.x;
      float roofRib = sin(ribAxis * 0.24) * 0.5 + 0.5;
      vec3 roofTile = mix(vec3(0.60, 0.24, 0.13), vec3(0.84, 0.38, 0.22), roofRib * 0.72 + 0.18);
      float southFace = smoothstep(u_halfArena.y, u_halfArena.y + 26.0, world.y);
      float eastFace = smoothstep(u_halfArena.x, u_halfArena.x + 26.0, world.x);
      vec3 wallCol = mix(parapetTop, roofTile, smoothstep(0.46, 0.58, wallT));
      // Turquoise kiln-craft glazed ceramic frieze band along inner parapet lip
      float friezeBand = smoothstep(0.14, 0.18, wallT) * (1.0 - smoothstep(0.28, 0.32, wallT));
      float friezeMotif = step(0.22, abs(fract(ribAxis / 36.0) - 0.5));
      wallCol = mix(wallCol, mix(vec3(0.14, 0.44, 0.48), vec3(0.20, 0.60, 0.62), friezeMotif), friezeBand * 0.85);
      // Rhythmic projecting stone buttress piers & recessed dark archways along N/S/E/W walls
      float archPeriod = mod(ribAxis + 110.0, 220.0) - 110.0;
      float inButtress = smoothstep(26.0, 20.0, abs(archPeriod)) * smoothstep(0.02, 0.10, wallT) * (1.0 - smoothstep(0.48, 0.56, wallT));
      wallCol = mix(wallCol, parapetTop * vec3(1.10, 1.04, 0.94), inButtress * 0.82);
      wallCol *= mix(vec3(1.08, 1.02, 0.93), vec3(0.62, 0.56, 0.68), max(southFace, eastFace) * 0.65);
      float innerTrim = smoothstep(0.0, 0.08, wallT) * (1.0 - smoothstep(0.08, 0.15, wallT));
      wallCol += vec3(0.12, 0.09, 0.05) * innerTrim;
      float edgeInk = smoothstep(0.90, 0.99, wallT) + (1.0 - smoothstep(0.0, 0.05, wallT));
      wallCol *= mix(1.0, 0.40, clamp(edgeInk, 0.0, 1.0));
      // Deep arched recesses flanking north Boss Gate (x = 0, +-220, +-440)
      if (world.y < -u_halfArena.y + 4.0) {
        if (abs(world.x) < 126.0) {
          float archGlow = smoothstep(126.0, 86.0, abs(world.x));
          wallCol = mix(wallCol, vec3(0.11, 0.06, 0.06), archGlow * 0.94);
        } else if (abs(abs(world.x) - 260.0) < 56.0 || abs(abs(world.x) - 520.0) < 52.0) {
          float alcX = min(abs(abs(world.x) - 260.0), abs(abs(world.x) - 520.0));
          float alcove = smoothstep(50.0, 32.0, alcX) * smoothstep(0.06, 0.18, wallT) * (1.0 - smoothstep(0.46, 0.52, wallT));
          wallCol = mix(wallCol, vec3(0.20, 0.13, 0.12), alcove * 0.78);
        }
      }
      color = mix(color, wallCol, pMask);
    }
  } else {
    // 1. 3-scale domain-warped terracotta masonry (breaks visible brick repetition completely!)
    vec3 terraA = sampleLitStone(u_terra, world / 320.0, sunDir, 7.8);
    vec3 terraB = sampleLitStone(u_terra, altUv * 1.18 + vec2(0.37, 0.61), sunDir, 5.6);
    vec3 terraC = sampleLitStone(u_terra, rot3Uv * 1.45 + vec2(-0.22, 0.48), sunDir, 4.4);
    vec3 terraCol = mix(terraA, terraB, smoothstep(0.28, 0.74, macroA) * 0.60);
    terraCol = mix(terraCol, terraC, smoothstep(0.40, 0.78, macroB) * 0.36);

    vec3 limeBlock = sampleLitStone(u_lime, world / 250.0, sunDir, 6.8);
    vec3 limeMacro = sampleLitStone(u_lime, altUv * 0.88, sunDir, 4.8);
    vec3 warmStone = mix(limeBlock, limeMacro, macroB * 0.52) * vec3(1.01, 0.93, 0.81);
    vec3 darkBasalt = mix(limeBlock, limeMacro, macroA * 0.5) * vec3(0.46, 0.42, 0.40);

    // Rich sunlit variation, terracotta kiln-dust drifts & subtle dark mortar patches
    terraCol *= mix(vec3(0.92, 0.84, 0.78), vec3(1.20, 1.07, 0.92), macroA * 0.62 + macroB * 0.38);
    float dust = smoothstep(0.56, 0.84, macroC) * 0.18;
    terraCol = mix(terraCol, vec3(0.80, 0.68, 0.56), dust);
    float patina = smoothstep(0.72, 0.92, macroD * macroA) * 0.10;
    terraCol = mix(terraCol, vec3(0.46, 0.30, 0.24), patina);

    // 2. Courtyard walkways, central plaza apron & outer terrace band
    float outerTerrace = smoothstep(565.0, 645.0, max(ax.x, ax.y * 1.48));
    float stoneRunner = smoothstep(118.0, 96.0, ax.x) * (1.0 - smoothstep(690.0, 700.0, ax.y));
    float ewRunner = smoothstep(90.0, 72.0, ax.y) * smoothstep(610.0, 560.0, ax.x);
    float plazaRing = smoothstep(232.0, 192.0, length(world));
    float walkwayMask = clamp(max(max(stoneRunner, ewRunner * 0.86), max(plazaRing * 0.84, outerTerrace * 0.66)), 0.0, 1.0);
    float groove = smoothstep(0.44, 0.52, walkwayMask) * (1.0 - smoothstep(0.52, 0.62, walkwayMask));
    terraCol = mix(terraCol, warmStone, walkwayMask * 0.62);
    terraCol *= (1.0 - groove * 0.20);
    // Crisp stone-coped, brick-segmented inlaid turquoise border down the N-S ceremonial runner (matches aqueduct rill craft!)
    float runnerEdgeDist = abs(ax.x - 86.0);
    float runnerSpanY = step(208.0, ax.y) * (1.0 - smoothstep(682.0, 696.0, ax.y));
    if (runnerEdgeDist < 17.0 && runnerSpanY > 0.001) {
      float copMask = smoothstep(16.5, 14.2, runnerEdgeDist) * runnerSpanY;
      vec3 rCope = warmStone * vec3(1.07, 1.01, 0.90);
      float outerLip = smoothstep(13.5, 16.0, runnerEdgeDist);
      float innerLip = smoothstep(11.0, 8.6, runnerEdgeDist);
      rCope *= mix(1.0, 0.56, max(outerLip * 0.82, innerLip * 0.72));
      terraCol = mix(terraCol, rCope, copMask);
      float inlayMask = smoothstep(9.2, 7.6, runnerEdgeDist) * runnerSpanY;
      if (inlayMask > 0.001) {
        float brickY = step(0.11, fract(world.y / 22.0));
        float brickX = step(0.11, fract((ax.x - 77.0) / 10.0));
        float tileSeg = brickY * (0.45 + 0.55 * brickX);
        float centerSplit = smoothstep(1.1, 0.3, abs(runnerEdgeDist));
        vec3 inlayCol = mix(vec3(0.08, 0.30, 0.35), vec3(0.19, 0.56, 0.59), tileSeg);
        inlayCol = mix(inlayCol, vec3(0.09, 0.27, 0.31), centerSplit * 0.55);
        float rBevel = smoothstep(7.2, 8.6, runnerEdgeDist);
        inlayCol *= mix(1.0, 0.60, rBevel);
        terraCol = mix(terraCol, inlayCol, inlayMask);
      }
    }

    // 3. Monumental Northern Boss Furnace Court (shifted clear north of inner rill coping!)
    vec2 bossCenter = vec2(0.0, -512.0);
    vec2 bp = world - bossCenter;
    float bossR = length(bp * vec2(0.75, 1.18));
    float bossCourt = smoothstep(285.0, 250.0, bossR) * smoothstep(-292.0, -318.0, world.y);
    if (bossCourt > 0.001) {
      vec3 courtStone = mix(warmStone * vec3(0.95, 0.88, 0.80), darkBasalt * 1.14, smoothstep(245.0, 224.0, bossR) * 0.50);
      // Radiating hammered-bronze & terracotta sun-ray mosaic spokes
      float bang = atan(bp.y, bp.x);
      float spoke = smoothstep(0.84, 0.96, cos(bang * 12.0));
      float spokeBand = smoothstep(126.0, 148.0, length(bp)) * (1.0 - smoothstep(218.0, 238.0, length(bp)));
      courtStone = mix(courtStone, vec3(0.62, 0.38, 0.25), spoke * spokeBand * 0.48);
      // Beveled stone coping + segmented turquoise ceramic mosaic ring
      float outerCope = smoothstep(256.0, 251.0, bossR) * (1.0 - smoothstep(245.0, 240.0, bossR));
      float innerCope = smoothstep(229.0, 224.0, bossR) * (1.0 - smoothstep(218.0, 213.0, bossR));
      float turqBand = smoothstep(246.0, 242.0, bossR) * (1.0 - smoothstep(230.0, 226.0, bossR));
      float segJoint = step(0.11, fract(bang * 36.0 / 6.2831853));
      float ringDepth = smoothstep(244.0, 234.0, bossR);
      vec3 turqTile = mix(vec3(0.08, 0.29, 0.34), vec3(0.19, 0.56, 0.59), segJoint * (0.65 + 0.35 * (1.0 - ringDepth)));
      vec3 copingCol = mix(darkBasalt * 0.78, warmStone * 0.92, 0.50);
      courtStone = mix(courtStone, copingCol, max(outerCope, innerCope) * 0.90);
      courtStone = mix(courtStone, turqTile, turqBand * 0.92);
      terraCol = mix(terraCol, courtStone, bossCourt * 0.94);
    }
    // Painted circular Boss Sun-Forge basalt & bronze seal mosaic directly in Boss arena center
    float dSeal = length(bp);
    if (dSeal < 164.0) {
      vec4 seal = texture(u_bossSeal, (bp / 308.0) + 0.5);
      float sealFade = smoothstep(162.0, 144.0, dSeal);
      float sealBevel = smoothstep(154.0, 158.0, dSeal) * (1.0 - smoothstep(158.0, 163.0, dSeal));
      vec3 litSeal = seal.rgb * mix(vec3(0.90, 0.84, 0.78), vec3(1.08, 1.00, 0.92), macroB);
      terraCol = mix(terraCol, litSeal, seal.a * 0.94 * sealFade);
      terraCol *= (1.0 - sealBevel * 0.28);
    }
    // Twin horizontal bronze-trimmed runner bands flanking northern wall court
    float northWingFloor = smoothstep(-575.0, -610.0, world.y) * smoothstep(250.0, 290.0, ax.x) * (1.0 - smoothstep(920.0, 960.0, ax.x));
    terraCol = mix(terraCol, darkBasalt * 1.15, northWingFloor * 0.40);

    // 4. Central rosette mosaic inlaid into sunlit sanctuary apron
    float rCenter = length(world);
    if (rCenter < 142.0) {
      vec4 mos = texture(u_mosaic, (world / 258.0) + 0.5);
      float edgeFade = smoothstep(138.0, 120.0, rCenter);
      float ringTrim = smoothstep(126.0, 130.0, rCenter) * (1.0 - smoothstep(132.0, 136.0, rCenter));
      vec3 blendedMos = mos.rgb * mix(vec3(0.88, 0.82, 0.76), vec3(1.08, 1.02, 0.93), macroA);
      terraCol = mix(terraCol, blendedMos, mos.a * 0.92 * edgeFade);
      terraCol = mix(terraCol, warmStone * 0.72, ringTrim * 0.82);
    }

    // 5. Recessed shallow mosaic-lined aqueduct rills (pulled STRICTLY clear of kilns at (±520, ±310)!)
    float innerX = 408.0;
    float innerY = 236.0;
    float canalHalfW = 17.5;
    float dLoopBox = abs(sdRoundBox(world, vec2(innerX, innerY), 56.0));
    float onSideCanal = max(ax.y, -(ax.x - innerX));
    float rawCanalDist = max(min(dLoopBox, onSideCanal), dArena + 28.0);

    // Carve explicit dry stone bastion zones under all 4 kilns!
    float minKilnDist = 9999.0;
    for (int i = 0; i < 4; i++) {
      minKilnDist = min(minKilnDist, length(world - u_kilns[i].xy));
    }
    float canalDist = max(rawCanalDist, 108.0 - minKilnDist);

    // Broad solid stone crossing bridges on N-S, E-W, and outer E-W axes
    float bridgeNS = max(ax.x - 114.0, abs(world.y) > 330.0 ? 999.0 : abs(ax.y - innerY) - 42.0);
    float bridgeEW = max(ax.y - 68.0, abs(ax.x - innerX) - 42.0);
    float bridgeOuterEW = max(ax.y - 60.0, abs(ax.x - 770.0) - 42.0);
    float dBridge = min(min(bridgeNS, bridgeEW), bridgeOuterEW);

    float copingMask = smoothstep(canalHalfW + 12.0, canalHalfW + 9.0, canalDist) * smoothstep(-3.0, 2.0, dBridge);
    float waterMask = smoothstep(canalHalfW + 1.0, canalHalfW - 2.0, canalDist) * smoothstep(-2.0, 2.5, dBridge);

    if (copingMask > 0.001) {
      float blockBevel = smoothstep(canalHalfW + 12.0, canalHalfW + 7.5, canalDist) * smoothstep(canalHalfW + 1.0, canalHalfW + 4.5, canalDist);
      vec3 cope = warmStone * vec3(1.06, 0.99, 0.87);
      float innerDarkLip = smoothstep(canalHalfW + 3.5, canalHalfW - 0.5, canalDist);
      float outerDarkLip = smoothstep(canalHalfW + 9.0, canalHalfW + 11.8, canalDist);
      cope = mix(cope, cope * vec3(0.42, 0.44, 0.40), innerDarkLip * 0.88);
      cope *= mix(1.0, 0.62, outerDarkLip * 0.72);
      cope += vec3(0.06, 0.05, 0.03) * blockBevel;
      terraCol = mix(terraCol, cope, copingMask);
    }

    if (waterMask > 0.001) {
      // Shallow sunlit jade-turquoise glazed mosaic rill bed (units wade ankle-deep across!)
      float depth = smoothstep(canalHalfW + 0.5, 3.0, canalDist);
      float bedTile = step(0.10, fract(world.x / 22.0)) * step(0.10, fract(world.y / 22.0));
      vec3 shallowCol = mix(vec3(0.13, 0.43, 0.46), vec3(0.19, 0.54, 0.56), bedTile);
      vec3 deepCol = mix(vec3(0.07, 0.27, 0.34), vec3(0.10, 0.35, 0.41), bedTile);
      vec3 waterCol = mix(shallowCol, deepCol, depth * 0.68 + 0.14);
      // Recessed stone rim cast shadow
      vec2 wShift = world - sunDir.xy * 11.0;
      float sLoop = abs(sdRoundBox(wShift, vec2(innerX, innerY), 56.0));
      float sSide = max(abs(wShift.y), -(abs(wShift.x) - innerX));
      float inRecessShadow = smoothstep(canalHalfW - 2.0, canalHalfW + 5.0, max(min(sLoop, sSide), dArena + 28.0));
      waterCol *= mix(1.0, 0.50, inRecessShadow * 0.85);
      // Periodic bronze stepping grates every ~124px so rills read shallow & walkable
      float grateAxis = abs(abs(world.x) - innerX) < 28.0 ? world.y : world.x;
      float grateCell = abs(fract(grateAxis / 124.0) - 0.5) * 124.0;
      float inGrate = smoothstep(14.0, 11.0, grateCell);
      float grateBar = step(0.32, abs(fract(grateAxis / 7.5) - 0.5));
      waterCol = mix(waterCol, mix(vec3(0.18, 0.15, 0.13), vec3(0.50, 0.37, 0.22), grateBar), inGrate * 0.72);
      float foam = smoothstep(canalHalfW - 2.2, canalHalfW + 0.2, canalDist);
      waterCol = mix(waterCol, vec3(0.68, 0.84, 0.82), foam * 0.28 * (1.0 - inRecessShadow * 0.5));
      terraCol = mix(terraCol, waterCol, waterMask);
      waterOut = waterMask * (1.0 - inGrate * 0.85) * (1.0 - inRecessShadow * 0.5);
    }

    if (dBridge < 5.0 && rawCanalDist < canalHalfW + 12.0) {
      float bMask = smoothstep(3.0, -1.5, dBridge);
      vec3 bStone = warmStone * vec3(1.09, 1.01, 0.89);
      float curb = smoothstep(-10.0, -4.0, dBridge) * (1.0 - smoothstep(-1.5, 1.5, dBridge));
      float curbEdge = smoothstep(-3.0, 0.0, dBridge);
      bStone = mix(bStone, bStone * vec3(1.06, 1.02, 0.96) + vec3(0.06, 0.05, 0.03), curb * 0.85);
      bStone *= mix(1.0, 0.48, curbEdge * 0.82);
      terraCol = mix(terraCol, bStone, bMask);
    }

    // 6. Natural recessed mortar-jointed circular soot apron under kilns (no pasted flat tan octagons!)
    for (int i = 0; i < 4; i++) {
      vec2 kp = u_kilns[i].xy;
      vec2 dp = world - kp - vec2(0.0, 6.0);
      float dRing = length(dp * vec2(0.92, 1.24));
      if (dRing < 66.0) {
        float angK = atan(dp.y, dp.x);
        float stoneSeg = step(0.10, fract((angK + 3.14159) * 14.0 / 6.2831853));
        float softSoot = smoothstep(64.0, 24.0, dRing) * 0.22;
        float collar = smoothstep(50.0, 44.0, dRing) * (1.0 - smoothstep(41.0, 36.0, dRing));
        terraCol *= (1.0 - softSoot);
        terraCol = mix(terraCol, mix(darkBasalt * 0.90, terraCol * 0.82, stoneSeg), collar * 0.56);
      }
    }

    // 7. Signature SUNGLAZE diagonal Mediterranean sunlight vs cool luminous slate shadows
    float diagSun = dot(world, normalize(vec2(0.76, -0.65)));
    float sunBandA = smoothstep(-190.0, 140.0, diagSun + macroA * 180.0);
    float shadowBand = smoothstep(510.0, 840.0, length(world * vec2(0.76, 1.04)));
    // Rhythmic arcade slat shadows along upper-left & northern wall buttresses
    float slat = smoothstep(0.18, 0.84, sin((world.x + world.y * 1.15) * 0.017) * 0.5 + 0.5);
    float nwCorner = smoothstep(140.0, -560.0, world.x + world.y * 1.25);
    float nButtressShadow = smoothstep(-u_halfArena.y + 115.0, -u_halfArena.y, world.y) *
      smoothstep(0.15, 0.72, sin((world.x + world.y * 0.65 + 40.0) * 0.0285) * 0.5 + 0.5) * 0.28;
    float coolShadow = clamp(shadowBand * 0.34 + nwCorner * slat * 0.24 + nButtressShadow, 0.0, 0.48);
    float innerWallShade = max(
      smoothstep(-u_halfArena.y + 84.0, -u_halfArena.y, world.y) * 0.32,
      smoothstep(-u_halfArena.x + 88.0, -u_halfArena.x, world.x) * 0.28
    );
    coolShadow = max(coolShadow, innerWallShade);
    vec3 warmGrade = vec3(1.22, 1.10, 0.90);
    vec3 coolGrade = vec3(0.69, 0.74, 0.91);
    terraCol *= mix(vec3(1.03, 1.00, 0.95), warmGrade, sunBandA * 0.54);
    terraCol *= mix(vec3(1.0), coolGrade, coolShadow);
    // Warm sunlit bounce in central sanctuary plaza & boss seal center
    float plazaSun = smoothstep(370.0, 60.0, length(world - vec2(-40.0, -25.0)));
    float bossSun = smoothstep(260.0, 40.0, length(world - vec2(-20.0, -495.0)));
    terraCol += vec3(0.065, 0.055, 0.03) * max(plazaSun, bossSun * 0.85) * (1.0 - waterOut);
    color = terraCol;
  }

  fragColor = vec4(clamp(color, 0.0, 1.0), waterOut);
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

// Visual-only size & flip styling for single-source-of-truth sim-core `ARENA_PROPS`.
function getArenaPropVisual(prop: (typeof ARENA_PROPS)[number]): { readonly sz: number; readonly flip: boolean } {
  switch (prop.id) {
    case 1: return { sz: 72, flip: false };
    case 2: return { sz: 68, flip: true };
    case 3: return { sz: 84, flip: false };
    case 4: return { sz: 86, flip: true };
    case 5: return { sz: 76, flip: false };
    case 6: return { sz: 72, flip: true };
    case 7: return { sz: 64, flip: false };
    case 8: return { sz: 66, flip: true };
    case 9: return { sz: 58, flip: false };
    case 10: return { sz: 66, flip: true };
    case 11: return { sz: 80, flip: false };
    case 12: return { sz: 84, flip: true };
    case 13: return { sz: 80, flip: true };
    case 14: return { sz: 84, flip: false };
    default: return { sz: Math.round(prop.radius * 2.8), flip: prop.id % 2 === 0 };
  }
}

function sdRoundBoxJs(px: number, py: number, bx: number, by: number, r: number): number {
  const qx = Math.abs(px) - bx + r;
  const qy = Math.abs(py) - by + r;
  const mx = Math.max(qx, 0);
  const my = Math.max(qy, 0);
  return Math.hypot(mx, my) + Math.min(Math.max(qx, qy), 0) - r;
}

/** Matches COURTYARD_BAKE_FRAG shallow aqueduct rill water footprint (for honest wading ripples). */
function isInsideAqueductRill(
  wx: number,
  wy: number,
  kilns: ReadonlyArray<{ readonly x: number; readonly y: number }>,
  halfW: number,
  halfH: number,
): boolean {
  const ax = Math.abs(wx);
  const ay = Math.abs(wy);
  const dArena = sdRoundBoxJs(wx, wy, halfW, halfH, 18);
  const innerX = 408;
  const innerY = 236;
  const dLoop = Math.abs(sdRoundBoxJs(wx, wy, innerX, innerY, 56));
  const onSide = Math.max(ay, -(ax - innerX));
  let dist = Math.max(Math.min(dLoop, onSide), dArena + 28);
  for (let i = 0; i < kilns.length; i += 1) {
    const k = kilns[i];
    if (k) dist = Math.max(dist, 108 - Math.hypot(wx - k.x, wy - k.y));
  }
  const bridgeNS = Math.max(ax - 114, ay > 330 ? 999 : Math.abs(ay - innerY) - 42);
  const bridgeEW = Math.max(ay - 68, Math.abs(ax - innerX) - 42);
  const bridgeOuterEW = Math.max(ay - 60, Math.abs(ax - 770) - 42);
  const dBridge = Math.min(bridgeNS, bridgeEW, bridgeOuterEW);
  return dist < 16 && dBridge > 0;
}

// ---------------------------------------------------------------------------


// ---------------------------------------------------------------------------
// Hybrid Sunlit Renderer:
// - Offscreen WebGL2 GLSL ES 3.00 bakes the 2048x1440 Sobel normal-mapped
//   courtyard, turquoise parapet frieze, Boss sun-forge seal & aqueduct rills.
// - Live 60 FPS compositor renders cached painterly sprites (pre-baked
//   sunlit rim, molten-gold Gild-Fuse contours & hit-flash masks), soft
//   oblique shadows, inked cel-shaded VFX & top-priority crimson danger rings
//   onto one opaque #game-canvas (eliminating SwiftShader dual-canvas & shader stalls).
// ---------------------------------------------------------------------------

export class SunlitWebGL2Renderer implements ArenaRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly diegeticLayer: HTMLDivElement;
  private readonly dPips: HTMLDivElement[] = [];
  private readonly dReforms: Array<{ root: HTMLDivElement; arc: SVGCircleElement; num: HTMLSpanElement }> = [];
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

  private bakedBgCanvas: HTMLCanvasElement | null = null;
  private bakedCourtyardKey = '';
  private readonly bakeHalfW = 1350;
  private readonly bakeHalfH = 950;
  private readonly bakedW = 2048;
  private readonly bakedH = 1440;

  private assets: LoadedBakedAssets | null = null;
  private readonly spriteCache = new Map<string, HTMLCanvasElement>();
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
  private prevHeroX = 0;
  private prevHeroY = 0;
  private hasPrevHero = false;

  public constructor(canvas: HTMLCanvasElement, _overlayEl?: HTMLElement) {
    this.canvas = canvas;
    const staleBg = document.getElementById('courtyard-bg-canvas');
    if (staleBg) staleBg.remove();

    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) {
      throw new Error('2D rendering context is unavailable on #game-canvas.');
    }
    this.ctx = ctx;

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
      svg.setAttribute('viewBox', '0 0 34 34');
      svg.setAttribute('width', '34');
      svg.setAttribute('height', '34');
      const bgRing = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      bgRing.setAttribute('cx', '17');
      bgRing.setAttribute('cy', '17');
      bgRing.setAttribute('r', '14');
      bgRing.setAttribute('fill', 'none');
      bgRing.setAttribute('stroke', 'rgba(20,12,8,0.78)');
      bgRing.setAttribute('stroke-width', '4.2');
      const fgArc = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      fgArc.setAttribute('cx', '17');
      fgArc.setAttribute('cy', '17');
      fgArc.setAttribute('r', '14');
      fgArc.setAttribute('fill', 'none');
      fgArc.setAttribute('stroke', '#82e8d4');
      fgArc.setAttribute('stroke-width', '2.8');
      fgArc.setAttribute('transform', 'rotate(-90 17 17)');
      const circ = 2 * Math.PI * 14;
      fgArc.setAttribute('stroke-dasharray', String(circ));
      fgArc.setAttribute('stroke-dashoffset', String(circ));
      svg.appendChild(bgRing);
      svg.appendChild(fgArc);
      ref.appendChild(svg);
      const refNum = document.createElement('span');
      refNum.className = 'd-reform-num';
      refNum.textContent = String(i + 1);
      ref.appendChild(refNum);
      this.diegeticLayer.appendChild(ref);
      this.dReforms.push({ root: ref, arc: fgArc, num: refNum });

      const kb = document.createElement('div');
      kb.className = 'd-kiln-badge';
      kb.hidden = true;
      kb.textContent = 'KILN · E';
      const dotR = document.createElement('span');
      dotR.className = 'd-kiln-dot repair';
      dotR.textContent = 'MEND';
      dotR.title = 'Mends cracked Hero & shattered band';
      dotR.hidden = true;
      const dotA = document.createElement('span');
      dotA.className = 'd-kiln-dot afford';
      dotA.textContent = 'BUY';
      dotA.title = 'Can afford a Guardian piece';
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

    this.resize();
    this.ready = loadBakedAssets()
      .then((loaded) => {
        this.assets = loaded;
        this.spriteCache.clear();
      })
      .catch((err) => {
        console.error('[SunlitWebGL2Renderer] Failed to load atlases:', err);
      });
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
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  public resetCosmetics(): void {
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
    this.prevHeroX = 0;
    this.prevHeroY = 0;
    this.hasPrevHero = false;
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
          this.pushCallout(ev.x, ev.y - 68, 'ECHO!', '#90f5e6', tick, 1.1);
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

  private bakeCourtyardWebGL2(
    halfW: number,
    halfH: number,
    kilns: ReadonlyArray<{ readonly x: number; readonly y: number }>,
  ): HTMLCanvasElement | null {
    const fboW = this.bakedW;
    const fboH = this.bakedH;
    const off = document.createElement('canvas');
    off.width = fboW;
    off.height = fboH;
    const offCtx = off.getContext('2d', { alpha: false });
    if (!offCtx) return null;

    const loaded = this.assets;
    let bakedPixels = false;

    const glCanvas = document.createElement('canvas');
    glCanvas.width = fboW;
    glCanvas.height = fboH;
    const gl = glCanvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: true,
    });
    if (gl) {
      try {
        const prog = createProgram(gl, COURTYARD_VERT, COURTYARD_BAKE_FRAG);
        const vao = gl.createVertexArray();
        const vbo = gl.createBuffer();
        const fbo = gl.createFramebuffer();
        const targetTex = gl.createTexture();
        const fallback = createWhiteFallbackTexture(gl);
        const createdTex: WebGLTexture[] = [fallback];

        const uploadTile = (img: HTMLImageElement | undefined): WebGLTexture => {
          if (!img) return fallback;
          const tex = gl.createTexture();
          if (!tex) return fallback;
          gl.bindTexture(gl.TEXTURE_2D, tex);
          gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 0);
          gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
          gl.generateMipmap(gl.TEXTURE_2D);
          createdTex.push(tex);
          return tex;
        };

        const uploadCropped = (atlasKey: AtlasTextureKey, frameName: string): WebGLTexture => {
          const img = loaded?.images[atlasKey];
          const frame = loaded?.manifest.frames[frameName];
          if (!img || !frame) {
            const t = gl.createTexture();
            if (!t) return fallback;
            gl.bindTexture(gl.TEXTURE_2D, t);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 0]));
            createdTex.push(t);
            return t;
          }
          const [sx, sy, sw, sh] = frame.px;
          const tmp = document.createElement('canvas');
          tmp.width = sw;
          tmp.height = sh;
          const tctx = tmp.getContext('2d');
          if (!tctx) return fallback;
          tctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
          const t = gl.createTexture();
          if (!t) return fallback;
          gl.bindTexture(gl.TEXTURE_2D, t);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, tmp);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
          gl.generateMipmap(gl.TEXTURE_2D);
          createdTex.push(t);
          return t;
        };

        if (vao && vbo && fbo && targetTex) {
          gl.bindVertexArray(vao);
          gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
          gl.bufferData(
            gl.ARRAY_BUFFER,
            new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
            gl.STATIC_DRAW,
          );
          const posLoc = gl.getAttribLocation(prog, 'a_pos');
          gl.enableVertexAttribArray(posLoc);
          gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

          gl.bindTexture(gl.TEXTURE_2D, targetTex);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, 0);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, fboW, fboH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
          gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
          gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, targetTex, 0);
          gl.viewport(0, 0, fboW, fboH);
          gl.disable(gl.BLEND);
          gl.useProgram(prog);
          gl.uniform2f(gl.getUniformLocation(prog, 'u_bakeHalf'), this.bakeHalfW, this.bakeHalfH);
          gl.uniform2f(gl.getUniformLocation(prog, 'u_halfArena'), halfW, halfH);
          const bkKilns = new Float32Array(16);
          for (let i = 0; i < 4; i += 1) {
            const k = kilns[i];
            if (!k) continue;
            bkKilns[i * 4] = k.x;
            bkKilns[i * 4 + 1] = k.y;
          }
          gl.uniform4fv(gl.getUniformLocation(prog, 'u_kilns'), bkKilns);

          const terraTex = uploadTile(loaded?.images.terracotta_floor);
          const limeTex = uploadTile(loaded?.images.limestone_apron);
          const mosaicTex = uploadCropped('atlas_actors', 'plaza_mosaic');
          const sealTex = uploadCropped('atlas_decor', 'boss_seal');

          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, terraTex);
          gl.uniform1i(gl.getUniformLocation(prog, 'u_terra'), 0);
          gl.activeTexture(gl.TEXTURE1);
          gl.bindTexture(gl.TEXTURE_2D, limeTex);
          gl.uniform1i(gl.getUniformLocation(prog, 'u_lime'), 1);
          gl.activeTexture(gl.TEXTURE2);
          gl.bindTexture(gl.TEXTURE_2D, mosaicTex);
          gl.uniform1i(gl.getUniformLocation(prog, 'u_mosaic'), 2);
          gl.activeTexture(gl.TEXTURE3);
          gl.bindTexture(gl.TEXTURE_2D, sealTex);
          gl.uniform1i(gl.getUniformLocation(prog, 'u_bossSeal'), 3);

          gl.drawArrays(gl.TRIANGLES, 0, 6);
          const pixels = new Uint8Array(fboW * fboH * 4);
          gl.readPixels(0, 0, fboW, fboH, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
          for (let pi = 3; pi < pixels.length; pi += 4) pixels[pi] = 255;
          offCtx.putImageData(new ImageData(new Uint8ClampedArray(pixels.buffer), fboW, fboH), 0, 0);
          bakedPixels = true;

          gl.deleteTexture(targetTex);
          gl.deleteFramebuffer(fbo);
          gl.deleteBuffer(vbo);
          gl.deleteVertexArray(vao);
        }
        for (const t of createdTex) gl.deleteTexture(t);
        gl.deleteProgram(prog);
      } catch (err) {
        console.warn('[SunlitWebGL2Renderer] Offscreen WebGL2 courtyard bake fallback:', err);
      } finally {
        gl.getExtension('WEBGL_lose_context')?.loseContext();
      }
    }

    if (!bakedPixels) {
      offCtx.fillStyle = '#7a4a32';
      offCtx.fillRect(0, 0, fboW, fboH);
    }

    // Stamp static perimeter cypress + courtyard decor props (+ soft shadows) ONCE onto baked canvas
    if (loaded) {
      const sxPerW = fboW / (this.bakeHalfW * 2);
      const syPerH = fboH / (this.bakeHalfH * 2);
      const stampStatic = (
        frameName: string,
        wx: number,
        wy: number,
        sz: number,
        flipX: boolean,
      ): void => {
        const frame = loaded.manifest.frames[frameName];
        if (!frame) return;
        const px = ((wx / this.bakeHalfW) * 0.5 + 0.5) * fboW;
        const py = ((wy / this.bakeHalfH) * 0.5 + 0.5) * fboH;
        const dw = sz * sxPerW;
        const dh = sz * syPerH;
        const anchorY = dh * frame.anchorY;
        offCtx.save();
        offCtx.fillStyle = 'rgba(26, 20, 38, 0.34)';
        offCtx.beginPath();
        offCtx.ellipse(px + dw * 0.14, py - dh * 0.04, dw * 0.42, dh * 0.14, 0.14, 0, Math.PI * 2);
        offCtx.fill();
        offCtx.translate(px, py);
        if (flipX) offCtx.scale(-1, 1);
        drawAtlasSprite2D(offCtx, loaded, frameName, -dw * 0.5, -anchorY, dw, dh);
        offCtx.restore();
      };
      for (const f of PERIMETER_FOLIAGE) {
        stampStatic('cypress', f.x, f.y, 128 * f.s, f.flip);
      }
      // Stamp orthographic northern Mediterranean archway wall facade — center gate ONCE,
      // flanks extended cleanly with zero-bougainvillea stone niche bays (edge-matched 0↔0 and u1↔u1, zero repeated gates!)
      const wallFrame = loaded.manifest.frames['north_archway'];
      if (wallFrame && loaded.images.north_archway) {
        const wallImg = loaded.images.north_archway;
        const sxPerW = fboW / (this.bakeHalfW * 2);
        const syPerH = fboH / (this.bakeHalfH * 2);
        const mainWorldW = 640;
        const mainWorldH = mainWorldW / Math.max(0.5, wallFrame.aspect);
        const wallW = mainWorldW * sxPerW;
        const wallH = mainWorldH * syPerH;
        const pyBase = ((-halfH + 18) / this.bakeHalfH * 0.5 + 0.5) * fboH;
        const px0 = (0 / this.bakeHalfW * 0.5 + 0.5) * fboW;
        offCtx.drawImage(wallImg, px0 - wallW * 0.5, pyBase - wallH, wallW, wallH);

        const [wsx, wsy, wsw, wsh] = wallFrame.px;
        const baySw = Math.round(wsw * 0.2);
        const bayWorldW = mainWorldW * (baySw / wsw);
        const bayDrawW = bayWorldW * sxPerW;
        for (let k = 0; k < 8; k += 1) {
          const offsetW = mainWorldW * 0.5 + bayWorldW * 0.5 - 1 + k * (bayWorldW - 1);
          const lx = (-offsetW / this.bakeHalfW * 0.5 + 0.5) * fboW;
          const rx = (offsetW / this.bakeHalfW * 0.5 + 0.5) * fboW;
          offCtx.save();
          offCtx.translate(lx, pyBase);
          if (k % 2 === 0) offCtx.scale(-1, 1);
          offCtx.drawImage(wallImg, wsx, wsy, baySw, wsh, -bayDrawW * 0.5, -wallH, bayDrawW, wallH);
          offCtx.restore();
          offCtx.save();
          offCtx.translate(rx, pyBase);
          if (k % 2 === 1) offCtx.scale(-1, 1);
          offCtx.drawImage(wallImg, wsx, wsy, baySw, wsh, -bayDrawW * 0.5, -wallH, bayDrawW, wallH);
          offCtx.restore();
        }
        // Grounded soft ambient occlusion & subtle diagonal sunlit wall shadow onto terracotta flags
        const aoH = Math.round(52 * (fboH / (this.bakeHalfH * 2)));
        const aoGrad = offCtx.createLinearGradient(0, pyBase - 4, 0, pyBase + aoH);
        aoGrad.addColorStop(0, 'rgba(34, 21, 14, 0.42)');
        aoGrad.addColorStop(0.35, 'rgba(42, 26, 17, 0.19)');
        aoGrad.addColorStop(1, 'rgba(42, 26, 17, 0)');
        offCtx.fillStyle = aoGrad;
        offCtx.fillRect(0, pyBase - 4, fboW, aoH + 4);
      }
      if (loaded.images.atlas_decor) {
        // Keep warm brazier firelight pools baked onto the floor while ARENA_PROPS sprites Y-sort live with actors!
        for (const prop of ARENA_PROPS) {
          if (prop.kind === 'brazier_urn') {
            const px = ((prop.x / this.bakeHalfW) * 0.5 + 0.5) * fboW;
            const py = ((prop.y / this.bakeHalfH) * 0.5 + 0.5) * fboH;
            const rGlow = 56 * (fboW / (this.bakeHalfW * 2));
            const gg = offCtx.createRadialGradient(px, py, 2, px, py, rGlow);
            gg.addColorStop(0, 'rgba(255, 168, 62, 0.36)');
            gg.addColorStop(0.55, 'rgba(255, 118, 34, 0.14)');
            gg.addColorStop(1, 'rgba(255, 118, 34, 0)');
            offCtx.fillStyle = gg;
            offCtx.beginPath();
            offCtx.arc(px, py, rGlow, 0, Math.PI * 2);
            offCtx.fill();
          }
        }
      }
    }

    return off;
  }

  private getSpriteVariant(
    frameName: string,
    variant: 'base' | 'rim' | 'gilded' | 'flash_ivory' | 'flash_crimson' | 'stagger',
  ): HTMLCanvasElement | null {
    const cacheKey = `${frameName}:${variant}`;
    const hit = this.spriteCache.get(cacheKey);
    if (hit) return hit;

    const assets = this.assets;
    if (!assets) return null;
    const frame = assets.manifest.frames[frameName];
    if (!frame) return null;
    const atlasEntry = Object.entries(assets.manifest.textures).find(([, path]) => path === frame.atlas);
    const atlasImg = atlasEntry ? assets.images[atlasEntry[0] as AtlasTextureKey] : undefined;
    if (!atlasImg) return null;

    const [sx, sy, sw, sh] = frame.px;
    const out = document.createElement('canvas');
    out.width = sw;
    out.height = sh;
    const octx = out.getContext('2d');
    if (!octx) return null;

    if (variant === 'gilded') {
      // 8-direction molten-gold outer contour strictly reserved for Gild-Fused 3-piece guardians!
      const sil = document.createElement('canvas');
      sil.width = sw;
      sil.height = sh;
      const sctx = sil.getContext('2d');
      if (sctx) {
        sctx.drawImage(atlasImg, sx, sy, sw, sh, 0, 0, sw, sh);
        sctx.globalCompositeOperation = 'source-in';
        sctx.fillStyle = '#ffd242';
        sctx.fillRect(0, 0, sw, sh);
        const dirs = [
          [2.0, 0], [-2.0, 0], [0, 2.0], [0, -2.0],
          [1.45, 1.45], [-1.45, 1.45], [1.45, -1.45], [-1.45, -1.45],
        ];
        for (const d of dirs) octx.drawImage(sil, d[0]!, d[1]!);
      }
      octx.drawImage(atlasImg, sx, sy, sw, sh, 0, 0, sw, sh);
      // Warm inner gold shimmer glaze
      octx.save();
      octx.globalCompositeOperation = 'source-atop';
      const grad = octx.createLinearGradient(0, 0, sw, sh);
      grad.addColorStop(0, 'rgba(255, 224, 110, 0.28)');
      grad.addColorStop(0.5, 'rgba(255, 240, 175, 0.08)');
      grad.addColorStop(1, 'rgba(255, 198, 56, 0.26)');
      octx.fillStyle = grad;
      octx.fillRect(0, 0, sw, sh);
      octx.restore();
    } else if (variant === 'flash_ivory' || variant === 'flash_crimson' || variant === 'stagger') {
      octx.drawImage(atlasImg, sx, sy, sw, sh, 0, 0, sw, sh);
      octx.globalCompositeOperation = 'source-atop';
      octx.fillStyle =
        variant === 'flash_ivory'
          ? 'rgba(255, 248, 224, 0.85)'
          : variant === 'flash_crimson'
            ? 'rgba(255, 62, 82, 0.82)'
            : 'rgba(255, 214, 130, 0.28)';
      octx.fillRect(0, 0, sw, sh);
    } else if (variant === 'rim') {
      octx.drawImage(atlasImg, sx, sy, sw, sh, 0, 0, sw, sh);
      const isSwarmer = frameName === 'swarmer';
      const isThrower = frameName === 'thrower';
      const isHeavy = frameName === 'heavy';
      const imgData = octx.getImageData(0, 0, sw, sh);
      const data = imgData.data;
      for (let y = 0; y < sh; y += 1) {
        for (let x = 0; x < sw; x += 1) {
          const idx = (y * sw + x) * 4;
          const a = data[idx + 3] ?? 0;
          if (a < 120) continue;
          let r = data[idx] ?? 0;
          let g = data[idx + 1] ?? 0;
          let b = data[idx + 2] ?? 0;

          // Tier-4 cool ash-slate / soot-iron shift for unmistakable figure-ground pop on warm terracotta
          // and clear visual separation of minor `heavy` brutes from the bronze/teal Kiln-Warden Boss!
          if (isSwarmer) {
            r = Math.min(255, Math.round(r * 0.84 + 14));
            g = Math.min(255, Math.round(g * 0.96 + 18));
            b = Math.min(255, Math.round(b * 1.16 + 26));
          } else if (isThrower) {
            // Preserve bright glowing fiery censer embers (broad warm-orange mask) while cooling armor plate!
            const isFire = r > 148 && g > 48 && r - b > 48;
            if (!isFire) {
              r = Math.min(255, Math.round(r * 0.78 + 12));
              g = Math.min(255, Math.round(g * 0.96 + 16));
              b = Math.min(255, Math.round(b * 1.16 + 22));
            }
          } else if (isHeavy) {
            // Dark forged iron-slate plates + keep glowing amber furnace eye-slit & chest blazing warm
            const isFurnaceGlow = r > 145 && g > 46 && r - b > 46;
            if (!isFurnaceGlow) {
              r = Math.min(255, Math.round(r * 0.62 + 12));
              g = Math.min(255, Math.round(g * 0.70 + 18));
              b = Math.min(255, Math.round(b * 0.88 + 28));
            }
          }

          if (y >= 2 && x >= 2) {
            const nbA = data[((y - 2) * sw + (x - 2)) * 4 + 3] ?? 0;
            if (nbA < 90) {
              const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
              const boost = lum < 0.30 ? 1.95 : 1.08;
              const rimR = isSwarmer || isHeavy || isThrower ? 68 : 56;
              const rimG = isSwarmer || isHeavy || isThrower ? 74 : 46;
              const rimB = isSwarmer || isHeavy || isThrower ? 82 : 30;
              r = Math.min(255, Math.round(r + rimR * boost));
              g = Math.min(255, Math.round(g + rimG * boost));
              b = Math.min(255, Math.round(b + rimB * boost));
            }
          }
          data[idx] = r;
          data[idx + 1] = g;
          data[idx + 2] = b;
        }
      }
      octx.putImageData(imgData, 0, 0);
      if (frameName === 'boss') {
        // Warm kiln-ceramic & bronze sunlit glaze so Kiln-Warden harmonizes with sunlit terracotta
        octx.save();
        octx.globalCompositeOperation = 'source-atop';
        const wg = octx.createLinearGradient(0, 0, sw, sh);
        wg.addColorStop(0, 'rgba(255, 206, 140, 0.22)');
        wg.addColorStop(0.5, 'rgba(218, 128, 72, 0.10)');
        wg.addColorStop(1, 'rgba(42, 92, 98, 0.10)');
        octx.fillStyle = wg;
        octx.fillRect(0, 0, sw, sh);
        octx.restore();
      }
    } else if (frameName === 'drop_gold') {
      // Smooth 2-step mip downsample + amber-bronze tint so small coins read crisp & minted (zero grain!)
      const m1 = document.createElement('canvas');
      m1.width = 96;
      m1.height = 96;
      const m1ctx = m1.getContext('2d');
      if (m1ctx) {
        m1ctx.imageSmoothingEnabled = true;
        m1ctx.imageSmoothingQuality = 'high';
        m1ctx.drawImage(atlasImg, sx, sy, sw, sh, 0, 0, 96, 96);
        m1ctx.globalCompositeOperation = 'source-atop';
        m1ctx.fillStyle = 'rgba(182, 118, 42, 0.24)';
        m1ctx.fillRect(0, 0, 96, 96);
      }
      const coinOut = document.createElement('canvas');
      coinOut.width = 48;
      coinOut.height = 48;
      const cctx = coinOut.getContext('2d');
      if (cctx) {
        cctx.imageSmoothingEnabled = true;
        cctx.imageSmoothingQuality = 'high';
        cctx.drawImage(m1, 0, 0, 96, 96, 0, 0, 48, 48);
        // Subtle crisp bronze rim specular highlight dot (keeps bright molten gold strictly for Gild-Fused!)
        cctx.save();
        cctx.globalCompositeOperation = 'source-atop';
        const cg = cctx.createRadialGradient(16, 14, 1, 20, 18, 16);
        cg.addColorStop(0, 'rgba(255, 240, 204, 0.65)');
        cg.addColorStop(0.5, 'rgba(255, 224, 152, 0.12)');
        cg.addColorStop(1, 'rgba(92, 48, 16, 0.18)');
        cctx.fillStyle = cg;
        cctx.fillRect(0, 0, 48, 48);
        cctx.restore();
        this.spriteCache.set(cacheKey, coinOut);
        return coinOut;
      }
      octx.drawImage(atlasImg, sx, sy, sw, sh, 0, 0, sw, sh);
    } else {
      octx.drawImage(atlasImg, sx, sy, sw, sh, 0, 0, sw, sh);
    }

    this.spriteCache.set(cacheKey, out);
    return out;
  }

  private getTintedVfx(frameName: 'vfx_slash' | 'vfx_lance' | 'vfx_burst' | 'vfx_ring', color: string): HTMLCanvasElement | null {
    const cacheKey = `vfx:${frameName}:${color}`;
    const hit = this.spriteCache.get(cacheKey);
    if (hit) return hit;
    const assets = this.assets;
    if (!assets) return null;
    const frame = assets.manifest.frames[frameName];
    if (!frame) return null;
    const atlasImg = assets.images.atlas_courtyard;
    if (!atlasImg) return null;
    const [sx, sy, sw, sh] = frame.px;
    const out = document.createElement('canvas');
    out.width = sw;
    out.height = sh;
    const octx = out.getContext('2d');
    if (!octx) return null;
    octx.drawImage(atlasImg, sx, sy, sw, sh, 0, 0, sw, sh);
    octx.globalCompositeOperation = 'source-in';
    octx.fillStyle = color;
    octx.fillRect(0, 0, sw, sh);
    this.spriteCache.set(cacheKey, out);
    return out;
  }

  private drawPaintedVfx(
    ctx: CanvasRenderingContext2D,
    frameName: 'vfx_slash' | 'vfx_lance' | 'vfx_burst' | 'vfx_ring',
    cx: number,
    cy: number,
    dw: number,
    dh: number,
    angle: number,
    color: string,
    alpha: number,
  ): boolean {
    if (alpha <= 0.02 || !this.assets) return false;
    const tinted = this.getTintedVfx(frameName, color);
    const umber = this.getTintedVfx(frameName, '#26130c');
    if (!tinted || !umber) return false;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    // Dark sepia dry-brush under-contour for crisp daylight figure-ground contrast
    ctx.globalAlpha = Math.min(1, alpha * 0.52);
    ctx.drawImage(umber, -dw * 0.52, -dh * 0.52 + 2, dw * 1.04, dh * 1.04);
    // Vibrant glazed gouache body
    ctx.globalAlpha = Math.min(1, alpha * 0.96);
    ctx.drawImage(tinted, -dw * 0.5, -dh * 0.5, dw, dh);
    // Crisp sunlit bristle highlights from original painted mask
    ctx.globalAlpha = Math.min(1, alpha * 0.44);
    drawAtlasSprite2D(ctx, this.assets, frameName, -dw * 0.5, -dh * 0.5, dw, dh);
    ctx.restore();
    return true;
  }

  private drawSoftGlow(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    rgb: string,
    alpha: number,
  ): void {
    if (alpha <= 0.005 || rx <= 0.5 || ry <= 0.5) return;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(rx, ry);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, `rgba(${rgb}, ${alpha.toFixed(3)})`);
    g.addColorStop(0.55, `rgba(${rgb}, ${(alpha * 0.42).toFixed(3)})`);
    g.addColorStop(1, `rgba(${rgb}, 0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, 1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawCeramicShard(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    hw: number,
    hh: number,
    ang: number,
    color: string,
    alpha: number,
  ): void {
    if (alpha <= 0.02) return;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(ang);
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.beginPath();
    ctx.moveTo(0, -hh * 0.95);
    ctx.lineTo(hw * 0.88, hh * 0.25);
    ctx.lineTo(hw * 0.14, hh * 0.92);
    ctx.lineTo(-hw * 0.92, hh * 0.18);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    // Lit bevel facet
    ctx.beginPath();
    ctx.moveTo(0, -hh * 0.95);
    ctx.lineTo(hw * 0.88, hh * 0.25);
    ctx.lineTo(0.0, hh * 0.12);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255, 246, 224, 0.34)';
    ctx.fill();
    ctx.strokeStyle = '#24140e';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, -hh * 0.95);
    ctx.lineTo(hw * 0.88, hh * 0.25);
    ctx.lineTo(hw * 0.14, hh * 0.92);
    ctx.lineTo(-hw * 0.92, hh * 0.18);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }

  private drawInkedCrescent(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    radius: number,
    angle: number,
    halfArc: number,
    thickFrac: number,
    color: string,
    alpha: number,
  ): void {
    if (alpha <= 0.02 || radius < 8) return;
    const steps = 18;
    const outerR = radius * 0.97;
    const ptsOut: Array<[number, number]> = [];
    const ptsIn: Array<[number, number]> = [];
    const ptsLead: Array<[number, number]> = [];
    for (let i = 0; i <= steps; i += 1) {
      const t = (i / steps) * 2 - 1; // -1..1
      const a = t * halfArc;
      const taper = Math.pow(Math.max(0, 1 - t * t), 0.72);
      const thick = radius * thickFrac * (0.08 + 0.92 * taper);
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      ptsOut.push([ca * outerR, sa * outerR]);
      ptsIn.push([ca * (outerR - thick), sa * (outerR - thick)]);
      ptsLead.push([ca * (outerR - thick * 0.32), sa * (outerR - thick * 0.32)]);
    }

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));

    const buildPath = (): void => {
      ctx.beginPath();
      ctx.moveTo(ptsOut[0]![0], ptsOut[0]![1]);
      for (let i = 1; i < ptsOut.length; i += 1) ctx.lineTo(ptsOut[i]![0], ptsOut[i]![1]);
      for (let i = ptsIn.length - 1; i >= 0; i -= 1) ctx.lineTo(ptsIn[i]![0], ptsIn[i]![1]);
      ctx.closePath();
    };

    buildPath();
    ctx.fillStyle = color;
    ctx.fill();

    // Hard stepped sunlit cel highlight along leading blade edge
    ctx.beginPath();
    ctx.moveTo(ptsOut[0]![0], ptsOut[0]![1]);
    for (let i = 1; i < ptsOut.length; i += 1) ctx.lineTo(ptsOut[i]![0], ptsOut[i]![1]);
    for (let i = ptsLead.length - 1; i >= 0; i -= 1) ctx.lineTo(ptsLead[i]![0], ptsLead[i]![1]);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255, 248, 224, 0.90)';
    ctx.fill();

    // Crisp dark sepia ink outline fading cleanly with slash alpha
    buildPath();
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(42, 22, 16, 0.85)';
    ctx.lineWidth = 2.4;
    ctx.stroke();

    ctx.restore();
  }

  public render(state: RenderState): void {
    const dtTicks = this.lastRenderTick >= 0 && state.tick >= this.lastRenderTick
      ? Math.min(180, Math.max(1, state.tick - this.lastRenderTick))
      : 1;
    this.pruneCosmetics(state.tick);
    const ctx = this.ctx;
    const w = this.cssWidth;
    const h = this.cssHeight;
    const timeSec = state.tick / 60;
    const halfW = state.arena.halfWidth;
    const halfH = state.arena.halfHeight;

    const scale = Math.min(w / 1280, h / 780);
    const halfViewW = (w * 0.5) / scale;
    const halfViewH = (h * 0.5) / scale;

    const marginX = 115;
    const marginTop = 235;
    const marginBottom = 115;
    const minCamX = Math.min(0, -(halfW + marginX - halfViewW));
    const maxCamX = Math.max(0, halfW + marginX - halfViewW);
    const minCamY = Math.min(0, -(halfH + marginTop - halfViewH));
    const maxCamY = Math.max(0, halfH + marginBottom - halfViewH);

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

    if (!this.camInitialized || state.phase === 'title' || dtTicks > 30) {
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
    // Pass 1: WebGL2-baked 2048x1440 sunlit courtyard (baked once, zero GPU stall/frame!)
    // -----------------------------------------------------------------------
    const bakeKey = `${halfW}x${halfH}:${this.assets ? 1 : 0}:${this.assets?.images.atlas_decor ? 1 : 0}`;
    if (this.bakedCourtyardKey !== bakeKey) {
      this.bakedBgCanvas = this.bakeCourtyardWebGL2(halfW, halfH, state.kilns);
      this.bakedCourtyardKey = bakeKey;
    }

    if (this.bakedBgCanvas) {
      const bw = this.bakedBgCanvas.width;
      const bh = this.bakedBgCanvas.height;
      const invW = 0.5 / this.bakeHalfW;
      const invH = 0.5 / this.bakeHalfH;
      const sx = Math.max(0, ((camX - halfViewW) * invW + 0.5) * bw);
      const sy = Math.max(0, ((camY - halfViewH) * invH + 0.5) * bh);
      const sw = Math.min(bw - sx, 2 * halfViewW * invW * bw);
      const sh = Math.min(bh - sy, 2 * halfViewH * invH * bh);
      ctx.drawImage(this.bakedBgCanvas, sx, sy, sw, sh, 0, 0, w, h);
    } else {
      ctx.fillStyle = '#7a4a32';
      ctx.fillRect(0, 0, w, h);
    }

    const bossEnt = state.boss.spawned && !state.boss.defeated
      ? state.enemies.find((e) => e.role === 'boss')
      : undefined;
    const strikeAge = state.tick - state.chorus.lastStrikeTick;
    const strikeLight = strikeAge >= 0 && strikeAge < 18 ? 1.0 - strikeAge / 18 : 0.0;

    ctx.save();
    ctx.translate(w * 0.5, h * 0.5);
    ctx.scale(scale, scale);
    ctx.translate(-camX, -camY);

    // -----------------------------------------------------------------------
    // Pass 2: Ground-Space Decals, Localized Glows, Telegraphs, Chorus Ribbon & Wading Ripples
    // -----------------------------------------------------------------------
    if (bossEnt) {
      const bStag = state.boss.staggered;
      this.drawSoftGlow(ctx, bossEnt.x, bossEnt.y + 12, 165, 118, bStag ? '250, 184, 46' : '224, 62, 26', bStag ? 0.28 : 0.22);
    }
    if (strikeLight > 0.02) {
      this.drawSoftGlow(ctx, state.hero.x, state.hero.y + 6, 155, 115, '255, 235, 184', strikeLight * 0.26);
    }

    for (const d of this.decals) {
      const age = state.tick - d.bornTick;
      const fade = Math.max(0, 1 - age / Math.max(1, d.lifeTicks));
      if (d.kind === 'scorch') {
        this.drawSoftGlow(ctx, d.x, d.y, d.radius, d.radius * 0.82, '34, 20, 14', fade * 0.44);
      } else {
        this.drawCeramicShard(ctx, d.x, d.y, d.radius * 0.42, d.radius * 0.28, d.id * 0.7, '#4a3830', fade * 0.48);
      }
    }

    // Kiln hot ring / warm aura ONLY when Hot or nearly heated (matches sim-core kilnInteractRadius!)
    const kilnRingRx = COMBAT_CONSTANTS.kilnInteractRadius * 0.94;
    const kilnRingRy = COMBAT_CONSTANTS.kilnInteractRadius * 0.72;
    for (const k of state.kilns) {
      if (state.economy.kilnHot) {
        const pulse = 1 + Math.sin(state.tick * 0.14 + k.id) * 0.05;
        this.drawSoftGlow(ctx, k.x, k.y + 8, kilnRingRx * 1.15, kilnRingRy * 1.15, '255, 132, 30', 0.28);
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 178, 56, 0.76)';
        ctx.lineWidth = 4.2;
        ctx.setLineDash([12, 8]);
        ctx.beginPath();
        ctx.ellipse(k.x, k.y + 8, kilnRingRx * pulse, kilnRingRy * pulse, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      } else if (state.economy.kilnHeat01 >= 0.78) {
        const f = state.economy.kilnHeat01;
        ctx.save();
        ctx.strokeStyle = `rgba(235, 158, 72, ${(0.28 * f).toFixed(2)})`;
        ctx.lineWidth = 3.0;
        ctx.setLineDash([10, 9]);
        ctx.beginPath();
        ctx.ellipse(k.x, k.y + 8, kilnRingRx * 0.88, kilnRingRy * 0.88, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    // Resonant Stone Pillar turquoise aura rings
    for (const p of state.pillars) {
      const pp = this.getFlash01(this.pillarPulseUntil.get(p.id), state.tick, 18);
      ctx.save();
      ctx.strokeStyle = `rgba(88, 228, 238, ${(0.28 + pp * 0.54).toFixed(2)})`;
      ctx.lineWidth = 3.2 + pp * 2.4;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + 6, 50 + pp * 38, 36 + pp * 28, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Heavy & Boss Slam Telegraph Cones (crimson, sharp)
    for (const e of state.enemies) {
      if ((e.role !== 'heavy' && e.role !== 'boss') || e.intent !== 'windup') continue;
      const aimAngle = Math.atan2(e.facingY, e.facingX);
      const halfArc = e.role === 'boss' ? 0.85 : 0.72;
      const range = e.role === 'boss' ? 215 : 175;
      const prog = Math.max(0, Math.min(1, e.windupProgress01));
      ctx.save();
      ctx.translate(e.x, e.y);
      ctx.rotate(aimAngle);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, range, -halfArc, halfArc);
      ctx.closePath();
      ctx.fillStyle = 'rgba(244, 34, 66, 0.22)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 224, 230, 0.90)';
      ctx.lineWidth = 2.8;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, range * prog, -halfArc, halfArc);
      ctx.closePath();
      ctx.fillStyle = 'rgba(244, 34, 66, 0.36)';
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.strokeStyle = 'rgba(255, 92, 112, 0.72)';
      ctx.lineWidth = 2.4;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo(e.x, e.y);
      ctx.lineTo(e.targetX, e.targetY);
      ctx.stroke();
      ctx.restore();

      if (e.interruptibleNow) {
        const pulse = 1 + Math.sin(state.tick * 0.32) * 0.08;
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 245, 210, 0.92)';
        ctx.lineWidth = 3.5;
        ctx.setLineDash([10, 7]);
        ctx.beginPath();
        ctx.ellipse(e.x, e.y + 8, (e.radius * 1.65 + 12) * pulse, (e.radius * 0.96 + 8) * pulse, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    // Hero Tier-1 Ground Locator Ring
    const readyPulse = state.chorus.readyFull ? 1 + Math.sin(state.tick * 0.24) * 0.07 : 1;
    ctx.save();
    ctx.strokeStyle = state.chorus.readyFull ? 'rgba(255, 248, 214, 0.92)' : 'rgba(240, 232, 210, 0.66)';
    ctx.lineWidth = state.chorus.readyFull ? 3.8 : 2.8;
    ctx.beginPath();
    ctx.ellipse(state.hero.x, state.hero.y + 6, 33 * readyPulse, 20 * readyPulse, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Charging Chorus Light soft curved pulsing arcs connecting Hero -> 1 -> 2 -> ...
    if (state.chorus.mode === 'chorus') {
      const standing = state.guardians.filter((g) => !g.shattered);
      if (standing.length > 0) {
        const full = state.chorus.readyFull;
        const drawSeg = (x0: number, y0: number, x1: number, y1: number, frac: number, lit: boolean, segIdx: number): void => {
          const dx = x1 - x0;
          const dy = y1 - y0;
          const dist = Math.hypot(dx, dy);
          if (dist < 4) return;
          const nx = -dy / dist;
          const ny = dx / dist;
          const bow = Math.min(24, Math.max(8, dist * 0.14)) * (segIdx % 2 === 0 ? 1 : -1);
          const cx = (x0 + x1) * 0.5 + nx * bow;
          const cy = (y0 + y1) * 0.5 + ny * bow;
          const evalQ = (t: number): [number, number] => {
            const mt = 1 - t;
            return [
              mt * mt * x0 + 2 * mt * t * cx + t * t * x1,
              mt * mt * y0 + 2 * mt * t * cy + t * t * y1,
            ];
          };

          ctx.save();
          ctx.lineCap = 'round';
          // Faint unlit guide arc (keeps 360° perimeter readable without leash clutter)
          ctx.strokeStyle = 'rgba(250, 240, 214, 0.12)';
          ctx.lineWidth = 2.0;
          ctx.beginPath();
          ctx.moveTo(x0, y0);
          ctx.quadraticCurveTo(cx, cy, x1, y1);
          ctx.stroke();

          if (frac > 0.02) {
            const steps = 12;
            const pulseAlpha = full ? 0.52 + 0.16 * Math.sin(state.tick * 0.22 + segIdx) : lit ? 0.42 : 0.28;
            ctx.strokeStyle = full
              ? `rgba(255, 246, 209, ${pulseAlpha.toFixed(2)})`
              : lit
                ? `rgba(250, 232, 188, ${pulseAlpha.toFixed(2)})`
                : `rgba(158, 214, 245, ${pulseAlpha.toFixed(2)})`;
            ctx.lineWidth = full ? 5.6 : 3.8;
            ctx.beginPath();
            ctx.moveTo(x0, y0);
            for (let si = 1; si <= steps; si += 1) {
              const [px, py] = evalQ((si / steps) * frac);
              ctx.lineTo(px, py);
            }
            ctx.stroke();

            ctx.strokeStyle = full ? 'rgba(255, 253, 240, 0.80)' : 'rgba(255, 250, 232, 0.65)';
            ctx.lineWidth = full ? 2.2 : 1.5;
            ctx.stroke();

            const beadT = ((state.tick * 0.028 + segIdx * 0.19) % 1) * frac;
            const [bx, by] = evalQ(beadT);
            this.drawSoftGlow(ctx, bx, by, full ? 8.5 : 5.8, full ? 8.5 : 5.8, '255, 250, 224', 0.86);
          }
          ctx.restore();
        };
        const g0 = standing[0];
        if (g0) drawSeg(state.hero.x, state.hero.y + 4, g0.x, g0.y + 4, g0.chargeFraction, g0.lit, 0);
        for (let i = 1; i < standing.length; i += 1) {
          const prev = standing[i - 1];
          const cur = standing[i];
          if (prev && cur) drawSeg(prev.x, prev.y + 4, cur.x, cur.y + 4, cur.chargeFraction, cur.lit, i);
        }
      }
    }

    // Honest shallow-aqueduct wading ripple rings whenever any unit steps into a rill channel
    const drawRipple = (seed: number, rx: number, ry: number): void => {
      for (let ri = 0; ri < 2; ri += 1) {
        const p = (timeSec * 1.4 + seed * 0.37 + ri * 0.5) % 1;
        ctx.save();
        ctx.strokeStyle = `rgba(204, 246, 244, ${((1 - p) * (ri === 0 ? 0.58 : 0.42)).toFixed(2)})`;
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.ellipse(rx, ry + 6, 12 + p * 18, 7 + p * 10, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    };
    if (isInsideAqueductRill(state.hero.x, state.hero.y + 4, state.kilns, halfW, halfH)) {
      drawRipple(0.1, state.hero.x, state.hero.y + 4);
    }
    for (const g of state.guardians) {
      if (!g.shattered && isInsideAqueductRill(g.x, g.y + 6, state.kilns, halfW, halfH)) {
        drawRipple(g.id, g.x, g.y + 6);
      }
    }
    for (const e of state.enemies) {
      if (isInsideAqueductRill(e.x, e.y + 4, state.kilns, halfW, halfH)) {
        drawRipple(e.id, e.x, e.y + 4);
      }
    }

    // -----------------------------------------------------------------------
    // Pass 3: Soft Oblique Sun Shadows + Y-Sorted Painterly Baked Sprites
    // -----------------------------------------------------------------------
    const litCmds: SpriteDrawCmd[] = [];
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
        const pad = Math.max(dw, dh) * 1.15;
        if (
          cx + pad < camX - halfViewW ||
          cx - pad > camX + halfViewW ||
          footY + 24 < camY - halfViewH ||
          footY - dh - 24 > camY + halfViewH
        ) {
          return;
        }
        if (opts?.castShadow !== false) {
          const isSmall = dw <= 30;
          ctx.save();
          ctx.translate(cx + dw * (isSmall ? 0.08 : 0.11), footY - dh * (isSmall ? 0.04 : 0.08));
          if (!isSmall) ctx.rotate(0.14);
          ctx.fillStyle = `rgba(26, 20, 38, ${(opts?.shadowAlpha ?? 0.35).toFixed(2)})`;
          ctx.beginPath();
          ctx.ellipse(0, 0, dw * (isSmall ? 0.34 : 0.36), dh * (isSmall ? 0.14 : 0.14), 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        litCmds.push({
          sortY: opts?.sortY ?? footY,
          atlasKey,
          frame,
          cx,
          footY,
          drawW: dw,
          drawH: dh,
          flipX: opts?.flipX ?? false,
          tiltRad: opts?.tiltRad ?? 0,
          r: opts?.r ?? 1,
          g: opts?.g ?? 1,
          b: opts?.b ?? 1,
          a: opts?.a ?? 1,
          flash01: opts?.flash01 ?? 0,
          gilded01: opts?.gilded01 ?? 0,
          crackFrac01: opts?.crackFrac01 ?? 0,
          mode: opts?.mode ?? 0,
        });
        // Stash frameName via lookup below by keeping parallel metadata? Better: map in sprite key!
        spriteNames.push(frameName);
      };

      const spriteNames: string[] = [];

      // Minute-0 Kiln-Warden looming menacingly behind northern fortress archway before arrival
      if (!state.boss.spawned && !state.boss.defeated) {
        const loomBob = Math.sin(timeSec * 1.8) * 3;
        pushActor('boss', 'sprite_boss', 0, -halfH + 4 + loomBob, 152, {
          a: 0.94,
          castShadow: false,
          sortY: -halfH - 50,
          mode: 4,
        });
      }

      // Kilns (domed vs stepped octagonal twin-flue variants!)
      for (const k of state.kilns) {
        const hot = state.economy.kilnHot;
        const pulse = hot ? 1 + Math.sin(timeSec * 5.0 + k.id) * 0.025 : 1;
        const useOct = (k.id === 2 || k.id === 3) && Boolean(this.assets?.images.atlas_decor);
        const frameKey = useOct
          ? (hot ? 'kiln_oct_hot' : 'kiln_oct_cold')
          : (hot ? 'kiln_hot' : 'kiln_cold');
        pushActor(frameKey, useOct ? 'atlas_decor' : 'atlas_actors', k.x, k.y + 22, useOct ? 136 : 128, {
          flipX: k.id === 3 || k.id === 4,
          squashX: pulse,
          squashY: hot ? 1 / pulse : 1,
          shadowAlpha: 0.38,
          sortY: k.y + 18,
          mode: 4,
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
          mode: 4,
        });
      }

      // Solid Courtyard Props (Y-sorted live from single-source ARENA_PROPS so units never draw across brazier bowls or flowers!)
      for (const prop of ARENA_PROPS) {
        const vis = getArenaPropVisual(prop);
        const atlasKey: AtlasTextureKey = prop.kind === 'brazier_urn' ? 'atlas_courtyard' : 'atlas_decor';
        pushActor(prop.kind, atlasKey, prop.x, prop.y + 8, vis.sz, {
          flipX: vis.flip,
          shadowAlpha: 0.34,
          sortY: prop.y + 8,
          mode: 4,
        });
      }

      // Drops (faceted jade XP crystal shard, hammered bronze coin, aqua reroll shard)
      for (const d of state.drops) {
        const bob = Math.sin(d.ageTicks * 0.14 + d.id * 0.9) * 2.2;
        const frameKey = d.kind === 'xp' ? 'drop_xp' : d.kind === 'gold' ? 'drop_gold' : 'drop_shard';
        const sz = d.kind === 'shard' ? 32 : d.kind === 'gold' ? 27 : 23;
        pushActor(frameKey, 'atlas_actors', d.x, d.y + 5 + bob, sz, {
          castShadow: true,
          shadowAlpha: d.kind === 'xp' ? 0.34 : 0.28,
          sortY: d.y - 4,
          mode: 4,
        });
      }

      // Enemies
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
            g: e.intent === 'stagger' ? 0.85 : 1,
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

      // Guardians (shattered guardians render as a faint reforming ghost so they never look vanished/bugged!)
      for (const g of state.guardians) {
        const gPulse = this.getFlash01(this.guardianPulseUntil.get(g.id), state.tick, 12);
        const gFlash = this.getFlash01(this.guardianFlashUntil.get(g.id), state.tick, 10);
        const flipX = g.facingX < -0.05;
        const bob = g.shattered ? 0 : Math.sin(timeSec * 4.5 + g.slotIndex * 1.4);
        const sz = (g.gilded ? 90 : 82) * (1 + gPulse * 0.14);
        const crackFrac = g.shattered ? 0 : g.maxCracks > 0 ? g.cracks / g.maxCracks : 0;

        pushActor(g.kind, 'atlas_guardians', g.x, g.y + 22 + bob * 2.1, sz, {
          flipX,
          tiltRad: bob * 0.03,
          squashX: 1 + gPulse * 0.08,
          squashY: 1 - gPulse * 0.06,
          a: g.shattered ? 0.28 + g.reformProgress01 * 0.24 : 1.0,
          flash01: g.shattered ? 0 : gFlash,
          gilded01: g.gilded && !g.shattered ? 1.0 : 0.0,
          crackFrac01: crackFrac,
          mode: g.shattered ? 4 : 0,
          castShadow: !g.shattered,
          shadowAlpha: 0.35,
          sortY: g.shattered ? g.y - 6 : g.y + 8,
        });
      }

      // Hero
      const heroFlash = this.getFlash01(this.heroHitFlashUntil, state.tick, 16);
      const strikeSwing = Math.max(0, 1 - (state.tick - state.chorus.lastStrikeTick) / 14);
      const heroFlipX = state.hero.facingX < -0.08;
      const heroDx = this.hasPrevHero ? state.hero.x - this.prevHeroX : 0;
      const heroDy = this.hasPrevHero ? state.hero.y - this.prevHeroY : 0;
      const heroSpeed = Math.hypot(heroDx, heroDy) * (60 / Math.max(1, dtTicks));
      this.prevHeroX = state.hero.x;
      this.prevHeroY = state.hero.y;
      this.hasPrevHero = true;
      const heroBob = heroSpeed > 25 ? Math.sin(timeSec * 13) * 3.0 : Math.sin(timeSec * 3.8) * 1.4;
      const heroCrackFrac = state.hero.maxCracks > 0 ? state.hero.crackCount / state.hero.maxCracks : 0;
      const heroInvulnBlink = state.hero.invuln01 > 0 && Math.floor(state.tick / 3) % 2 === 0 ? 0.68 : 1.0;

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

      const order = litCmds.map((_, idx) => idx);
      order.sort((a, b) => litCmds[a]!.sortY - litCmds[b]!.sortY);

      for (const idx of order) {
        const c = litCmds[idx]!;
        const fName = spriteNames[idx]!;
        const variant =
          c.gilded01 > 0.5
            ? 'gilded'
            : c.mode === 4
              ? 'base'
              : c.g < 0.9
                ? 'stagger'
                : 'rim';
        const img = this.getSpriteVariant(fName, variant);
        if (!img) continue;
        const anchorY = c.drawH * c.frame.anchorY;
        ctx.save();
        ctx.translate(c.cx, c.footY);
        if (c.tiltRad !== 0) ctx.rotate(c.tiltRad);
        if (c.flipX) ctx.scale(-1, 1);
        if (c.a < 0.999) ctx.globalAlpha = c.a;
        ctx.drawImage(img, -c.drawW * 0.5, -anchorY, c.drawW, c.drawH);

        // Hit flash overlay (crisp glaze rim for enemies/guardians/pillars, crimson for Hero cracks)
        if (c.flash01 > 0.05) {
          const flashImg = this.getSpriteVariant(fName, c.mode === 3 ? 'flash_crimson' : 'flash_ivory');
          if (flashImg) {
            ctx.globalAlpha = c.a * Math.min(0.62, c.flash01 * (c.mode === 3 ? 0.78 : 0.54));
            ctx.drawImage(flashImg, -c.drawW * 0.5, -anchorY, c.drawW, c.drawH);
          }
        }

        // Crisp dark ceramic crack fissures on damaged Hero or Guardians
        if (c.crackFrac01 > 0.05) {
          ctx.globalAlpha = c.a * Math.min(0.9, 0.35 + c.crackFrac01 * 0.55);
          ctx.strokeStyle = '#190d09';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.moveTo(-c.drawW * 0.14, -anchorY + c.drawH * 0.24);
          ctx.lineTo(0, -anchorY + c.drawH * 0.44);
          ctx.lineTo(c.drawW * 0.10, -anchorY + c.drawH * 0.62);
          if (c.crackFrac01 > 0.45) {
            ctx.moveTo(0, -anchorY + c.drawH * 0.44);
            ctx.lineTo(-c.drawW * 0.18, -anchorY + c.drawH * 0.56);
            ctx.moveTo(c.drawW * 0.12, -anchorY + c.drawH * 0.22);
            ctx.lineTo(c.drawW * 0.04, -anchorY + c.drawH * 0.38);
          }
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    // -----------------------------------------------------------------------
    // Pass 4a: Crisp Alpha-Blended Inked Cel-Shaded Slashes, Lances & Shards
    // -----------------------------------------------------------------------
    for (const g of state.guardians) {
      if (!g.shattered) continue;
      const def = GUARDIAN_CATALOG[g.kind];
      ctx.save();
      ctx.strokeStyle = 'rgba(34, 18, 12, 0.62)';
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.ellipse(g.x, g.y + 10, 24, 13, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      for (let k = 0; k < 5; k += 1) {
        const ang = (k / 5) * Math.PI * 2 + g.slotIndex * 0.8;
        this.drawCeramicShard(
          ctx,
          g.x + Math.cos(ang) * 18,
          g.y + 10 + Math.sin(ang) * 9,
          7.5,
          5.2,
          ang + k * 0.6,
          def.color,
          0.95,
        );
      }
    }

    const deferredFlares: Array<{ x: number; y: number; color: string; a: number; sz: number }> = [];
    for (let i = 0; i < this.bursts.length; i += 1) {
      const raw = this.bursts[i];
      if (!raw) continue;
      const ev = evaluateBurstAtAge(raw, state.tick - raw.bornTick);
      if (!ev) continue;
      const colHex = ev.gilded ? '#ffcb2e' : ev.color;
      const a = Math.max(0, Math.min(1, ev.alpha01));
      if (ev.kind === 'guardian_cleave' || ev.kind === 'hero_strike') {
        const isHero = ev.kind === 'hero_strike';
        const rad = ev.radius * (isHero ? 1.10 : 1.12);
        const halfA = isHero ? Math.max(0.86, ev.halfArc) : Math.max(0.76, ev.halfArc);
        const slashCol = isHero ? '#a8d6ff' : colHex;
        const sx = ev.x + Math.cos(ev.angle) * rad * 0.24;
        const sy = ev.y - 5 + Math.sin(ev.angle) * rad * 0.24;
        if (!this.drawPaintedVfx(ctx, 'vfx_slash', sx, sy, rad * 1.44, rad * 1.88, ev.angle, slashCol, a)) {
          this.drawInkedCrescent(ctx, ev.x, ev.y - 6, rad, ev.angle, halfA, isHero ? 0.24 : 0.29, slashCol, a);
        }
        for (let k = -1; k <= 1; k += 2) {
          const sa = ev.angle + k * halfA * 0.70;
          this.drawCeramicShard(
            ctx,
            ev.x + Math.cos(sa) * rad * 0.84,
            ev.y - 5 + Math.sin(sa) * rad * 0.84,
            8.5,
            5.0,
            sa + k * 0.25,
            isHero ? '#e6f3ff' : '#fff8ea',
            a * 0.94,
          );
        }
      } else if (ev.kind === 'guardian_lance' || ev.kind === 'guardian_volley' || ev.kind === 'guardian_boomerang') {
        const sy = ev.y - 10;
        const dx = ev.targetX - ev.x;
        const dy = ev.targetY - sy;
        const dist = Math.max(40, Math.hypot(dx, dy));
        const ang = Math.atan2(dy, dx);
        const lh = ev.kind === 'guardian_lance' ? 112 : 84;
        deferredFlares.push({ x: ev.x, y: sy, color: colHex, a, sz: 16 });
        if (!this.drawPaintedVfx(ctx, 'vfx_lance', (ev.x + ev.targetX) * 0.5, (sy + ev.targetY) * 0.5, dist * 1.08, lh, ang, colHex, a)) {
          ctx.save();
          ctx.translate(ev.x, sy);
          ctx.rotate(ang);
          ctx.strokeStyle = colHex;
          ctx.lineWidth = 8;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(dist, 0);
          ctx.stroke();
          ctx.restore();
        }
        this.drawPaintedVfx(ctx, 'vfx_burst', ev.x, sy, 54, 54, ang, '#fff9eb', a * 0.92);
      } else if (ev.kind === 'shard_shatter' || ev.kind === 'swarmer_pop') {
        const count = ev.kind === 'shard_shatter' ? 7 : 4;
        for (let k = 0; k < count; k += 1) {
          const ang = (k / count) * Math.PI * 2 + ev.id * 0.7;
          const dist = ev.radius * (0.4 + 0.65 * (1 - a));
          this.drawCeramicShard(
            ctx,
            ev.x + Math.cos(ang) * dist,
            ev.y + Math.sin(ang) * dist,
            ev.kind === 'shard_shatter' ? 9 : 6.5,
            ev.kind === 'shard_shatter' ? 6.5 : 4.8,
            ang + k * 0.8,
            colHex,
            a,
          );
        }
      } else {
        if (!this.drawPaintedVfx(ctx, 'vfx_ring', ev.x, ev.y, ev.radius * 2.1, ev.radius * 1.75, ev.id * 0.9, colHex, a * 0.92)) {
          ctx.save();
          ctx.globalAlpha = a * 0.94;
          ctx.strokeStyle = colHex;
          ctx.lineWidth = Math.max(2.5, ev.radius * 0.09);
          ctx.beginPath();
          ctx.arc(ev.x, ev.y, ev.radius, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
        if (ev.radius < 110) {
          deferredFlares.push({ x: ev.x, y: ev.y, color: colHex, a: a * 0.30, sz: ev.radius * 0.45 });
        }
      }
    }

    // -----------------------------------------------------------------------
    // Pass 4b: Subtle Additive Glows, Muzzle Flares, Hot Kiln Embers & Motes
    // -----------------------------------------------------------------------
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const fl of deferredFlares) {
      const [fr, fg, fb] = hexToRgb01(fl.color);
      this.drawSoftGlow(ctx, fl.x, fl.y, fl.sz, fl.sz, `${Math.round(fr * 255)}, ${Math.round(fg * 255)}, ${Math.round(fb * 255)}`, fl.a * 0.78);
      if (fl.sz >= 12) {
        this.drawSoftGlow(ctx, fl.x, fl.y, 8, 8, '255, 252, 238', fl.a * 0.85);
      }
    }
    for (const k of state.kilns) {
      if (!state.economy.kilnHot) continue;
      for (let m = 0; m < 4; m += 1) {
        const phase = (timeSec * 0.75 + m * 0.25 + k.id * 0.19) % 1;
        const ex = k.x + Math.sin(phase * 6.2 + m + k.id) * 18;
        const ey = k.y - 18 - phase * 64;
        this.drawSoftGlow(ctx, ex, ey, 5.5, 5.5, '255, 174, 62', (1 - phase) * 0.78);
      }
    }
    for (let m = 0; m < 8; m += 1) {
      const mx = camX + ((((m * 293 + timeSec * 14) % (halfViewW * 2.2)) + halfViewW * 2.2) % (halfViewW * 2.2)) - halfViewW * 1.1;
      const my = camY + ((((m * 197 - timeSec * 9) % (halfViewH * 2.2)) + halfViewH * 2.2) % (halfViewH * 2.2)) - halfViewH * 1.1;
      const flicker = 0.24 + 0.18 * Math.sin(timeSec * 2.1 + m * 1.7);
      this.drawSoftGlow(ctx, mx, my, 3.6, 3.6, '255, 240, 188', flicker);
    }
    if (bossEnt) {
      for (let m = 0; m < 4; m += 1) {
        const phase = (timeSec * 0.8 + m * 0.25) % 1;
        const sx = bossEnt.x + (m % 2 === 0 ? -18 : 18) + Math.sin(phase * 5 + m) * 12;
        const sy = bossEnt.y - 72 - phase * 48;
        this.drawSoftGlow(ctx, sx, sy, 10 + phase * 14, 10 + phase * 14, '255, 158, 86', (1 - phase) * 0.30);
      }
    }
    ctx.restore();

    // Top-priority Crimson Enemy Danger Rings (ZERO puddles ever cover them!)
    for (const hz of state.hazards) {
      if (hz.sourceX !== null && hz.sourceY !== null && !hz.fromBoss) {
        const mx = (hz.sourceX + hz.x) * 0.5;
        const my = (hz.sourceY + hz.y) * 0.5 - 38;
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 72, 108, 0.68)';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(hz.sourceX, hz.sourceY - 16);
        ctx.quadraticCurveTo(mx, my, hz.x, hz.y);
        ctx.stroke();
        ctx.restore();
      }
      const prog = Math.max(0, Math.min(1, hz.progress01));
      ctx.save();
      ctx.beginPath();
      ctx.arc(hz.x, hz.y, hz.radius, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(242, 31, 64, 0.17)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(242, 31, 64, 0.45)';
      ctx.lineWidth = hz.fromBoss ? 4.2 : 3.2;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(hz.x, hz.y, hz.radius * prog, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(242, 31, 64, ${(0.24 + prog * 0.34).toFixed(2)})`;
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 236, 240, 0.90)';
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(hz.x, hz.y, hz.radius, -Math.PI * 0.5, -Math.PI * 0.5 + prog * Math.PI * 2);
      ctx.strokeStyle = 'rgba(255, 56, 92, 0.96)';
      ctx.lineWidth = hz.fromBoss ? 5.0 : 4.0;
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();

    // Screen-space Low-HP Critical Vignette
    const remaining = state.hero.maxCracks - state.hero.crackCount;
    const isCritical = state.phase === 'playing' && remaining === 1;
    const hitFlash = this.getFlash01(this.heroVignetteFlashUntil, state.tick, 28);
    if (isCritical || hitFlash > 0.01) {
      const pulse = isCritical ? 0.58 + 0.42 * Math.sin(state.tick * 0.16) : 0;
      const ea = Math.min(0.68, pulse * 0.44 + hitFlash * 0.46);
      const vg = ctx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.32, w * 0.5, h * 0.5, Math.max(w, h) * 0.68);
      vg.addColorStop(0, 'rgba(198, 24, 40, 0)');
      vg.addColorStop(1, `rgba(198, 24, 40, ${ea.toFixed(3)})`);
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, w, h);
    }

    // -----------------------------------------------------------------------
    // Pass 5: Crisp Screen-Space Diegetic DOM Overlay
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
      const circ = 2 * Math.PI * 14;
      for (const g of state.guardians) {
        if (g.shattered) {
          const refEl = this.dReforms[refUsed++];
          if (!refEl) continue;
          let rx = g.x;
          let ry = g.y + 8;
          // Push clear of Hero helmet plume so shattered reform medallion never masks Hero silhouette
          const headDx = rx - state.hero.x;
          const headDy = ry - (state.hero.y - 24);
          const headDist = Math.hypot(headDx, headDy);
          if (headDist < 62) {
            if (headDist > 1) {
              rx = state.hero.x + (headDx / headDist) * 64;
              ry = state.hero.y - 24 + (headDy / headDist) * 58;
            } else {
              rx = state.hero.x + (g.slotIndex % 2 === 0 ? -52 : 52);
              ry = state.hero.y - 8;
            }
          }
          const sx = toScreenX(rx);
          const sy = toScreenY(ry);
          const frac = Math.max(0, Math.min(1, g.reformProgress01));
          refEl.root.hidden = false;
          refEl.root.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0)`;
          refEl.arc.setAttribute('stroke-dashoffset', (circ * (1 - frac)).toFixed(2));
          const rLabel = String(g.slotIndex + 1);
          if (refEl.num.textContent !== rLabel) refEl.num.textContent = rLabel;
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
        if (!g.gilded) {
          const def = GUARDIAN_CATALOG[g.kind];
          pip.style.borderColor = g.lit ? '#fffaf0' : def.highlight;
          pip.style.background = `linear-gradient(180deg, ${def.color} 0%, #24140e 125%)`;
        } else {
          pip.style.borderColor = '';
          pip.style.background = '';
        }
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

    // 2. Hot Kiln crisp prompt badge ABOVE the kiln dome (never covering reforming guardian medallions!)
    let kilnUsed = 0;
    if (state.economy.kilnHot && state.phase === 'playing') {
      for (const k of state.kilns) {
        const sx = toScreenX(k.x);
        const sy = toScreenY(k.y - 106);
        if (sx < 12 || sx > w - 12 || sy < 30 || sy > h - 24) continue;
        const clampedSx = Math.max(78, Math.min(w - 78, sx));
        const clampedSy = Math.max(74, Math.min(h - 28, sy));
        const kb = this.dKilnBadges[kilnUsed++];
        if (!kb) continue;
        kb.root.hidden = false;
        kb.root.style.transform = `translate3d(${clampedSx.toFixed(1)}px, ${clampedSy.toFixed(1)}px, 0) translate(-50%, -50%)`;
        kb.dotRepair.hidden = !state.economy.needsRepair;
        kb.dotAfford.hidden = !state.economy.canAffordPiece;
      }
    }
    for (let i = kilnUsed; i < this.dKilnBadges.length; i += 1) {
      const el = this.dKilnBadges[i];
      if (el && !el.root.hidden) el.root.hidden = true;
    }

    // 3. Floating combat callouts (staggered clear of guardian silhouettes & medallions)
    let calloutUsed = 0;
    for (const c of this.callouts) {
      const el = this.dCallouts[calloutUsed++];
      if (!el) break;
      const age = state.tick - c.bornTick;
      const t = Math.max(0, Math.min(1, age / Math.max(1, c.lifeTicks)));
      let cy = c.y - 26 - t * 28;
      for (const g of state.guardians) {
        if (Math.abs(g.x - c.x) < 42 && Math.abs(g.y + 8 - cy) < 28) {
          cy = Math.min(cy, g.y - 34);
        }
      }
      const sx = toScreenX(c.x);
      const sy = toScreenY(cy);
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
      state.tick <= 152 &&
      !(state.boss.spawned && !state.boss.defeated);
    if (showBanner) {
      const alpha = state.tick < 128 ? 1 : Math.max(0, 1 - (state.tick - 128) / 24);
      this.dOpeningBanner.hidden = false;
      this.dOpeningBanner.style.opacity = alpha.toFixed(2);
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
    if (this.bakedBgCanvas) {
      // Sample live sunlit central courtyard slice (matching exact combat lighting & mosaic!)
      const bw = this.bakedBgCanvas.width;
      const bh = this.bakedBgCanvas.height;
      const cropW = bw * 0.42;
      const cropH = cropW * (h / Math.max(1, w));
      const sx = (bw - cropW) * 0.5;
      const sy = (bh - cropH) * 0.5 + bh * 0.012;
      ctx.drawImage(this.bakedBgCanvas, sx, sy, cropW, cropH, 0, 0, w, h);
    } else if (assets) {
      const tile = assets.images.terracotta_floor;
      const pat = ctx.createPattern(tile, 'repeat');
      if (pat) {
        ctx.save();
        ctx.scale(0.45, 0.45);
        ctx.fillStyle = pat;
        ctx.fillRect(0, 0, w / 0.45, h / 0.45);
        ctx.restore();
      } else {
        ctx.fillStyle = '#80523c';
        ctx.fillRect(0, 0, w, h);
      }
    } else {
      ctx.fillStyle = '#80523c';
      ctx.fillRect(0, 0, w, h);
    }

    // Subtle sunlit Mediterranean rim vignette framing the live cut-in
    const sun = ctx.createLinearGradient(0, 0, w, h);
    sun.addColorStop(0, 'rgba(255, 236, 196, 0.14)');
    sun.addColorStop(1, 'rgba(24, 14, 18, 0.24)');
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

    // Soft curved Chorus arc inside preview
    const standing = previewState.guardians.filter((g) => !g.shattered);
    if (standing.length > 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 246, 214, 0.56)';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      let px0 = previewState.hero.x;
      let py0 = previewState.hero.y + 4;
      standing.forEach((g, idx) => {
        const dx = g.x - px0;
        const dy = g.y + 4 - py0;
        const dist = Math.hypot(dx, dy);
        if (dist >= 4) {
          const bow = Math.min(18, Math.max(6, dist * 0.14)) * (idx % 2 === 0 ? 1 : -1);
          const cx = (px0 + g.x) * 0.5 + (-dy / dist) * bow;
          const cy = (py0 + g.y + 4) * 0.5 + (dx / dist) * bow;
          ctx.beginPath();
          ctx.moveTo(px0, py0);
          ctx.quadraticCurveTo(cx, cy, g.x, g.y + 4);
          ctx.stroke();
        }
        px0 = g.x;
        py0 = g.y + 4;
      });
      ctx.restore();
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

    const drawSpriteCentered = (key: string, x: number, y: number, sz: number, flipX = false, flash = 0, gilded = false): void => {
      if (!assets) return;
      // Soft contact shadow
      ctx.fillStyle = 'rgba(22, 12, 18, 0.36)';
      ctx.beginPath();
      ctx.ellipse(x + 4, y + sz * 0.32, sz * 0.36, sz * 0.14, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.save();
      ctx.translate(x, y);
      if (flipX) ctx.scale(-1, 1);
      const cached = this.getSpriteVariant(key, gilded ? 'gilded' : 'rim');
      if (cached) {
        if (flash > 0.1) ctx.filter = `brightness(${1 + flash * 0.8})`;
        ctx.drawImage(cached, -sz * 0.5, -sz * 0.62, sz, sz);
      } else {
        if (flash > 0.1) ctx.filter = `brightness(${1 + flash * 0.8})`;
        drawAtlasSprite2D(ctx, assets, key, -sz * 0.5, -sz * 0.62, sz, sz);
      }
      ctx.restore();
    };

    for (const e of previewState.enemies) {
      const sz = e.role === 'heavy' ? 84 : e.role === 'thrower' ? 58 : 44;
      drawSpriteCentered(e.role, e.x, e.y, sz, e.facingX < 0, enemyFlash.get(e.id) ?? 0);
    }
    for (const g of previewState.guardians) {
      const pulse = guardianPulse.get(g.id) ?? 0;
      drawSpriteCentered(g.kind, g.x, g.y, (g.gilded ? 68 : 62) * (1 + pulse * 0.1), g.facingX < 0, 0, g.gilded);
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
      if (b.kind === 'guardian_cleave' || b.kind === 'hero_strike') {
        const rad = b.radius * 0.88;
        const cx = b.x + Math.cos(b.angle) * rad * 0.24;
        const cy = b.y - 4 + Math.sin(b.angle) * rad * 0.24;
        this.drawPaintedVfx(
          ctx,
          'vfx_slash',
          cx,
          cy,
          rad * 1.44,
          rad * 1.88,
          b.angle,
          b.kind === 'hero_strike' ? '#a8d6ff' : baseColor,
          alpha * 0.98,
        );
      } else if (b.kind === 'guardian_lance' || b.kind === 'guardian_volley') {
        const sy = b.y - 10;
        const dx = b.targetX - b.x;
        const dy = b.targetY - sy;
        const dist = Math.max(36, Math.hypot(dx, dy));
        const ang = Math.atan2(dy, dx);
        this.drawPaintedVfx(
          ctx,
          'vfx_lance',
          (b.x + b.targetX) * 0.5,
          (sy + b.targetY) * 0.5,
          dist * 1.08,
          b.kind === 'guardian_lance' ? 86 : 64,
          ang,
          baseColor,
          alpha * 0.98,
        );
        this.drawPaintedVfx(ctx, 'vfx_burst', b.x, sy, 42, 42, ang, '#fff9eb', alpha * 0.90);
      } else {
        this.drawPaintedVfx(ctx, 'vfx_ring', b.x, b.y, b.radius * 2.1, b.radius * 1.8, b.id * 0.9, baseColor, alpha * 0.92);
      }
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
    this.spriteCache.clear();
    this.bakedBgCanvas = null;
  }
}

export function getAtlasGuardianKinds(): readonly GuardianKind[] {
  return Object.keys(GUARDIAN_CATALOG) as GuardianKind[];
}
