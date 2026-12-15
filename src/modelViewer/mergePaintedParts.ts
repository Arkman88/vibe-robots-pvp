import { BufferAttribute, Mesh, MeshStandardMaterial, type Object3D } from 'three'
import { type GLTF } from 'three/addons/loaders/GLTFLoader.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const PAINT = new Set(['Armor', 'Steel', 'Carbon', 'Trim', 'Chrome', 'Graphite', 'Shell'])

type Part = { mesh: Mesh, material: MeshStandardMaterial, index: number }

export const mergePaintedParts = ({ scene, parser: { associations } }: GLTF) => {
  const groups = new Map<Object3D, Part[]>()

  scene.traverse(mesh => {
    const reference = associations.get(mesh)

    // glTF primitives inherit the node transform. Named nodes can move independently.
    if (mesh instanceof Mesh && mesh.parent && reference?.primitives !== undefined &&
        reference.nodes === undefined && reference.meshes !== undefined && mesh.morphTargetInfluences === undefined) {
      const { material, geometry, parent } = mesh

      if (material instanceof MeshStandardMaterial && PAINT.has(material.name) &&
          material.emissive.getHex() === 0 && material.transparent === false && material.vertexColors === false &&
          geometry.hasAttribute('uv') === false && geometry.hasAttribute('color') === false) {
        const parts = groups.get(parent) ?? []

        parts.push({ mesh, material, index: reference.meshes })
        groups.set(parent, parts)
      }
    }
  })
  for (const [parent, parts] of groups) {
    const [first] = parts
    const compatible = first && parts.length > 1 && parts.every(({ index, material }) =>
      index === first.index && material.roughness === first.material.roughness &&
      material.metalness === first.material.metalness && material.side === first.material.side)
    const geometry = compatible && mergeGeometries(parts.map(({ mesh }) => mesh.geometry))

    if (first && geometry) {
      const colors = new Float32Array(geometry.getAttribute('position').count * 3)
      const paint = first.material.clone()
      let offset = 0

      for (const { mesh, material } of parts) {
        const { count } = mesh.geometry.getAttribute('position')

        for (let i = 0; i < count; i++) {
          material.color.toArray(colors, offset)
          offset += 3
        }
        parent.remove(mesh)
      }
      geometry.setAttribute('color', new BufferAttribute(colors, 3))
      paint.color.setScalar(1)
      paint.vertexColors = true
      parent.add(new Mesh(geometry, paint))
    }
  }
}
