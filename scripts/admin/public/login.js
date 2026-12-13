const form = document.querySelector('form')
const button = form.querySelector('button')
const message = form.querySelector('[role=alert]')
const { username, password } = form.elements

const showReport = async authorization => {
  const response = await fetch('/admin/report', {
    credentials: 'omit',
    redirect: 'error',
    headers: { Authorization: authorization }
  })

  if (response.ok) {
    const html = await response.text()
    const report = new DOMParser().parseFromString(html, 'text/html')
    const refresh = report.querySelector('[data-refresh]')
    const style = report.querySelector('style')

    refresh.addEventListener('click', async event => {
      event.preventDefault()
      refresh.textContent = 'Загрузка…'
      try {
        await showReport(authorization)
      } catch {
        refresh.textContent = 'Повторить'
      }
    })
    style.id = 'report-style'
    document.querySelector('#report-style')?.remove()
    document.head.append(style)
    document.title = report.title
    document.body.replaceChildren(report.querySelector('main'))
    password.value = ''
    return
  }

  if (response.status === 401) {
    document.body.replaceChildren(form)
    message.textContent = 'Неверный логин или пароль. Попробуйте ещё раз.'
    password.select()
    return
  }

  throw new Error('Report unavailable')
}

form.addEventListener('submit', async event => {
  event.preventDefault()
  button.disabled = true
  message.textContent = 'Проверяем доступ…'
  try {
    const login = username.value.trim()
    const secret = password.value.trim()

    if (/^[\x20-\x7e]+$/.test(login + secret)) {
      await showReport('Basic ' + btoa(login + ':' + secret))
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
message.textContent = ''
button.disabled = false
