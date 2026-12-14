import { Matrix4, type Object3D, Vector3 } from 'three'

import { createModuleParticles } from './createModuleParticles'

const programs = new Map([
  ['Vulcan', { nodes: ['Rotor'], interval: .085, speed: 28, color: 0xffb32c }],
  ['Hornet', { nodes: ['Cell0', 'Cell1', 'Cell2', 'Cell3', 'Cell4', 'Cell5'], interval: .25, speed: 13, color: 0xff9235 }],
  ['Prism', { nodes: ['Lens'], interval: 0, speed: 0, color: 0x23edff }],
  ['Thunder', { nodes: ['Chamber'], interval: 1.5, speed: 9, color: 0xff6020 }],
  ['Needle', { nodes: ['Shoe'], interval: 1.5, speed: 43, color: 0x288cff }],
  ['Storm', { nodes: ['Tip0', 'Tip1', 'Tip-1'], interval: 0, speed: 0, color: 0xc368ff }],
  ['Satellite', { nodes: ['Sentry'], interval: .145, speed: 21, color: 0xff5341 }],
  ['Wasp', { nodes: ['Drone1', 'Drone-1'], interval: .18, speed: 18, color: 0xffe652 }]
])

export const createModuleEffects = (id: string, scene: Object3D, group: Object3D) => {
  const program = programs.get(id)

  if (program) {
    const { nodes, interval, speed, color } = program
    const sources = nodes.map(name => {
      const node = scene.getObjectByName(name)

      if (node) {
        return { node, rest: node.position.clone() }
      }
      throw new Error('Нет узла ' + name + ' у ' + id)
    })
    const fx = createModuleParticles(id === 'Hornet')
    const inverse = new Matrix4()
    const local = new Matrix4()
    const origin = new Vector3()
    const forward = new Vector3()
    const point = new Vector3()
    const end = new Vector3()
    const segment = new Vector3()
    const fork = new Vector3()
    const shots = Array.from({ length: 6 }, () => ({
      start: new Vector3(), axis: new Vector3(), age: Infinity
    }))
    const delay = id === 'Needle' ? 1.1 : 0
    let time = 0
    let cursor = 0
    let next = 0

    const locate = (index: number) => {
      const source = sources[index % sources.length]
      const angle = index * Math.PI / 3

      if (source) {
        const { node } = source

        node.updateWorldMatrix(true, false)
        local.multiplyMatrices(inverse, node.matrixWorld)
        forward.set(0, 0, 1).transformDirection(local)
        origin.set(0, 0, 0)
        switch (id) {
          case 'Vulcan':
            origin.set(.125 * Math.sin(angle), .125 * Math.cos(angle), .485)
            break
          case 'Prism':
            origin.z = .078
            break
          case 'Thunder':
            origin.z = .394
            break
          case 'Needle':
            origin.set(0, .43, .65)
            break
          case 'Satellite':
            origin.set(0, .098, .435)
            break
          case 'Wasp':
            origin.z = .23
            break
        }
        origin.applyMatrix4(local)
      }
    }

    const electricity = () => {
      const tick = Math.floor(time * 24)

      for (let branch = 0; branch < 3; branch++) {
        const side = branch === 1 ? 1 : branch === 2 ? -1 : 0

        locate(branch)
        point.copy(origin)
        for (let j = 1; j <= 12; j++) {
          const noise = tick * 5 + branch * 17 + j * 37
          let length = 0

          end.copy(origin).addScaledVector(forward, j * .42)
          end.x += side * (j - 4) * .087 + .12 * Math.sin(noise)
          end.y += .16 * Math.cos(noise * .34)
          if (j === 4) {
            if (branch === 0) {
              fork.copy(end)
            } else {
              end.copy(fork)
            }
          }
          length = segment.subVectors(end, point).length()

          segment.normalize()
          point.lerp(end, .5)
          fx.draw(point, segment, side === 0 ? .038 : .019, length * .63, side === 0 ? 0xe5c3ff : color)
          point.copy(end)
        }
      }
    }

    const drones = () => {
      const phase = time % 4.5

      for (let index = 0; index < sources.length; index++) {
        const source = sources[index]
        const side = index === 0 ? 1 : -1
        const travel = Math.min(1, phase / .8, (4.5 - phase) / .8)
        const lift = Math.max(0, (travel - .35) / .65)
        const hover = Math.sin(time * 6 + index)

        if (source) {
          const { node, rest } = source

          node.position.copy(rest)
          node.position.z += 1.28 * travel
          node.position.x += side * lift * (.16 + hover * .018)
          node.position.y += lift * (.64 + hover * .1)
        }
      }
    }

    const launch = () => {
      const phase = time % 4.5
      const firing = id === 'Wasp' ? phase > .8 && phase < 3.7 : id !== 'Satellite' || cursor % 8 < 4
      const shot = shots[cursor % shots.length]

      if (shot && firing) {
        locate(cursor)
        shot.start.copy(origin)
        shot.axis.copy(forward)
        shot.age = time - next
      }
      cursor++
      next = delay + cursor * interval
    }

    const projectiles = () => {
      if (id === 'Needle' && next - time < delay) {
        const charge = 1 - (next - time) / delay

        locate(0)
        fx.draw(origin, forward, .018 + charge * .075, .05 + charge * .23, color)
      }
      for (let i = 0; i < shots.length; i++) {
        const shot = shots[i]

        if (shot && shot.age * speed < 6.2) {
          const { age, axis, start } = shot
          const distance = age * speed
          const radius = id === 'Needle' ? .043 : id === 'Wasp' ? .013 : .022

          if (age < .065) {
            fx.draw(start, axis, .082, .16, 0xfff2bb)
          }
          point.copy(start).addScaledVector(axis, distance)
          if (id === 'Hornet') {
            fx.missile(i, point, axis)
            for (let j = 1; j <= 10 && j * .18 < distance; j++) {
              point.addScaledVector(axis, -.18)
              if (j < 3) {
                fx.draw(point, axis, .042, .104, color)
              } else {
                point.y += .004 * j
                fx.puff(point, .053 + j * .011)
              }
            }
          } else if (id === 'Thunder') {
            fx.draw(point, axis, .182, .205, 0xffc535)
            for (let j = 1; j <= 8 && j * .135 < distance; j++) {
              point.addScaledVector(axis, -.135)
              fx.draw(point, axis, .16 - j * .018, .175, color)
            }
          } else {
            const length = id === 'Needle' ? .72 : id === 'Wasp' ? .15 : .32

            point.addScaledVector(axis, length)
            fx.draw(point, axis, radius, length, color)
          }
        }
      }
    }

    return {
      muzzle(target: Vector3, index: number) {
        inverse.identity()
        locate(index)
        return target.copy(origin)
      },
      update(delta: number) {
        if (fx.root.parent === null) {
          group.add(fx.root)
          next = delay
        }
        group.updateWorldMatrix(true, false)
        inverse.copy(group.matrixWorld).invert()
        fx.begin()
        time += delta
        if (id === 'Prism') {
          locate(0)
          point.copy(origin).addScaledVector(forward, 3)
          fx.draw(point, forward, .048 + .008 * Math.sin(time * 32), 3, color)
          fx.draw(origin, forward, .112, .16, 0xbbffff)
        } else if (id === 'Storm') {
          electricity()
        } else {
          if (id === 'Wasp') {
            drones()
          }
          for (const shot of shots) {
            shot.age += delta
          }
          while (interval > 0 && next <= time) {
            launch()
          }
          projectiles()
        }
        fx.finish()
      },
      reset() {
        if (fx.root.parent) {
          fx.root.removeFromParent()
          cursor = 0
          time = 0
          for (const shot of shots) {
            shot.age = Infinity
          }
          if (id === 'Wasp') {
            for (const { node, rest } of sources) {
              node.position.copy(rest)
            }
          }
        }
      },
      dispose: fx.dispose
    }
  }
}
