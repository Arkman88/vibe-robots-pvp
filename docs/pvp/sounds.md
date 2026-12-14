# Звук PvP для Spectre, Titan и 15 навесов

Промпты для генерации WAV. Номера сохранены из первоначального списка. Пропустить 03, 05, 06, 11 и 12. В генератор копировать только английский текст. У каждого клипа своя длительность и настройка Loop. Если результат неудачный, при передаче отметить номер заменённого дубля. Оригиналы оставить в Downloads. Имена WAV ниже относятся к исходникам. Временно поместить WAV в `art/audio/`, выполнить `npm run audio:ogg` и после проверки OGG удалить WAV из проекта.

По порядку загрузок 01 и 02 подключены как стрельба. Звук 04 подключён к броне Titan. Для 15–17 в локальной тренировке подключены синтезированные эффекты Ogg Vorbis 44,1 кГц, моно. Вулкан и Призма играют циклом, Игла звучит в момент разряда. Промпты оставлены для возможной замены. Далее 07–10 для перезарядки и попаданий, 13–14 и 18–20 для подбора и доступных навесов, 21–29 для остальных навесов в просмотре моделей. Штатные ракеты и взрыв можно оставить общими с Argus. Громкость, дистанцию и точный ритм одиночных эффектов задаёт игра.

## Первая проба на полигоне

Для 02 имя ниже относится к исходному запросу. Из односекундного WAV извлечён один импульс в `titan/shot.wav`, который игра воспроизводит с каждым выстрелом.

### 01 · Spectre · очередь · 1 с · Loop ON · `spectre/burst.wav`

> Seamless loop of a lightweight sci-fi mech firing two alternating pulse emitters. Exactly 15 evenly spaced, tight electronic snaps per second, with a crisp ceramic click and a short airy tail. Bright, agile, restrained bass. Dry close perspective, no startup, no wind-down, no music or ambience.

### 02 · Titan · очередь · 1 с · Loop ON · `titan/burst.wav`

> Seamless heavy mech plasma barrage, exactly five evenly spaced pulses per second. Each pulse starts with a blunt piston knock and a compact, gritty orange plasma growl. Strong low mids audible on small speakers. Constant rhythm across the loop seam. Dry and close, no lead-in, no fade-out, no explosions, music or ambience.

### 04 · Titan · укрепление · 1 с · Loop OFF · `titan/guard.wav`

> Heavy mech braces itself. Two thick internal locking pins slam home in quick succession, hydraulic pressure rises and a low resonant energy field snaps into place. Solid, protective, weighty. Clean short tail. Single centered activation, no gunfire, alarm, explosion, voice or music.

## Перезарядка и попадания

### 07 · Spectre · перезарядка · 2 с · Loop OFF · `spectre/reload.wav`

> A light sci-fi mech swaps an energy cell. Small spring latch pops immediately, spent cell slides clear, two quick precision servos align a fresh cell, then a bright contact click and short rising power chirp at 1.8 seconds. Dry isolated mechanism, no gunfire, voice or music.

### 08 · Titan · перезарядка · 2 с · Loop OFF · `titan/reload.wav`

> Heavy industrial mech replenishing a plasma chamber. A deep clamp opens, a thick motorized carriage rolls across toothed rails, a pressure valve exhales, then a decisive steel lock at 1.8 seconds. Close, dry, substantial low mids. No shots, footsteps, alarm, voice or music.

### 09 · Spectre · попадание по корпусу · 0,5 с · Loop OFF · `spectre/hit.wav`

> Single impact on a thin curved composite robot shell. Immediate sharp carbon tick, a very short glassy metallic ring and a small electrical fizz. Quick clean decay within a quarter second. No incoming projectile, shattering, explosion, voice or music.

### 10 · Titan · попадание по корпусу · 0,5 с · Loop OFF · `titan/hit.wav`

> One hard impact on a thick multilayer mech plate. Dense muted iron knock, a dull hollow resonance underneath and a very short bolt rattle. Immediate attack and tight decay, designed for frequent repetition. No ricochet whistle, explosion, ambience or music.

## Подбор и шесть навесов тренировки

### 13 · Подбор оружия · 0,5 с · Loop OFF · `pvp-modules/pickup-weapon.wav`

> A compact mechanical mount snaps onto a robot shoulder. Hard double latch followed by a very short rising metallic confirmation ping. Immediate, satisfying, easy to hear over combat. One clean pickup cue, no gunfire, voice, melody or ambience.

### 14 · Подбор поддержки · 0,5 с · Loop OFF · `pvp-modules/pickup-support.wav`

> A small robot utility module clicks into a magnetic socket. Soft latch followed by two rounded, airy upward electronic pips. Friendly and clear, with a gentle glassy tail. One compact pickup cue, dry and centered, no coins, voice, music or ambience.

### 15 · Вулкан · 1 с · Loop ON · `pvp-modules/Vulcan.wav`

> Seamless sustained rotary sci-fi turret loop. A fast turbine whine under a dense, evenly spaced metallic chatter with compact dry impacts. Gritty and mechanical, lighter than a main gun. Constant speed and loudness across the seam. No spin-up, spin-down, room reverb or music.

### 16 · Призма · 1,5 с · Loop ON · `pvp-modules/Prism.wav`

> Seamless sustained cyan energy beam. A focused silky electric hiss wrapped around two softly beating glass harmonics. Smooth, precise and continuous, with a subtle warm core. No sharp treble, rhythmic shots, pitch ramp, attack, release, ambience or music.

### 17 · Игла · 1 с · Loop OFF · `pvp-modules/Needle.wav`

