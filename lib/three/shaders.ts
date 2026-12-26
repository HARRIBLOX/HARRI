import * as THREE from 'three';

/**
 * HSV/spectral rainbow approximation for realistic CD diffraction bands.
 */
const DIFFRACTION_GLSL = /* glsl */ `
vec3 spectralColor(float x) {
  vec3 c = vec3(
    sin(x * 6.28318 + 0.0) * 0.5 + 0.5,
    sin(x * 6.28318 + 2.09439) * 0.5 + 0.5,
    sin(x * 6.28318 + 4.18879) * 0.5 + 0.5
  );
  return pow(max(vec3(0.0001), c), vec3(1.15));
}
`;

export function createOpticalDiscMaterial(
  artworkTex: THREE.CanvasTexture,
  accentHex: string,
  themeMix: number // 0 = nerv, 1 = rei
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: artworkTex },
      uTime: { value: 0 },
      uAccent: { value: new THREE.Color(accentHex) },
      uThemeMix: { value: themeMix },
      uDiscAngle: { value: 0 },
      uHover: { value: 0 },
      uPointer: { value: new THREE.Vector2(0, 0) },
      uLightDir: { value: new THREE.Vector3(0.55, 0.72, 0.85).normalize() },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vPosW;
      varying vec2 vLocalXY;

      void main() {
        vUv = uv;
        vLocalXY = position.xy;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vPosW = worldPos.xyz;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform float uTime;
      uniform vec3 uAccent;
      uniform float uThemeMix;
      uniform float uDiscAngle;
      uniform float uHover;
      uniform vec2 uPointer;
      uniform vec3 uLightDir;

      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vPosW;
      varying vec2 vLocalXY;

      ${DIFFRACTION_GLSL}

      void main() {
        vec2 centered = vUv - vec2(0.5);
        float r = length(centered) * 2.0; // 0..1 across disc
        float angle = atan(centered.y, centered.x);

        // Sample high-DPI procedural label artwork
        vec4 art = texture2D(uMap, vUv);

        vec3 N = normalize(vNormalW);
        vec3 V = normalize(cameraPosition - vPosW);
        float NdotV = clamp(dot(N, V), 0.0, 1.0);

        // Anisotropic radial CD diffraction bands (strictly 2π-periodic in uDiscAngle — zero jump across wraps)
        vec3 H = normalize(uLightDir + V);
        float radialWave = sin(r * 130.0 + uTime * 0.6) * 0.06;
        float fan = sin(angle * 2.0 + uDiscAngle + dot(V.xy, vec2(1.8, -1.4)) * 2.2 + radialWave);
        float fanMask = smoothstep(0.24, 0.34, r) * (1.0 - smoothstep(0.92, 0.99, r));
        float diffractionStrength = pow(max(0.0001, abs(fan)), 2.4) * (0.38 + uHover * 0.32) * fanMask;

        vec3 rainbow = spectralColor(angle * 0.48 + r * 0.85 + dot(V, N) * 1.15 + sin(uDiscAngle) * 0.16);
        // Subtle theme tint harmonizing the rainbow so it feels art-directed, not toy-like
        vec3 themeTint = mix(vec3(1.0, 0.72, 0.76), vec3(0.75, 0.92, 1.0), uThemeMix);
        rainbow = mix(rainbow, rainbow * themeTint + uAccent * 0.34, 0.42);

        // Inner metallic hub collar (r < 0.33)
        float hubMask = 1.0 - smoothstep(0.28, 0.335, r);
        float hubSpec = pow(max(0.0001, dot(N, H)), 42.0);
        vec3 hubColor = mix(vec3(0.14, 0.14, 0.17), vec3(0.90, 0.92, 0.96), hubSpec * 0.92 + (1.0 - NdotV) * 0.45);

        // Integrated sweeping specular glimmer tied smoothly to viewing angle & rotation
        float sweepCoord = centered.x * 1.35 + centered.y * 0.85 + sin(uTime * 0.48 + uDiscAngle) * 0.42;
        float glimmer = exp(-pow(sweepCoord * 6.5, 2.0)) * (0.30 + 0.42 * pow(max(0.0001, 1.0 - abs(dot(N, V) - 0.82)), 2.0));
        float sharpGlint = pow(max(0.0001, dot(reflect(-uLightDir, N), V)), 64.0) * 0.72;

        // Subtle physical edge rim highlight
        float rim = pow(max(0.0001, 1.0 - NdotV), 3.2);
        vec3 rimCol = mix(vec3(0.96, 0.14, 0.22), vec3(0.55, 0.88, 1.0), uThemeMix);

        vec3 col = art.rgb;
        col = mix(col, col * 1.08 + rainbow * 0.72, diffractionStrength);
        col += (vec3(1.0) * glimmer + mix(vec3(1.0), uAccent, 0.35) * sharpGlint) * (0.35 + 0.65 * fanMask);
        col = mix(col, hubColor, hubMask * 0.86);
        col += rimCol * rim * (0.45 + uHover * 0.35);

        // Fine outer edge chrome line
        float edgeRing = smoothstep(0.955, 0.982, r);
        col = mix(col, vec3(0.92, 0.95, 1.0) * (0.45 + sharpGlint), edgeRing * 0.55);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
    side: THREE.DoubleSide,
  });
}

