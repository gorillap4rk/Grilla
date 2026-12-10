// Selective hue shift for the monkey's RED fill only. Outlines (black), the grey belly/face,
// eye whites and anything else are left untouched, and alpha is never modified.
//
// The shader and the JS replica below implement the same algorithm so it can be unit tested:
//   convert to HSV; if the pixel is a saturated, bright, near-red colour -> rotate its hue by the
//   slider value (keeping saturation and brightness, so shading survives); otherwise unchanged.
// Nearest-neighbour filtering is unaffected because only colour is changed, per texel.

export const RED_HUE_WINDOW = 0.05; // +/- 18 degrees around red
export const RED_MIN_SATURATION = 0.6;
export const RED_MIN_VALUE = 0.35;

/** Shared uniform object: every monkey material reads the same `value` (degrees, 0..360). */
export const hueUniform = { value: 0 };

export function rgb2hsv([r, g, b]) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d > 1e-10) {
    if (max === r) h = ((g - b) / d + 6) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h /= 6;
  }
  return [h, max > 1e-10 ? d / max : 0, max];
}

export function hsv2rgb([h, s, v]) {
  const f = (n) => {
    const k = (n + h * 6) % 6;
    return v - v * s * Math.max(0, Math.min(k, 4 - k, 1));
  };
  return [f(5), f(3), f(1)];
}

/** Colour channels 0..1 in, 0..1 out. */
export function hueShiftRed(rgb, degrees) {
  if (Math.abs(degrees) < 1e-4) return rgb;
  const [h, s, v] = rgb2hsv(rgb);
  const distRed = Math.min(h, 1 - h);
  if (distRed > RED_HUE_WINDOW || s < RED_MIN_SATURATION || v < RED_MIN_VALUE) return rgb;
  let nh = (h + degrees / 360) % 1;
  if (nh < 0) nh += 1;
  return hsv2rgb([nh, s, v]);
}

const GLSL_HELPERS = /* glsl */`
uniform float uHueShift;
vec3 grillaRgb2Hsv(vec3 c) {
  vec4 K = vec4(0.0, -1.0 / 3.0, 2.0 / 3.0, -1.0);
  vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));
  vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r));
  float d = q.x - min(q.w, q.y);
  float e = 1.0e-10;
  return vec3(abs(q.z + (q.w - q.y) / (6.0 * d + e)), d / (q.x + e), q.x);
}
vec3 grillaHsv2Rgb(vec3 c) {
  vec4 K = vec4(1.0, 2.0 / 3.0, 1.0 / 3.0, 3.0);
  vec3 p = abs(fract(c.xxx + K.xyz) * 6.0 - K.www);
  return c.z * mix(K.xxx, clamp(p - K.xxx, 0.0, 1.0), c.y);
}
vec3 grillaHueShiftRed(vec3 c, float deg) {
  if (abs(deg) < 0.0001) return c;
  vec3 hsv = grillaRgb2Hsv(c);
  float distRed = min(hsv.x, 1.0 - hsv.x);
  float mask = step(distRed, ${RED_HUE_WINDOW.toFixed(3)}) * step(${RED_MIN_SATURATION.toFixed(3)}, hsv.y) * step(${RED_MIN_VALUE.toFixed(3)}, hsv.z);
  hsv.x = fract(hsv.x + deg / 360.0);
  return mix(c, grillaHsv2Rgb(hsv), mask);
}
`;

/** Make a MeshBasicMaterial recolour its red fill using the shared hue uniform. */
export function patchHue(material, uniform = hueUniform) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uHueShift = uniform;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${GLSL_HELPERS}`)
      .replace('#include <map_fragment>', '#include <map_fragment>\n  diffuseColor.rgb = grillaHueShiftRed(diffuseColor.rgb, uHueShift);');
  };
  material.customProgramCacheKey = () => 'grilla-hue-v1';
  material.needsUpdate = true;
  return material;
}
