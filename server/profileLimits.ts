const LIMITS = { requests: 120, guests: 12, links: 20 }
const clients = new Map<string, typeof LIMITS>()

setInterval(() => clients.clear(), 60_000).unref()

export const allowProfileRequest = (address: string, action: keyof typeof LIMITS) => {
  const counts = clients.get(address) ?? { requests: 0, guests: 0, links: 0 }

  if (counts[action] < LIMITS[action] && (clients.has(address) || clients.size < 20_000)) {
    counts[action] += 1
    clients.set(address, counts)
    return true
  }
  return false
}
