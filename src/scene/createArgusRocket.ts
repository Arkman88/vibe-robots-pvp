import {
  BoxGeometry, type BufferGeometry, Color, CylinderGeometry, Float32BufferAttribute,
  Mesh, MeshStandardMaterial
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

export const createArgusRocket = () => {
  const parts: BufferGeometry[] = []
  const color = new Color()
  const paint = (geometry: BufferGeometry, tint: number, luminous = false) => {
    const { count } = geometry.getAttribute('position')
    const colors = new Float32Array(count * 3)

    color.setHex(tint)
    for (let i = 0; i < count; i++) {
      color.toArray(colors, i * 3)
    }
    geometry.setAttribute('color', new Float32BufferAttribute(colors, 3))
    geometry.setAttribute('glow', new Float32BufferAttribute(new Float32Array(count).fill(Number(luminous)), 1))
    parts.push(geometry)
  }
  const band = (z: number, length: number, front: number, back: number, tint: number, glow = false) => {
    const shape = new CylinderGeometry(front, back, length, 12)

    paint(shape.rotateX(Math.PI / 2).translate(0, 0, z), tint, glow)
  }
  const material = new MeshStandardMaterial({ vertexColors: true, metalness: .32, roughness: .38 })

  band(.47, .32, .025, .135, 0x29313b)
  band(.285, .05, .136, .136, 0xbaff50, true)
  band(0, .52, .135, .135, 0xe3e9e5)
  band(-.32, .12, .14, .15, 0x303945)
  band(-.405, .05, .14, .14, 0xbaff50, true)
  band(-.47, .08, .12, .15, 0x414856)
  band(-.54, .065, .105, .095, 0xf4ffbd, true)
  band(-.8, .46, .095, .002, 0x91ff37, true)
  for (let i = 0; i < 4; i++) {
    const fin = new BoxGeometry(.16, .035, .28)

    fin.rotateY(-.48).translate(.168, 0, -.31).rotateZ((i + .5) * Math.PI / 2)
    paint(fin, 0x29313b)
  }
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'attribute float glow; varying float vGlow;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = glow;')
    shader.fragmentShader = 'varying float vGlow;\n' +
      shader.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * vGlow * 2.0;')
  }
  const geometry = mergeGeometries(parts)

  for (const part of parts) {
    part.dispose()
  }
  return new Mesh(geometry, material)
}
