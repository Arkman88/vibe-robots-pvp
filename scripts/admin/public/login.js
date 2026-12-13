const form = document.querySelector('form')
const button = form.querySelector('button')
const message = form.querySelector('[role=alert]')
const { username, password } = form.elements

let view = 'overview'
let period = '7'
let loading = false

const updatePanels = main => {
  for (const control of main.querySelectorAll('[data-view],[data-period]')) {
    const { dataset } = control

    control.setAttribute('aria-pressed', String(dataset.view === view || dataset.period === period))
  }
  for (const panel of main.querySelectorAll('[data-tab]')) {
    const { dataset } = panel

    panel.hidden = dataset.tab !== view || dataset.days !== period
  }
}

const loadReport = async () => {
  const response = await fetch('/admin/report', { redirect: 'error' })

  if (response.ok) {
    const html = await response.text()
    const report = new DOMParser().parseFromString(html, 'text/html')
    const refresh = report.querySelector('[data-refresh]')
    const logout = report.querySelector('nav a:last-child')
    const style = report.querySelector('style')
    const main = report.querySelector('main')
    const previous = document.querySelector('[data-tab]:not([hidden]) ol')
    const { scrollTop = 0 } = previous ?? {}

    main.addEventListener('click', ({ target }) => {
      const control = target.closest('[data-view],[data-period]')

      if (control) {
        view = control.dataset.view ?? view
        period = control.dataset.period ?? period
        updatePanels(main)
      }
    })
    updatePanels(main)

    logout.addEventListener('click', async event => {
      event.preventDefault()
      try {
        const result = await fetch('/admin/logout', { method: 'POST', redirect: 'error' })

        if (result.ok) {
          location.replace('/admin')
          return
        }
      } catch {
        // Keep the report open so the user can retry ending the session.
      }
      logout.textContent = 'Повторить выход'
    })
    refresh.addEventListener('click', async event => {
      event.preventDefault()
      refresh.textContent = 'Загрузка…'
      try {
        await showReport()
      } catch {
        refresh.textContent = 'Повторить'
      }
    })
    style.id = 'report-style'
    document.querySelector('#report-style')?.remove()
    document.head.append(style)
    document.title = report.title
    document.body.replaceChildren(main)
    const list = main.querySelector('[data-tab]:not([hidden]) ol')

    if (list) {
      list.scrollTop = scrollTop
    }
    password.value = ''
    return
  }

  if (response.status === 401) {
    document.querySelector('#report-style')?.remove()
    document.body.replaceChildren(form)
    document.title = 'Вход в статистику · Vibe Robots'
    message.textContent = ''
    return
  }

  throw new Error('Report unavailable')
}

const showReport = async () => {
  if (loading === false) {
    loading = true
    try {
      await loadReport()
    } finally {
      loading = false
    }
  }
}

setInterval(() => {
  if (document.visibilityState === 'visible' && document.querySelector('[data-refresh]')) {
    showReport().catch(() => {
      const refresh = document.querySelector('[data-refresh]')

      if (refresh) {
        refresh.textContent = 'Повторить обновление'
      }
    })
  }
}, 60000)

form.addEventListener('submit', async event => {
  event.preventDefault()
  button.disabled = true
  message.textContent = 'Проверяем доступ…'
  try {
    const login = username.value.trim()
    const secret = password.value.trim()

    if (/^[\x20-\x7e]+$/.test(login + secret)) {
      const response = await fetch('/admin/session', {
        method: 'POST',
        redirect: 'error',
        headers: { Authorization: 'Basic ' + btoa(login + ':' + secret) }
      })

      if (response.ok) {
        password.value = ''
        await showReport()
        if (form.isConnected) {
          message.textContent = 'Не удалось сохранить вход. Разрешите cookie для сайта.'
        }
      } else if (response.status === 401) {
        message.textContent = 'Неверный логин или пароль.'
        password.select()
      } else {
        message.textContent = 'Сейчас вход недоступен. Повторите позже.'
      }
    } else {
      message.textContent = 'Проверьте раскладку клавиатуры.'
    }
  } catch {
    message.textContent = 'Не удалось загрузить отчёт. Проверьте соединение и повторите вход.'
  } finally {
    button.disabled = false
  }
})

window.addEventListener('pageshow', ({ persisted }) => {
  if (persisted) {
    location.reload()
  }
})
message.textContent = 'Проверяем сессию…'
try {
  await showReport()
} catch {
  message.textContent = 'Не удалось проверить сессию. Обновите страницу.'
} finally {
  button.disabled = false
}
