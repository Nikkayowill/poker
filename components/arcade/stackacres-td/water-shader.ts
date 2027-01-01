import { DEPTH_RANGE } from "@/lib/stackacres-td/water-depth";

// RGB channels in [0, 1]. Speed is a multiplier, sheen is the peak blend.
export const WATER_STYLE = {
  uShallow: [0.19, 0.59, 0.74],
  uDeep: [0.045, 0.25, 0.49],
  uFoam: [1, 1, 1],
  uWaveSpeed: 1,
  uSheen: 0.32,
};

export const WATER_FRAGMENT = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 outTexCoord;
uniform sampler2D uDepth, uSwell, uRipple, uMirror;
uniform vec2 uOrigin, uSize;
uniform vec4 uMirrorBox;
uniform vec3 uShallow, uDeep, uFoam;
uniform float uSeconds, uWaveSpeed, uSheen;

void main() {
  // Beam's top left is (0,1). Beam flips uploads too. Only map coordinates count down.
  vec2 uv = vec2(outTexCoord.x, 1.0 - outTexCoord.y);
  float depth = texture2D(uDepth, outTexCoord).r;
  if (depth == 0.0) discard;
  vec2 local = uv * uSize;
  vec2 world = local + uOrigin;
  float t = uSeconds * uWaveSpeed;
  float a = texture2D(uSwell, fract(world / vec2(168., 96.) + t * vec2(.018, -.011))).r;
  float b = texture2D(uRipple, fract(world / vec2(128., 72.) + t * vec2(-.026, .019))).r;
  float light = 1.0 - smoothstep(.015, .13, abs(a + b - 1.));
  vec3 rgb = mix(uShallow, uDeep, smoothstep(.0, .87, depth));
  rgb = mix(rgb, vec3(.79, .98, 1.), uSheen * (light * (.35 + .65 * a) + .18 * b));

  vec2 mirror = (local + vec2((a - .5) * 2., 0.) - uMirrorBox.xy) / uMirrorBox.zw;
  if (all(greaterThanEqual(mirror, vec2(0.))) && all(lessThan(mirror, vec2(1.)))) {
    vec4 reflected = texture2D(uMirror, vec2(mirror.x, 1. - mirror.y));
    rgb += .55 * (reflected.rgb - rgb * reflected.a);
  }

  float shore = depth * ${DEPTH_RANGE.toFixed(1)};
  float foam = 0.;
  if (shore < 16.) {
    // The wash clings to the bank while a broken wave rolls in behind it.
    float fine = texture2D(uRipple, fract(world.yx / 52. + t * vec2(.013, -.021))).r;
    float lap = 2.6 + 1.45 * sin(t * 2. + 4. * a) + 1.8 * (b - .5);
    float wash = 1. - smoothstep(.35, 1.95, abs(shore - lap));
    wash *= smoothstep(.2, .62, .35 * a + .65 * b);
    float phase = shore * .8 + t * 1.85 + 2.5 * a + 1.6 * b;
    float breaker = smoothstep(.4, .96, cos(phase + .7 * (fine - .5)));
    breaker *= smoothstep(2., 5., shore) * (1. - smoothstep(9., 16., shore));
    breaker *= smoothstep(.27, .68, .65 * a + .35 * fine);

    // Small clusters of bubbles linger between crests and thin out offshore.
    float froth = smoothstep(.52, .79, .72 * fine + .28 * b);
    froth *= 1. - smoothstep(3., 13., shore);
    foam = max(wash, .88 * breaker);
    foam += (1. - foam) * .73 * froth;
  }
  rgb = mix(rgb, uFoam, .97 * foam);
  float alpha = .9 + .1 * foam;
  gl_FragColor = vec4(rgb * alpha, alpha);
}
`;
