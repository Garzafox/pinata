// PROTOTYPE — the landmark at night: a fragment effect that adds each part's night lighting to the emissive light, in
// two looks blended by the sky's uLook (0 'photo': like the real night photos, the steel floodlit orange-gold, the
// stoves red with blue behind, white lamps along the rails, the bridge white and cyan, warm glass and windows, the sign
// glowing, pools of lamplight on the plaza, the hall left dark; 1 'storybook': a soft moonlit paper night, warm
// windows and lamps, the tower only gently lit). Scaled by the sky's uNight, and each part switches on at its own
// point of the dusk (its switch-on time in the schedule, ./assemble), with a short flicker: the cascade.
// Reads the schedule row of the part (vertex side, into varyings) and the lamp grid (./lamps).
import { CIELO_GLSL } from '../../cielo/uniforms'
import { GLASS, LIGHT, TINT, TINT_STRIDE } from './plan'

/** vertex side: the varyings the night reads (the rest-pose position in the building's own frame, so patterns stay put
 *  and the lamp grid lines up wherever the building stands: its world position less uFxOrigin, where its frame sits) */
export const NIGHT_VERTEX_PARS = /* glsl */ `
uniform vec3 uFxOrigin;
uniform float uNight;
varying vec3 vFxPos;
varying vec4 vFxLight;
varying vec4 vFxInfo;
varying float vFxGlass;
`

/** before <project_vertex> (with `position` and aPart / aRole in scope; the sky's uNight in scope too: NIGHT_VERTEX_PARS) */
export const NIGHT_VERTEX = /* glsl */ `
vFxPos = (modelMatrix * vec4(position, 1.0)).xyz - uFxOrigin;
// (by day the three schedule fetches would feed nothing: fxNight returns at uNight < 0.2 before it reads them; the impostor
// bake sets uNight to 1, so its glow layer still gets its switch-on times)
if (aPart < -0.5 || uNight < 0.2) {
  vFxLight = vec4(0.0);
  vFxInfo = vec4(0.0, 1.0, -1.0, -1.0);
  vFxGlass = 0.0;
} else {
  int fxI = int(aPart + 0.5);
  vec4 fx0 = fxTexel(0, fxI);
  vec4 fx3 = fxTexel(3, fxI);
  vec4 fx4 = fxTexel(4, fxI);
  vFxLight = vec4(fx3.y, fx3.z, fx3.w, aRole);
  vFxInfo = vec4(fx0.y, fx0.w, aPart, fx4.x);
  vFxGlass = fx4.y;
}
`

