// Serialize session changes across tabs and fall back to a per-tab queue.
let queue = Promise.resolve()

export const profileRequest = <T>(operation: () => Promise<T>) => {
  const request = queue.then(async () => navigator.locks
    ? navigator.locks.request('vibe-profile', operation)
    : operation()).catch(() => undefined)

  queue = request.then(() => undefined)
  return request
}
