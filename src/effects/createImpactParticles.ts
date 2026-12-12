import {
  Color, DynamicDrawUsage, IcosahedronGeometry, InstancedMesh, MeshBasicMaterial,
  Object3D, type Scene, Vector3
} from 'three'

const LIMIT = 512
const SOOT = new Color(0x191c20)
const UP = new Vector3(0, 1, 0)
const WHITE = new Color(0xfffed8)
const GOLD = new Color(0xffb12b)
const EMBER = new Color(0xe43809)
const ASH = new Color(0x373942)
const DUST = new Color(0x88857f)
const LIME = new Color(0xbaff50)

type Kind = 'spark' | 'fire' | 'smoke' | 'trail' | 'soot' | 'grit' | 'dust'

export const createImpactParticles = (scene: Scene, capacity = LIMIT) => {
  const mesh = new InstancedMesh(new IcosahedronGeometry(1), new MeshBasicMaterial(), capacity)
  const transform = new Object3D()
  const tint = new Color()
  const velocity = new Vector3()
  const pool = Array.from({ length: capacity }, () => ({
    position: new Vector3(), speed: new Vector3(), kind: 'spark' as Kind,
    age: 0, lifetime: 0, radius: 0
  }))
  let active = 0

  const emit = (kind: Kind, point: Vector3, radius: number, lifetime: number) => {
    const particle = pool[active]

    if (particle) {
      particle.kind = kind
      particle.position.copy(point)
      particle.speed.copy(velocity)
      particle.radius = radius
      particle.lifetime = lifetime
      particle.age = 0
      active++
    }
  }

  mesh.frustumCulled = false
  mesh.instanceMatrix.setUsage(DynamicDrawUsage)
  mesh.count = 0
  scene.add(mesh)

  return {
    clear() {
      active = 0
      mesh.count = 0
    },
    scatter(point: Vector3, clouds: number, stones: number, spread: number) {
      for (let i = 0; i < clouds + stones; i++) {
        const angle = Math.random() * Math.PI * 2
        const speed = spread * (.45 + Math.random() * .55)
        const stone = i >= clouds

        velocity.set(Math.cos(angle) * speed, stone ? 1.5 + Math.random() * 2 : .25 + Math.random() * .45,
          Math.sin(angle) * speed)
        if (stone) {
          emit('grit', point, .025 + Math.random() * .045, .6)
        } else {
          emit('dust', point, .065 + Math.random() * .05 + spread * .035, .32 + Math.random() * .26)
        }
      }
    },
    smoke(point: Vector3, intensity: number) {
      velocity.set(.22 + Math.random() * .32, 1.1 + Math.random() * .5, Math.random() * .4 - .2)
      emit('soot', point, (.18 + Math.random() * .14) * intensity, 1.35 + Math.random() * .55)
    },
    explode(point: Vector3, normal: Vector3, large: boolean) {
      const size = large ? 1 : .23
      const duration = large ? 1 : .55

      velocity.copy(normal).multiplyScalar(size)
      emit('fire', point, size * .95, .21 * duration)
      for (let i = 0; i < (large ? 16 : 3); i++) {
        velocity.randomDirection().addScaledVector(normal, 1.1).multiplyScalar(size * 2.2)
        emit('fire', point, size * (.32 + Math.random() * .45), (.21 + Math.random() * .29) * duration)
        velocity.multiplyScalar(.55)
        velocity.y += size * 1.25
        emit('smoke', point, size * (.4 + Math.random() * .45), (.65 + Math.random() * .6) * duration)
      }
      for (let i = 0; i < (large ? 32 : 8); i++) {
        velocity.randomDirection().addScaledVector(normal, 1.05).multiplyScalar((4 + Math.random() * 6) * Math.sqrt(size))
        emit('spark', point, large ? .038 : .02, (.18 + Math.random() * .42) * duration)
      }
    },
    trail(point: Vector3) {
      velocity.set(0, .24, 0)
      emit('trail', point, .115, .24)
    },
    update(delta: number) {
      let count = 0

      for (let i = 0; i < active; i++) {
        const particle = pool[i]
        const slot = pool[count]

        if (particle && slot && particle.age + delta < particle.lifetime) {
          const { kind, position, speed, radius, lifetime } = particle
          const t = (particle.age + delta) / lifetime
          const fade = 1 - t

          particle.age += delta
          position.addScaledVector(speed, delta)
          transform.position.copy(position)
          if (kind === 'spark') {
            speed.y -= 12 * delta
            transform.quaternion.setFromUnitVectors(UP, velocity.copy(speed).normalize())
            transform.scale.set(radius * fade, radius * (3 + speed.length() * .55) * fade, radius * fade)
            tint.copy(WHITE).lerp(GOLD, t)
          } else {
            transform.rotation.set(t * 2, i, t)
            if (kind === 'fire') {
              transform.scale.setScalar(radius * Math.min(1, .24 + 5 * t) * Math.sqrt(fade))
              tint.copy(WHITE).lerp(GOLD, Math.min(1, t * 3)).lerp(EMBER, t * t)
            } else if (kind === 'dust') {
              const size = radius * Math.sin(Math.PI * Math.sqrt(t))

              transform.scale.set(size, size * .62, size)
              tint.copy(DUST).lerp(ASH, t)
            } else if (kind === 'grit') {
              speed.y -= 14 * delta
              transform.position.y = Math.max(radius, position.y)
              transform.rotation.set(t * 9, i, t * 6)
              transform.scale.setScalar(radius * Math.min(1, fade * 4))
              tint.copy(ASH)
            } else if (kind === 'soot') {
              transform.scale.setScalar(radius * Math.sin(Math.PI * Math.pow(t, .77)))
              tint.copy(SOOT).lerp(DUST, t * t)
            } else if (kind === 'smoke') {
              transform.scale.setScalar(radius * Math.sin(Math.PI * t))
              tint.copy(ASH).lerp(DUST, t)
            } else {
              transform.scale.setScalar(radius * fade)
              tint.copy(LIME).lerp(ASH, t)
            }
          }
          transform.updateMatrix()
          mesh.setMatrixAt(count, transform.matrix)
          mesh.setColorAt(count, tint)
          pool[i] = slot
          pool[count] = particle
          count++
        }
      }
      active = count
      mesh.count = count
      if (count > 0 && mesh.instanceColor) {
        mesh.instanceMatrix.needsUpdate = true
        mesh.instanceColor.needsUpdate = true
      }
    },
    dispose() {
      mesh.removeFromParent()
      mesh.dispose()
      mesh.geometry.dispose()
      mesh.material.dispose()
    }
  }
}
