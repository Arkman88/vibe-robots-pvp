import { type PerspectiveCamera, Vector3 } from 'three'

import { ENEMY_MAX_HP } from '../combat/createDuel'
import { type createCombatFeedback } from '../combat/createCombatFeedback'
import './combatHud.css'

type HudTarget = {
  teamColor?: string
  maxHp?: number
  armor?: number
  maxArmor?: number
  height: number
  name: string
  id: number
  hp: number
  model: { position: Vector3 }
}

export const createCombatHud = (
  root: HTMLDivElement, camera: PerspectiveCamera, feedback: ReturnType<typeof createCombatFeedback>,
  bounds: { range?: number, clearPath: (from: Vector3, to: Vector3, id: number) => boolean }, touch = false,
  onDash?: (tenths: number) => void
) => {
  const rangeSquared = (bounds.range ?? 46) ** 2
  const add = (className: string) => {
    const element = document.createElement('span')

    element.className = className
    root.append(element)
    return element
  }
  const sight = add('combat-sight')
  const marker = add('combat-hit')
  const compass = add('combat-compass')
  const dash = onDash ? undefined : add('combat-dash')
  const targets = Array.from(feedback.incoming, () => ({
    warning: add('combat-direction'), bar: add('combat-bar'), point: new Vector3(), hp: -1, armor: -1, visible: false
  }))
  const anchor = new Vector3()
  const labels = feedback.numbers.map(() => add('combat-number'))
  const directions = ['С', 'СВ', 'В', 'ЮВ', 'Ю', 'ЮЗ', 'З', 'СЗ']
  let bearing = -1
  let cooldown = -1
  let spread = 0
  let hadLabels = false

  return {
    reset() {
      for (const { bar, warning } of targets) {
        bar.hidden = true
        warning.style.opacity = '0'
      }
      for (const label of labels) {
        label.hidden = true
      }
    },
    update(player: Vector3, enemies: readonly HudTarget[], moving: boolean, dashTime: number) {
      const { recoil, hit, incoming, numbers, showing } = feedback
      const heading = (Math.round(-camera.rotation.y * 180 / Math.PI) % 360 + 360) % 360
      const tenths = Math.ceil(dashTime * 10)
      const nextSpread = Math.round(recoil * 650) + (moving ? 3 : 0)

      if (spread !== nextSpread) {
        sight.style.setProperty('--spread', nextSpread + 'px')
        spread = nextSpread
      }
      marker.style.opacity = String(Math.min(1, hit * 2))
      if (heading !== bearing) {
        bearing = heading
        compass.textContent = directions[Math.round(heading / 45) % 8] + ' · ' + String(heading).padStart(3, '0') + '°'
      }
      if (tenths !== cooldown) {
        cooldown = tenths
        onDash?.(tenths)
        if (dash) {
          const label = tenths > 0 ? (tenths / 10).toFixed(1) + ' с' : 'РЫВОК'

          dash.textContent = touch ? (tenths > 0 ? 'РЫВОК · ' + label : label) : 'SHIFT  ' + label + '     SPACE  ПРЫЖОК'
          dash.classList.toggle('charging', tenths > 0)
        }
      }
      camera.updateMatrixWorld()
      for (const { id, teamColor, hp, maxHp = ENEMY_MAX_HP, armor = 0, maxArmor = 0, name, height, model: { position } } of enemies) {
        const target = targets[id]
        const strength = incoming[id] ?? 0

        if (target) {
          const { point, bar, warning } = target

          warning.style.opacity = String(Math.min(1, strength * 2))
          if (strength > 0) {
            const angle = Math.atan2(position.x - player.x, player.z - position.z) + camera.rotation.y

            warning.style.transform = 'rotate(' + angle + 'rad)'
          }
          point.copy(position)
          point.y += height + .45
          point.project(camera)
          target.visible = position.distanceToSquared(player) < rangeSquared && Math.abs(point.z) < 1 && Math.abs(point.x) < 1 && bounds.clearPath(player, position, id)
          const hidden = hp === 0 || target.visible === false

          if (bar.hidden !== hidden) {
            bar.hidden = hidden
          }
          if (bar.hidden === false) {
            bar.style.left = (50 + point.x * 50) + '%'
            bar.style.top = (50 - point.y * 50) + '%'
            if (target.hp !== hp || target.armor !== armor) {
              if (teamColor) {
                bar.dataset.team = teamColor
              }
              target.hp = hp
              target.armor = armor
              bar.textContent = name.toUpperCase() + ' 0' + (id + 1) + '   ' + hp
              if (maxArmor > 0) {
                bar.classList.add('armored')
                bar.textContent += ' HP   ' + armor + ' БР'
                bar.style.setProperty('--armor', (100 * armor / maxArmor) + '%')
              }
              bar.style.setProperty('--hp', (100 * hp / maxHp) + '%')
            }
          }
        }
      }
      if (showing || hadLabels) {
        hadLabels = showing
        for (let i = 0; i < numbers.length; i++) {
          const entry = numbers[i]
          const label = labels[i]
          const target = entry && targets[entry.id]

          if (entry && label) {
            const { amount, life, anchored, position } = entry
            const point = anchored && life > 0 ? anchor.copy(position).project(camera) : target?.point
            const visible = life > 0 && (anchored ? Math.abs(anchor.z) < 1 : target?.visible === true)

            if (label.hidden === visible) {
              label.hidden = !visible
            }
            if (visible && point) {
              const text = '−' + amount
              const x = ((i % 3) - 1) * 32
              const y = -42 - 90 * (1 - life)

              if (label.textContent !== text) {
                label.textContent = text
                label.classList.toggle('heavy-hit', amount > 10)
              }
              label.style.left = (50 + point.x * 50) + '%'
              label.style.top = (50 - point.y * 50) + '%'
              label.style.transform = 'translate(-50%, -50%) translate(' + x + 'px,' + y + 'px)'
              label.style.opacity = String(Math.min(1, life * 3))
            }
          }
        }
      }
    },
    dispose() {
      root.replaceChildren()
    }
  }
}