/**
 * Anime-inspired inverted-hull mechanical outline material.
 * Extrudes vertices along normals proportionally to view distance for consistent razor-fine ink edges.
 */
export function createOutlineMaterial(thickness = 0.018, colorHex = '#12080a'): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uThickness: { value: thickness },
      uColor: { value: new THREE.Color(colorHex) },
      uOpacity: { value: 0.78 },
    },
    vertexShader: /* glsl */ `
      uniform float uThickness;
      void main() {
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        float dist = length(mvPos.xyz);
        float scale = clamp(dist * 0.075, 0.38, 1.65);
        vec3 extruded = position + normalize(normal) * (uThickness * scale);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(extruded, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      void main() {
        gl_FragColor = vec4(uColor, uOpacity);
      }
    `,
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
  });
}

/**
 * GPU-friendly instanced broken-mirror fragment shader.
 * Reacts smoothly to pointer proximity, directional motion wake, soft local glow,
 * and seamlessly blends from fracture shatter state to organized reflective field.
 */
export function createMirrorFieldMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPointer: { value: new THREE.Vector3(0, 0, 0) },
      uPointerVel: { value: new THREE.Vector2(0, 0) },
      uPointerActive: { value: 0 },
      uAccent: { value: new THREE.Color('#e11d2e') },
      uSecondary: { value: new THREE.Color('#f7f4f4') },
      uDeep: { value: new THREE.Color('#140406') },
      uAssemble: { value: 1.0 }, // 0 = fracture burst, 1 = reconstructed field
      uRetreat: { value: 0.0 }, // 0 = normal archive depth, 1 = pushed back when a disc is opened
      uLightPower: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aHome;
      attribute vec3 aBurstDir;
      attribute vec4 aMeta; // x: scale, y: phase, z: spinSpeed, w: hueBias

      uniform float uTime;
      uniform vec3 uPointer;
      uniform vec2 uPointerVel;
      uniform float uPointerActive;
      uniform float uAssemble;
      uniform float uRetreat;

      varying vec3 vNormalV;
      varying vec3 vViewPos;
      varying float vProx;
      varying float vHue;
      varying float vGlint;

      mat3 rotX(float a) {
        float s = sin(a), c = cos(a);
        return mat3(1., 0., 0., 0., c, -s, 0., s, c);
      }
      mat3 rotY(float a) {
        float s = sin(a), c = cos(a);
        return mat3(c, 0., s, 0., 1., 0., -s, 0., c);
      }
      mat3 rotZ(float a) {
        float s = sin(a), c = cos(a);
        return mat3(c, -s, 0., s, c, 0., 0., 0., 1.);
      }

      void main() {
        float scale = aMeta.x;
        float phase = aMeta.y;
        float spin = aMeta.z;
        vHue = aMeta.w;

        // Smooth ambient breathing wave across the reconstructed mirror surface
        float breath = sin(uTime * 0.45 + phase + aHome.x * 0.35 + aHome.y * 0.28) * 0.14;
        vec3 homePos = aHome + vec3(0.0, 0.0, breath);

        // When a disc is opened, push shards cleanly back behind the case and gently part from center
        vec2 centerDir = length(homePos.xy) > 0.01 ? normalize(homePos.xy) : vec2(0.0, 1.0);
        homePos.xy += centerDir * uRetreat * 1.25;
        homePos.z -= uRetreat * 3.1;

        // Fracture burst position when opening intro shatters letters
        float burstAmount = 1.0 - smoothstep(0.0, 1.0, uAssemble);
        vec3 burstPos = vec3(aBurstDir.x * 2.2, aBurstDir.y * 1.6 - 0.6, aBurstDir.z * 2.0) * (1.0 + burstAmount * 1.9);

        vec3 basePos = mix(homePos, burstPos, burstAmount * burstAmount);

        // Pointer wave, directional wake, displacement, and attraction/repulsion
        float ptrRetreatDamp = mix(1.0, 0.35, uRetreat);
        vec2 toPtr = basePos.xy - uPointer.xy;
        float dist = length(toPtr);
        float prox = exp(-dist * dist * 0.28) * uPointerActive * ptrRetreatDamp;
        vProx = prox;

        vec2 dir = dist > 0.001 ? toPtr / dist : vec2(0.0, 1.0);
        float speed = length(uPointerVel);
        float ripple = sin(dist * 3.6 - uTime * 5.0) * exp(-dist * 0.58) * uPointerActive * (0.24 + min(speed * 0.25, 0.55));

        vec2 push = dir * prox * (0.68 + min(speed * 0.55, 0.9));
        vec2 wake = uPointerVel * prox * 0.58;

        basePos.xy += push + wake;
        basePos.z += (prox * 0.95 + ripple * 0.58) * ptrRetreatDamp;

        // Individual tumbling & pointer-aligned reflection tilt
        float ax = uTime * spin * 0.45 + phase + prox * 2.1 + burstAmount * (phase * 1.7 + uTime * 1.8);
        float ay = uTime * spin * 0.35 + phase * 1.3 + uPointerVel.x * prox * 1.8 + burstAmount * (uTime * 2.2);
        float az = phase * 0.7 + uPointerVel.y * prox * 1.1;

        mat3 R = rotY(ay) * rotX(ax) * rotZ(az);
        float retreatScale = mix(1.0, 0.88, uRetreat);
        vec3 localPos = R * (position * scale * retreatScale * (0.95 + prox * 0.45 + burstAmount * 0.65));
        vec3 worldN = normalize(R * normal);

        vec4 mvPos = modelViewMatrix * vec4(basePos + localPos, 1.0);
        vViewPos = -mvPos.xyz;
        vNormalV = normalize(normalMatrix * worldN);

        // Micro specular glimmer pulse per shard (safe pow base >= 0.0001)
        vGlint = pow(max(0.0001, 0.5 + 0.5 * sin(uTime * 1.9 + phase * 6.283 + uPointer.x * 0.6)), 8.0);

        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uAccent;
      uniform vec3 uSecondary;
      uniform vec3 uDeep;
      uniform float uRetreat;
      uniform float uLightPower;

      varying vec3 vNormalV;
      varying vec3 vViewPos;
      varying float vProx;
      varying float vHue;
      varying float vGlint;

      void main() {
        vec3 N = normalize(vNormalV);
        vec3 V = normalize(vViewPos);
        vec3 L1 = normalize(vec3(0.5, 0.75, 0.9));
        vec3 L2 = normalize(vec3(-0.7, -0.35, 0.6));

        float spec1 = pow(max(0.0001, dot(reflect(-L1, N), V)), 22.0);
        float spec2 = pow(max(0.0001, dot(reflect(-L2, N), V)), 14.0);
        float fresnel = pow(max(0.0001, 1.0 - abs(dot(N, V))), 2.2);

        // Mirror base: metallic obsidian/navy catching crisp white & theme-colored specular facets
        vec3 facetTint = mix(uAccent, uSecondary, smoothstep(0.22, 0.85, vHue));
        vec3 col = uDeep * 1.25;
        col += facetTint * (0.16 + spec2 * 0.95 + fresnel * 0.55 + vProx * 0.48);
        col += uSecondary * (spec1 * 1.15 + vGlint * (0.34 + vProx * 0.7));

        // Remain visibly shimmering behind opened discs while clearly stepped back
        float alpha = clamp(0.42 + fresnel * 0.38 + spec1 * 0.45 + vProx * 0.48 + vGlint * 0.22, 0.0, 0.94);
        alpha *= mix(1.0, 0.65, uRetreat);
        col *= (0.85 + uLightPower * 0.36);

        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}
