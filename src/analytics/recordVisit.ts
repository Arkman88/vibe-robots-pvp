import { visitorId } from './visitorId'

export const recordVisit = (event: 'site' | 'game'): void => {
  if (import.meta.env.PROD && location.origin === 'https://viberobots.ru') {
    const id = visitorId()

    void fetch(`/visits/${event}`, {
      method: 'POST',
      headers: id ? { 'X-Visitor': id } : undefined,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      keepalive: true
    }).catch(() => {
      // A failed request must not interrupt play or trigger duplicate events.
    })
  }
}
