import { writeFile } from 'node:fs/promises'
import { BoxGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial, TorusGeometry } from 'three'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// GLTFExporter uses the browser FileReader API for binary output.
globalThis.FileReader = class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer()
    this.onloadend()
  }
}

const armor = new MeshStandardMaterial({ color: 0xb3bac1, metalness: .4, roughness: .45 })
const graphite = new MeshStandardMaterial({ color: 0x26303e, metalness: .5, roughness: .4 })
const cyan = new MeshStandardMaterial({ color: 0x62efff, emissive: 0x28beff })
const amber = new MeshStandardMaterial({ color: 0xffdc76, emissive: 0xff8610 })
const parts = new Map()
const add = (material, geometry, x, y, z) => {
  const batch = parts.get(material) ?? []

  batch.push(geometry.translate(x, y, z))
  parts.set(material, batch)
}
const box = (material, w, h, d, x, y, z) => {
  add(material, new BoxGeometry(w, h, d), x, y, z)
}
const save = async (name, nodes) => {
  const root = new Group()
  const exporter = new GLTFExporter()

  root.name = name
  for (const [material, geometries] of parts) {
    root.add(new Mesh(mergeGeometries(geometries), material))
  }
  for (const [id, x, y, z] of nodes) {
    const node = new Group()

    node.name = id
    node.position.set(x, y, z)
    root.add(node)
  }
  if (name === 'Rack') {
    for (const [id, x, material] of [['01', .51, cyan], ['02', -.51, amber], ['03', 0, amber]]) {
      const stripes = [-1, 1].map(side => new BoxGeometry(.105, .045, .035)
        .rotateZ(-side * .65).translate(side * .04, 0, 0))
      const badge = new Mesh(mergeGeometries(stripes), material)

      badge.name = 'Badge_' + id
      badge.position.set(x, id === '03' ? .81 : .69, id === '03' ? -1.08 : -.79)
      root.add(badge)
    }
  }
  const data = await exporter.parseAsync(root, { binary: true })

  await writeFile(new URL('../public/assets/argus-modules/' + name + '.glb', import.meta.url), new Uint8Array(data))
  parts.clear()
}

const mounts = [['Mount_L', .86, .84, -.67], ['Mount_R', -.86, .84, -.67], ['Mount_Core', 0, .38, -.89]]

box(graphite, .72, .94, .25, 0, .37, -.72)
box(armor, 1.84, .21, .26, 0, .69, -.64)
for (const [, x, y, z] of mounts) {
  box(armor, .44, .36, .18, x, y - .16, z)
  box(graphite, .34, .24, .12, x, y - .16, z - .08)
  box(amber, .21, .035, .02, x, y - .16, z - .15)
}
await save('Rack', mounts)

box(graphite, .4, .32, .36, 0, .13, 0)
for (const z of [-.1, .1]) {
  add(armor, new TorusGeometry(.34, .065, 6, 18, Math.PI * 1.5).rotateZ(-Math.PI / 4), 0, .4, z)
  add(cyan, new TorusGeometry(.267, .021, 5, 18, Math.PI * 1.5).rotateZ(-Math.PI / 4), 0, .4, z)
}
add(cyan, new CylinderGeometry(.11, .11, .34, 8).rotateX(Math.PI / 2), 0, .4, 0)
await save('Dome', [])

box(graphite, .33, .42, .34, 0, .17, 0)
box(armor, .49, .34, .66, 0, .45, .06)
box(graphite, .41, .26, .77, 0, .45, .065)
for (const x of [-.12, .12]) {
  box(amber, .065, .07, .82, x, .45, .07)
  box(armor, .08, .12, .45, x, .66, .04)
}
add(amber, new CylinderGeometry(.12, .12, .15, 8).rotateX(Math.PI / 2), 0, .45, .51)
await save('Satellite', [['SatelliteEmitter', 0, .45, .59]])

box(graphite, .62, .74, .3, 0, 0, -.18)
for (const y of [-.32, .32]) {
  box(armor, .68, .12, .42, 0, y, -.22)
}
for (const x of [-.19, 0, .19]) {
  add(amber, new CylinderGeometry(.073, .073, .52, 8), x, 0, -.34)
}
await save('Capacitor', [])
