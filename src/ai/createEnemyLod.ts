import { type Object3D, type PerspectiveCamera, SkinnedMesh, Vector3 } from 'three'

const FAR_FRACTION = .18
const NEAR_FRACTION = .22

export const createEnemyLod = (model: Object3D, lod: Object3D, height: number) => {
  const collect = (root: Object3D) => {
    const meshes: SkinnedMesh[] = []

    root.traverse(part => {
      if (part instanceof SkinnedMesh) {
        meshes.push(part)
      }
    })
    return meshes
  }
  const parts = collect(lod)
  const center = new Vector3()
  // Both exports have the same bind pose and primitive order. Keep one animated skeleton.
  const levels = collect(model).map((mesh, index) => {
    const low = parts[index]

    if (low && low.skeleton.bones.length === mesh.skeleton.bones.length &&
      low.skeleton.bones.every(({ name }, i) => name === mesh.skeleton.bones[i]?.name)) {
      return { mesh, near: mesh.geometry, distant: low.geometry }
    }
    throw new Error('Incompatible enemy LOD skeleton')
  })

  let far = false

  return (camera: PerspectiveCamera) => {
    const { x, y, z } = model.position
    const depth = -center.set(x, y + height / 2, z).applyMatrix4(camera.matrixWorldInverse).z
    const fraction = height * camera.projectionMatrix.elements[5] / (2 * Math.max(camera.near, depth))
    const next = far ? fraction <= NEAR_FRACTION : fraction < FAR_FRACTION

    if (next !== far) {
      far = next
      for (const { mesh, near, distant } of levels) {
        mesh.geometry = far ? distant : near
      }
    }
  }
}