/** fragment side: the uniforms, the varyings and fxNight(albedo, worldNormal) → emissive radiance */
export function nightFragmentPars(roles: { glass: number; accent: number }) {
  const f = (x: number) => x.toFixed(1)
  return /* glsl */ `
${CIELO_GLSL}
uniform sampler2D uFxLamps;
uniform vec4 uFxLampGrid;
uniform vec2 uFxFront;
uniform vec3 uFxOrigin;
varying vec3 vFxPos;
varying vec4 vFxLight;
varying vec4 vFxInfo;
varying float vFxGlass;
float fxHash(float n) { return fract(sin(n * 127.1) * 43758.5453); }
/** an uplight's tint (./plan.ts TINT), in the photo look (the storybook's is dimmer, like its gold) */
vec3 fxTint(float t) {
  vec3 c = t < ${f(TINT.MAGENTA + 0.5)} ? vec3(1.0, 0.1, 0.6) : t < ${f(TINT.PINK + 0.5)} ? vec3(1.0, 0.38, 0.74) : t < ${f(TINT.BLUE + 0.5)} ? vec3(0.3, 0.32, 1.0) : t < ${f(TINT.AQUA + 0.5)} ? vec3(0.3, 0.88, 1.0) : vec3(0.82, 0.9, 1.0);
  return mix(c, c * 0.42, uLook);
}
float fxHash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

vec3 fxNight(vec3 albedo, vec3 nW) {
  if (uNight < 0.2 || vFxInfo.z < -0.5) return vec3(0.0);
  float on = smoothstep(vFxLight.z, vFxLight.z + 0.05, uNight);
  if (on <= 0.0) return vec3(0.0);
  // the switch-on flicker
  if (on < 0.999) on *= 0.45 + 0.55 * step(0.4, fxHash(floor(uClock * 15.0) + vFxInfo.z * 7.13));
  float look = uLook;
  float light = vFxLight.x;
  float str = vFxLight.y;
  // a tint rides in the strength (./plan.ts tinted): its whole TINT_STRIDEs
  float tint = floor(str / ${f(TINT_STRIDE)} + 0.001);
  str -= tint * ${f(TINT_STRIDE)};
  float role = vFxLight.w;
  float y = vFxPos.y;
  float h = clamp((y - vFxInfo.x) / max(vFxInfo.y - vFxInfo.x, 0.5), 0.0, 1.0);
  // the surface's own colour, brightness-normalised, so the paper's print shows through the light
  float m = max(max(albedo.r, albedo.g), albedo.b);
  vec3 tex = (0.45 + 0.55 * albedo / max(m, 0.03)) * (0.6 + 0.4 * smoothstep(0.0, 0.3, m));
  vec3 gold = mix(vec3(1.0, 0.4, 0.07), vec3(1.0, 0.74, 0.42) * 0.42, look);
  vec3 warm = mix(vec3(1.0, 0.72, 0.38), vec3(1.0, 0.76, 0.44), look);
  // lit windows and warm glass: amber, and kept under white (there's no tone mapping to roll a blown window off)
  vec3 amber = mix(vec3(1.0, 0.56, 0.17), vec3(1.0, 0.66, 0.3), look);
  vec3 e = vec3(0.0);

  // glass glows (tinted per part), whatever the part's light
  if (abs(role - ${f(roles.glass)}) < 0.5 && vFxInfo.w > ${f(GLASS.OFF + 0.5)}) {
    float t = vFxInfo.w;
    vec3 c = t < 0.5 ? amber * 0.8 : t < 1.5 ? vec3(1.0, 0.78, 0.2) : t < 2.5 ? mix(vec3(0.3, 0.72, 1.0), vec3(0.75, 0.82, 1.0) * 0.5, look) : vec3(1.0, 0.93, 0.8);
    vec2 cell = floor(vec2((vFxPos.x + vFxPos.z) / 3.0, vFxPos.y / 3.2));
    e = c * (0.75 + 0.35 * fxHash2(cell + vFxInfo.z)) * 1.2 * vFxGlass;
    return e * on;
  }

  if (light > ${f(LIGHT.UPLIGHT - 0.5)} && light < ${f(LIGHT.UPLIGHT + 0.5)}) {
    // floodlit from below: brightest at its foot and under things, dimmer up high and on top faces
    float g = 0.45 + 0.75 * pow(1.0 - h, 1.5);
    g *= 0.8 + 0.5 * max(-nW.y, 0.0) - 0.35 * max(nW.y, 0.0);
    g *= 0.72 + 0.4 * exp(-y / 35.0);
    // the storybook's glow stays low: lanterns at the foot, the top left to the moon
    g *= mix(1.0, exp(-y / 22.0), look);
    if (tint < 0.5) e = gold * min(g, 1.35) * str * tex;
    // (a tinted light keeps the paper's print in its brightness, not its colour: magenta on a grey wall stays magenta)
    else e = fxTint(tint) * min(g, 1.35) * str * mix(vec3(dot(tex, vec3(0.333))), tex, 0.25);
  } else if (light > ${f(LIGHT.HOT - 0.5)} && light < ${f(LIGHT.HOT + 0.5)}) {
    // red-hot on the side it's seen from, orange at its foot, blue round its edges (the gaps between the stoves)
    vec3 toEye = cameraPosition - uFxOrigin - vFxPos;
    float face = dot(nW.xz, normalize(toEye.xz + uFxFront * 0.001));
    vec3 hot = mix(vec3(1.0, 0.42, 0.1), vec3(0.95, 0.07, 0.05), smoothstep(0.05, 0.85, h));
    float g = (0.55 + 0.45 * smoothstep(-0.3, 0.8, face)) * (0.85 + 0.3 * (1.0 - h));
    vec3 photo = mix(hot * 1.3 * g, vec3(0.12, 0.25, 1.0) * 0.9, smoothstep(0.35, -0.05, face));
    vec3 story = vec3(1.0, 0.66, 0.4) * 0.36 * g * exp(-y / 18.0);
    e = mix(photo, story, look) * str * tex;
  } else if (light > ${f(LIGHT.COOL - 0.5)} && light < ${f(LIGHT.COOL + 0.5)}) {
    float g = (0.5 + 0.6 * pow(1.0 - h, 1.2)) * (0.8 + 0.4 * max(-nW.y, 0.0));
    e = mix(vec3(0.14, 0.28, 1.0), vec3(0.55, 0.65, 1.0) * 0.18, look) * g * str * tex;
  } else if (light > ${f(LIGHT.BRIDGE - 0.5)} && light < ${f(LIGHT.BRIDGE + 0.5)}) {
    // floodlit cool white, brighter low down, blue on the faces looking down (lit from inside), as in the night
    // photos; it keeps only a trace of the surface's colour, so a rust-painted bridge still reads white, not salmon
    vec3 white = mix(vec3(0.8, 0.87, 1.0), vec3(0.8, 0.85, 1.0) * 0.26, look);
    vec3 blue = mix(vec3(0.25, 0.55, 1.0), vec3(0.6, 0.7, 1.0) * 0.12, look);
    e = (white * (0.5 + 0.3 * (1.0 - h)) + blue * 0.45 * max(-nW.y, 0.0)) * str * mix(vec3(1.0), tex, 0.15);
  } else if (light > ${f(LIGHT.WINDOWS - 0.5)} && light < ${f(LIGHT.WINDOWS + 0.5)}) {
    // storeys of windows on the walls, most of them lit
    if (abs(nW.y) < 0.5) {
      float along = abs(nW.x) > abs(nW.z) ? vFxPos.z : vFxPos.x;
      vec2 c = vec2(along / 2.6, (y - vFxInfo.x) / 3.6);
      vec2 f = fract(c);
      float win = step(0.12, f.x) * step(f.x, 0.88) * step(0.22, f.y) * step(f.y, 0.84);
      float lit = step(0.28, fxHash2(floor(c) + vFxInfo.z));
      // amber panes, a little of the wall's own colour in them, the brightest channel held under ~0.9
      vec3 pane = amber * mix(vec3(1.0), tex, 0.25);
      e = pane / max(pane.r, 0.01) * win * mix(0.14, 0.88, lit) * str;
    }
  } else if (light > ${f(LIGHT.SIGN - 0.5)} && light < ${f(LIGHT.SIGN + 0.5)}) {
    e = (albedo * 1.8 + vec3(0.12, 0.08, 0.04)) * str * mix(1.0, 0.85, look);
  } else if (light > ${f(LIGHT.GROUND - 0.5)} && light < ${f(LIGHT.GROUND + 0.5)}) {
    // pools of lamplight on the paving, one under each lamp of the grid
    if (nW.y > 0.5 && uFxLampGrid.z > 0.0) {
      vec2 g = (vFxPos.xz - uFxLampGrid.xy) / uFxLampGrid.z;
      ivec2 c = ivec2(floor(g));
      ivec2 sz = textureSize(uFxLamps, 0);
      if (c.x >= 0 && c.y >= 0 && c.x < sz.x && c.y < sz.y) {
        float lamp = texelFetch(uFxLamps, c, 0).r;
        vec2 d = (fract(g) - 0.5) * uFxLampGrid.z;
        float pool = exp(-dot(d, d) / (2.0 * 4.2 * 4.2));
        e = warm * (0.9 * pool * lamp) * tex;
      }
    }
  }
  // lamps along the rails (the accent role on a lit part): little white points, warm lanterns in the storybook
  if (abs(role - ${f(roles.accent)}) < 0.5 && light > 0.5 && light < ${f(LIGHT.BRIDGE + 0.5)}) {
    float dd = abs(fract((vFxPos.x + vFxPos.z) / 2.4) - 0.5) * 2.4;
    float spark = smoothstep(0.3, 0.08, dd);
    e = e * 0.6 + mix(vec3(1.0, 0.96, 0.85) * 2.2, vec3(1.0, 0.75, 0.4) * 1.1, look) * spark;
  }
  return e * on;
}
`
}

/** after <emissivemap_fragment>: adds the night to the emissive light */
export const NIGHT_EMISSIVE = /* glsl */ `
totalEmissiveRadiance += fxNight(diffuseColor.rgb, normalize(inverseTransformDirection(normal, viewMatrix)));
`
