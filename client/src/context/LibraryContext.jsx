import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { getLibraryIds } from '../api/libraryApi.js'
import { useAuth } from './AuthContext.jsx'

const LibraryContext = createContext(null)

// Які ігри вже є в бібліотеці користувача. Картки ігор за цим показують
// кнопку додавання або позначку. ready стає true, коли список завантажено:
// до цього картки нічого не показують, щоб не запропонувати додати гру вдруге
export function LibraryProvider({ children }) {
  const { user } = useAuth()
  const userId = user?.id ?? null

  const [gameIds, setGameIds] = useState(() => new Set())
  const [ready, setReady] = useState(false)

  useEffect(() => {
    setGameIds(new Set())
    setReady(false)
    if (userId === null) return undefined

    const controller = new AbortController()

    getLibraryIds(controller.signal)
      .then((data) => {
        setGameIds(new Set(data.gameIds))
        setReady(true)
      })
      .catch(() => {
        // Без списку картки лишаються без кнопки, решта сайту працює
      })

    return () => controller.abort()
  }, [userId])

  const markAdded = useCallback((gameId) => {
    setGameIds((previous) => new Set(previous).add(gameId))
  }, [])

  const markRemoved = useCallback((gameId) => {
    setGameIds((previous) => {
      const next = new Set(previous)
      next.delete(gameId)
      return next
    })
  }, [])

  const value = useMemo(
    () => ({ ready, gameIds, markAdded, markRemoved }),
    [ready, gameIds, markAdded, markRemoved]
  )

  return <LibraryContext.Provider value={value}>{children}</LibraryContext.Provider>
}

export function useLibrary() {
  const context = useContext(LibraryContext)
  if (!context) throw new Error('useLibrary must be used inside LibraryProvider')
  return context
}