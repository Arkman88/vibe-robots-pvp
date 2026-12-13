import { profileRequest } from './profileRequest'
import { parseProfile, robotStorage } from './robotProfile'

const exchange = async () => {
  const snapshot = robotStorage.snapshot()
  const { profile, pending } = snapshot ?? {}

  if (snapshot) {
    const response = await fetch('/api/profile', {
      method: pending && profile ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(profile ?? null),
      signal: AbortSignal.timeout(5000)
    })
    const remote = response.ok && parseProfile(await response.json())
    const latest = robotStorage.snapshot()

    if (remote && latest && pending === latest.pending &&
      profile?.name === latest.profile?.name && profile?.model === latest.profile?.model) {
      if (pending || remote.name !== profile?.name || remote.model !== profile.model) {
        robotStorage.save(remote, false)
      }
      return remote
    }
  }
}

export const syncRobotProfile = () => profileRequest(exchange)
