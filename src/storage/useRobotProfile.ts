import { useEffect, useRef, useState } from 'react'

import { robotStorage, type RobotProfile } from './robotProfile'
import { syncRobotProfile } from './syncRobotProfile'

export const useRobotProfile = () => {
  const [robotProfile, setRobotProfile] = useState(robotStorage.read)
  const temporary = useRef(false)
  const [revision, setRevision] = useState(0)
  const [synced, setSynced] = useState(false)
  const select = (profile: RobotProfile, saved: boolean) => {
    temporary.current = saved === false
    setRobotProfile(profile)
    setSynced(false)
    setRevision(value => value + 1)
  }

  useEffect(() => {
    let active = true
    const synchronize = async () => {
      if (temporary.current === false) {
        const profile = await syncRobotProfile()

        if (active && temporary.current === false) {
          setSynced(Boolean(profile))
          if (profile) {
            setRobotProfile(profile)
          }
        }
      }
    }

    void synchronize()
    window.addEventListener('online', synchronize)
    window.addEventListener('focus', synchronize)
    return () => {
      active = false
      window.removeEventListener('online', synchronize)
      window.removeEventListener('focus', synchronize)
    }
  }, [revision])

  return { robotProfile, select, synced }
}
