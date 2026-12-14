import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import test from 'node:test'

import { Vector3 } from 'three'

import { HULLS, MODULES } from '../src/combat/pvp/balance.ts'
import { previewModules, rackStyles } from '../src/modelViewer/previewModules.ts'
import { createArgusMovement } from '../src/robots/argus/createArgusMovement.ts'

const hooks = registerHooks({
  resolve(specifier, context, next) {
    const local = specifier.startsWith('.') && context.parentURL?.endsWith('.ts')

    return next(local ? specifier + '.ts' : specifier, context)
  }
})
const { getPvpStats } = await import('../src/combat/pvp/getPvpStats.ts')
const { createPvpBoost } = await import('../src/combat/pvp/createPvpBoost.ts')

const { createTrainingGun } = await import('../src/combat/pvp/createTrainingGun.ts')
const { createTrainingTarget } = await import('../src/combat/pvp/createTrainingTarget.ts')

const { createBattleKit } = await import('../src/combat/pvp/createBattleKit.ts')

hooks.deregister()

test('Все игровые модели и навесы имеют параметры PvP', () => {
  assert.deepEqual(Object.keys(HULLS).sort(), Object.keys(rackStyles).sort())
  assert.deepEqual(Object.keys(MODULES).sort(), previewModules.map(([id]) => id).sort())
})

test('Смена комплекта снимает бонусы, пустое крепление не запускает Форсаж', () => {
  const heavy = getPvpStats('titan', ['Bastion', 'Capacitor', ''])
  const base = getPvpStats('titan', ['', '', ''])
  const absent = createPvpBoost(base)

  assert.equal(heavy.reduction, .15)
  assert.ok(Math.abs(heavy.walkMps - 3.276) < 1e-8)
  assert.equal(heavy.dashSeconds, 4.25)
  assert.equal(base.walkMps, 3.64)
  assert.equal(base.reduction, 0)
  absent.activate(0)
  assert.equal(absent.advance(.1), 1)
})

for (const hz of [30, 60, 120]) {
  test('Форсаж, Бастион и Конденсатор при ' + hz + ' Гц', () => {
    const stats = getPvpStats('spectre', ['Capacitor', 'Boost', 'Bastion'])
    const boost = createPvpBoost(stats)
    const movement = createArgusMovement(stats.walkMps)
    const step = new Vector3()
    const direction = new Vector3(1, 0, 0)
    const delta = 1 / hz

    boost.activate(1)
    assert.equal(boost.active, false)
    boost.activate(2)
    for (let i = 0; i < 4 * hz; i++) {
      boost.activate(2)
      movement.advance(direction, delta, step, boost.advance(delta))
    }
    assert.ok(Math.abs(step.x * hz - 6.3882) < 1e-8)
    assert.equal(boost.active, false)
    for (let i = 0; i < 8.5 * hz; i++) {
      boost.activate(2)
      assert.equal(boost.advance(delta), 1)
    }
    boost.activate(2)
    assert.ok(boost.active)
  })
}

test('Пересечение границы действия учитывает только ускоренную часть шага', () => {
  const boost = createPvpBoost(getPvpStats('argus', ['', '', 'Boost']))

  boost.activate(3)
  boost.advance(3.99)
  assert.ok(Math.abs(boost.advance(.04) - 1.075) < 1e-8)
  assert.equal(boost.seconds, 10)
})

for (const hz of [30, 60, 120]) {
  test('Пулемёт в тренировке при ' + hz + ' Гц автоматически продолжает очередь после смены магазина', () => {
    const gun = createTrainingGun()
    const tick = () => gun.update(1 / hz)
    let fired = 0

    gun.press()
    for (let i = 0; i < 6 * hz; i++) {
      fired += Number(tick())
      if (i + 1 === hz) {
        assert.equal(fired, 10)
      }
    }
    assert.equal(fired, 50)
    assert.equal(gun.ammo.getSnapshot().rounds, 0)
    for (let i = 0; i < Math.round(.9 * hz); i++) {
      assert.equal(tick(), false)
    }
    assert.equal(tick(), true)
    gun.cancel()
    for (let i = 0; i < hz; i++) {
      assert.equal(tick(), false)
    }
    gun.press()
    gun.release()
    assert.equal(tick(), true)
    assert.equal(gun.ammo.getSnapshot().rounds, 48)
  })
}

test('Бастион уменьшает урон без округления каждого попадания, уничтожение однократно', () => {
  const target = createTrainingTarget(getPvpStats('argus', ['Bastion']))
  const normal = createTrainingTarget(getPvpStats('argus', []))

  for (let i = 0; i < 250; i++) {
    assert.equal(normal.hit(), i === 249)
    assert.equal(target.hit(), false)
  }
  assert.equal(target.health, 150)
  for (let i = 0; i < 44; i++) {
    assert.equal(target.hit(), false)
  }
  assert.equal(target.hit(), true)
  assert.equal(target.hit(), false)
  assert.equal(target.health, 0)
})

test('У одинаковых корпусов отдельные пустые комплекты. Подбор не заменяет навесы и не даёт дублей', () => {
  const first = createBattleKit('argus')
  const second = createBattleKit('argus')
  const pick = () => 0

  assert.equal(first.collect('weapon', pick), 'Vulcan')
  assert.equal(first.collect('weapon', pick), 'Prism')
  assert.equal(first.collect('support', pick), 'Bastion')
  assert.equal(first.collect('support', pick), undefined)
  assert.deepEqual(first.slots, ['Vulcan', 'Prism', 'Bastion'])
  assert.deepEqual(second.slots, [])
  assert.equal(second.stats.reduction, 0)
  assert.equal(second.collect('support', () => .99), 'Boost')
  second.boost.activate(1)
  assert.equal(second.boost.advance(.1), 1.3)
})

