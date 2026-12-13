import {
  Color, Group, IcosahedronGeometry, InstancedMesh, MeshBasicMaterial, Object3D, Vector3
} from 'three'

import { createArgusRocket } from '../robots/argus/weapons/createArgusRocket'

const FORWARD = new Vector3(0, 0, 1)

export const createModuleParticles = (rockets: boolean) => {
  const root = new Group()
  const pose = new Object3D()
  const color = new Color()
  const geometry = new IcosahedronGeometry(1, 1)
  const material = new MeshBasicMaterial({ toneMapped: false })
  const particles = new InstancedMesh(geometry, material, 64)
  const smoke = rockets ? new InstancedMesh(geometry, new MeshBasicMaterial({
    color: 0xb3bfcb, transparent: true, opacity: .26, depthWrite: false
  }), 20) : undefined
  const rocket = rockets ? createArgusRocket() : undefined
  const rounds = rocket ? [rocket, rocket.clone()] : []
  const draw = (position: Vector3, direction: Vector3, radius: number, length: number, tint: number) => {
    const { count } = particles

    pose.position.copy(position)
    pose.quaternion.setFromUnitVectors(FORWARD, direction)
    pose.scale.set(radius, radius, length)
    pose.updateMatrix()
    particles.setMatrixAt(count, pose.matrix)
    particles.setColorAt(count, color.setHex(tint))
    particles.count++
  }

  root.name = 'ModuleFX'
  particles.frustumCulled = false
  particles.count = 0
  root.add(particles)
  if (smoke) {
    smoke.frustumCulled = false
    smoke.count = 0
    root.add(smoke)
  }
  for (const round of rounds) {
    round.scale.setScalar(.43)
    round.visible = false
    root.add(round)
  }
  return {
    root,
    draw,
    begin() {
      particles.count = 0
      if (smoke) {
        smoke.count = 0
      }
      for (const round of rounds) {
        round.visible = false
      }
    },
    puff(position: Vector3, radius: number) {
      if (smoke) {
        pose.position.copy(position)
        pose.scale.setScalar(radius)
        pose.updateMatrix()
        smoke.setMatrixAt(smoke.count, pose.matrix)
        smoke.count++
      }
    },
    missile(index: number, position: Vector3, direction: Vector3) {
      const round = rounds[index % rounds.length]

      if (round) {
        round.visible = true
        round.position.copy(position)
        round.quaternion.setFromUnitVectors(FORWARD, direction)
      }
    },
    finish() {
      const { instanceColor, instanceMatrix } = particles

      if (smoke && smoke.count > 0) {
        smoke.instanceMatrix.needsUpdate = true
      }
      if (instanceColor && particles.count > 0) {
        instanceColor.needsUpdate = true
        instanceMatrix.needsUpdate = true
      }
    },
    dispose() {
      root.removeFromParent()
      smoke?.material.dispose()
      smoke?.dispose()
      particles.dispose()
      material.dispose()
      geometry.dispose()
      rocket?.geometry.dispose()
      rocket?.material.dispose()
    }
  }
}