> A single sci-fi precision discharge. Instant needle-thin electric crack with a tightly compressed low punch underneath, followed by a rapidly fading metallic shimmer. Extremely focused and dry. Start at the instant of release. No charging sound, second shot, distant impact, echo or music.

### 18 · Бастион · 1 с · Loop OFF · `pvp-modules/Bastion.wav`

> Three overlapping armor plates slide out and lock in a quick cascading sequence. Small steel scrapes followed by three distinct close-fitting clicks, ending in a firm muted clamp. Compact shoulder mechanism, dry perspective. No energy field, gunfire, voice or music.

### 19 · Регенератор · 1,5 с · Loop ON · `pvp-modules/Regenerator.wav`

> Seamless quiet nanobot repair loop. Soft granular sparkling texture around a warm, gently breathing electronic hum. Subtle tiny precise welding ticks, rounded and soothing. Consistent energy through the seam. No melody, medical beeps, alarm, harsh static or voice.

### 20 · Форсаж · 2 с · Loop ON · `pvp-modules/Boost.wav`

> Seamless sustained compact electric turbine running at high power. Smooth pressurized airflow over a bright fast rotor with a stable low motor underneath. Strong forward momentum, no rhythmic beats. Constant speed, no ignition, shutdown, jet flyby, music or ambience.

## Остальные девять навесов сцены моделей

### 21 · Шершень · один пуск · 0,5 с · Loop OFF · `pvp-modules/Hornet.wav`

> One miniature sci-fi rocket leaves a compact shoulder pod. A quick cap pop and a narrow bright jet hiss, strongest in the first 150 milliseconds, fading fast enough to overlap the next launch. Isolated single launch, no salvo, whooshing flyby, impact, explosion or music.

### 22 · Гром · 1,5 с · Loop OFF · `pvp-modules/Thunder.wav`

> One oversized plasma orb bursts from a futuristic mech. Immediate broad electric thump, a hollow downward pitch bend and a textured, slowly cooling ion tail. Deep cinematic weight with clear midrange. Dry close source, no pre-charge, target impact, second shot, room echo or music.

### 23 · Буря · 1,5 с · Loop ON · `pvp-modules/Storm.wav`

> Seamless purple electrical arc loop. Irregular branching snaps jump between three electrodes over a coarse fluctuating buzz. Fast restless texture, tightly controlled peaks and softened high frequencies. Constant overall level. No thunderclap, rain, startup, shutdown or music.

### 24 · Спутник · один импульс · 0,5 с · Loop OFF · `pvp-modules/Satellite.wav`

> One tiny autonomous sentry pulse. Immediate dry solenoid tick fused with a very short, descending digital zap. Crisp midrange, almost silent after 100 milliseconds, designed for rapid repetition. One pulse only, no burst, long tail, alarm, voice or music.

### 25 · Оса · два дрона · 4,5 с · Loop OFF · `pvp-modules/Wasp.wav`

> A pair of tiny robotic drones detach with two clicks, rise into a close hover by 0.8 seconds, maintain two slightly detuned rotor buzzes, then descend at 3.7 seconds and dock with soft catches by 4.5 seconds. Compact and dry, no panning, gunfire, insects, voices or music.

### 26 · Купол · 3 с · Loop OFF · `pvp-modules/Dome.wav`

> A translucent protective energy dome blooms instantly with a rounded outward whoosh, sustains a calm hollow resonant field, then softly folds inward during the last quarter second. Smooth broad sound, no metal locks, impacts, alarm, voice, music or long reverb.

### 27 · Призрак · 1 с · Loop OFF · `pvp-modules/Phantom.wav`

> A futuristic robot fades into optical camouflage. A brief inward suction of air, tiny phased digital grains and a descending filtered shimmer that disappears into silence. Stealthy, understated, clean close sound. No horror sting, voice, music or ambience.

### 28 · Конденсатор · 1 с · Loop OFF · `pvp-modules/Capacitor.wav`

> Compact electronic power bank comes online. A relay ticks, a smooth rounded electrical whine rises quickly in pitch, then settles into a tiny clean contact snap. Restrained and technical, no weapon discharge, spark shower, alarm, voice or music.

### 29 · Радар · 2 с · Loop OFF · `pvp-modules/Radar.wav`

> One futuristic radar scan. A clear rounded electronic ping at the start, a soft rotating filtered sweep, then a faint shorter return ping and a clean decay by two seconds. Precise and readable above machinery. No repeating alarm, voice, background ambience or music.

## Привязка при подключении

- Стрельбу корпусов проверить по ритму на слух и по форме сигнала. Целевой темп Spectre на полигоне 15 импульсов/с, Titan 5, в обычной тренировке у обоих 10. При несовпадении использовать отдельные импульсы из WAV с привязкой к фактическим выстрелам. Для новых попаданий использовать начало клипа и исходный темп. Для шагов, поворота, высадки и скольжения используются клипы Argus. При активации брони Titan на Shift однократно воспроизводится titan/guard.ogg в исходном темпе.
- Программы навесов сверены с моделью и createModuleEffects.ts. Шершень запускает один звук на ячейку, Спутник на импульс. Для Иглы привязать звук к разряду после накопления. Для Осы 4,5 с относятся к демонстрации. Визуальный цикл Active у всех навесов длится 1,5 с.
- Для постоянных пассивных модулей воспроизводить активацию один раз при установке. Регенератор озвучивать только во время лечения. В бою звук зависит от реального действия модуля. Прекращать циклы при потере эффекта, уничтожении или выгрузке. Учитывать настройки звука и расстояние до источника.