test('Подбор и поддержка сохраняют выбор, цифра 1 возвращает штатный пулемёт', () => {
  const kit = createBattleKit('argus')

  kit.collect('weapon', () => 0)
  assert.equal(kit.selected, 1)
  kit.select(2)
  kit.collect('support', () => .99)
  kit.select(3)
  assert.equal(kit.boost.active, true)
  kit.select(4)
  assert.equal(kit.weapon.id, 'Vulcan')
  kit.collect('support', () => 0)
  kit.select(4)
  assert.equal(kit.selected, 2)
  kit.select(1)
  assert.equal(kit.weapon, undefined)
})

test('Навесы расходуют отдельные магазины, таймеры продолжаются при переключении', () => {
  const kit = createBattleKit('argus')
  const gun = createTrainingGun()
  const tick = () => gun.update(.1, kit)

  for (let i = 0; i < 3; i++) {
    kit.collect('weapon', () => 0)
  }
  gun.press()
  for (let i = 0; i < 50; i++) {
    assert.ok(tick())
  }
  kit.select(2)
  for (let i = 0; i < 40; i++) {
    assert.ok(tick())
    assert.equal(kit.weapon.damage, 3)
  }
  assert.equal(gun.ammo.getSnapshot().rounds, 50)
  assert.equal(kit.snapshot()[0].ammo.remaining, 3)
  kit.select(3)
  let damage = 0

  for (let i = 0; i < 30; i++) {
    assert.ok(tick())
    damage += kit.weapon.damage
  }
  assert.ok(Math.abs(damage - 120) < 1e-6)
  assert.equal(kit.snapshot()[0].ammo.rounds, 40)
  assert.equal(kit.snapshot()[1].ammo.remaining, 5)
  kit.select(4)
  for (let i = 0; i < 9; i++) {
    assert.equal(tick(), false)
  }
  gun.release()
  assert.equal(tick(), false)
  assert.equal(kit.snapshot()[2].ammo.charge, 0)
  gun.press()
  for (let i = 0; i < 9; i++) {
    assert.equal(tick(), false)
  }
  assert.equal(tick(), true)
  assert.equal(kit.weapon.damage, 130)
  assert.equal(kit.snapshot()[2].ammo.remaining, 7)
  assert.equal(gun.ammo.launch(), true)
  kit.select(1)
  assert.ok(tick())
  assert.equal(gun.ammo.getSnapshot().rounds, 49)
  assert.equal(gun.ammo.getSnapshot().rockets, 5)
})

test('Бастион влияет только на новые попадания, регенерация не воскрешает робота', () => {
  const kit = createBattleKit('argus')
  const state = createTrainingTarget(kit.stats)

  state.hit(100)
  kit.collect('support', () => 0)
  state.hit(100)
  assert.equal(state.health, 815)
  state.heal(5)
  assert.equal(state.health, 815)
  state.heal(1)
  assert.equal(state.health, 830)
  assert.ok(state.hit(1000))
  state.heal(20)
  assert.equal(state.health, 0)
})

test('PvP · броня расходуется первой, регенерация сначала восстанавливает корпус', () => {
  const target = createTrainingTarget(getPvpStats('argus', []))

  assert.deepEqual([target.hull, target.armor], [800, 200])
  target.hit(180)
  assert.deepEqual([target.hull, target.armor], [800, 20])
  target.hit(22)
  assert.deepEqual([target.hull, target.armor], [798, 0])
  target.heal(6)
  assert.deepEqual([target.hull, target.armor], [800, 13])
  assert.equal(target.health, target.hull + target.armor)
  target.hit(target.health)
  assert.deepEqual([target.hull, target.armor], [0, 0])
})

test('PvP · Вулкан стабилизируется в очереди, Призма теряет усиление при смене цели', () => {
  const kit = createBattleKit('argus')
  const first = {}
  const second = {}

  kit.collect('weapon', () => 0)
  kit.collect('weapon', () => 0)
  kit.select(2)
  kit.updateWeapons(.1, true)
  const initial = kit.weapon.spread

  assert.ok(initial > 0)
  for (let i = 0; i < 10; i++) {
    kit.updateWeapons(.1, true)
  }
  assert.equal(kit.weapon.spread, 0)
  kit.updateWeapons(.1, false)
  kit.updateWeapons(.1, true)
  assert.equal(kit.weapon.spread, initial)
  kit.select(3)
  kit.updateWeapons(.1, true)
  kit.weapon.contact(first, true)
  const base = kit.weapon.damage

  kit.updateWeapons(.1, true)
  kit.weapon.contact(first, true)
  assert.ok(kit.weapon.damage > base)
  kit.updateWeapons(.1, true)
  kit.weapon.contact(second, true)
  assert.equal(kit.weapon.damage, base)
  assert.equal(kit.updateWeapons(.05, true), false)
  assert.equal(kit.weapon.beam, true)
  kit.weapon.contact(undefined, false)
  assert.equal(kit.weapon.power, 0)
  kit.updateWeapons(.05, false)
  assert.equal(kit.weapon.beam, false)
})
