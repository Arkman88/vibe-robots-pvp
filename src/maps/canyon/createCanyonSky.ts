import { BackSide, Fog, Mesh, type Scene, ShaderMaterial, OctahedronGeometry } from 'three'

export const createCanyonSky = (scene: Scene) => {
  const original = scene.fog
  const haze = new Fog(0xf1b992, 17, 46)
  const geometry = new OctahedronGeometry(1)
  const material = new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    vertexShader: `
      varying vec3 horizon;
      void main() {
        horizon = position;
        vec4 clip = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
        gl_Position = clip.xyww;
      }
    `,
    fragmentShader: `
      varying vec3 horizon;
      void main() {
        vec3 d = normalize(horizon);
        vec3 sunset = vec3(0.88, 0.49, 0.29);
        vec3 sky = mix(sunset, vec3(0.22, 0.43, 0.56), smoothstep(0.03, 0.52, d.y));
        sky = mix(sky, vec3(0.042, 0.14, 0.26), smoothstep(0.35, 0.96, d.y));
        float sun = max(dot(d, normalize(vec3(0.29, 0.235, 1.0))), 0.0);
        sky += vec3(1.0, 0.55, 0.22) * (0.42 * pow(sun, 18.0) + 0.65 * pow(sun, 210.0));
        sky = mix(sky, vec3(1.0, 0.96, 0.75), smoothstep(0.9989, 0.9991, sun));
        float ridge = 0.13 + 0.055 * sin(d.x * 13.0 + d.z * 7.0);
        ridge += 0.062 * smoothstep(0.2, 0.45, cos(d.x * 19.0 - d.z * 13.0));
        ridge += 0.008 * sin(d.x * 95.0 + d.z * 77.0);
        sky = mix(vec3(0.61, 0.31, 0.23), sky, smoothstep(ridge, ridge + 0.006, d.y));
        sky = mix(sunset, sky, smoothstep(0.01, 0.19, d.y));
        gl_FragColor = vec4(sky, 1.0);
        #include <colorspace_fragment>
      }
    `
  })
  const sky = new Mesh(geometry, material)

  sky.frustumCulled = false
  sky.renderOrder = 1000
  sky.visible = false
  scene.add(sky)

  return {
    show(enabled: boolean) {
      sky.visible = enabled
      scene.fog = enabled ? haze : original
    },
    dispose() {
      scene.fog = original
      sky.removeFromParent()
      geometry.dispose()
      material.dispose()
    }
  }
}
