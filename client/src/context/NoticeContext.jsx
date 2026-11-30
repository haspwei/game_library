import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import Notice from '../components/Notice.jsx'

const NOTICE_DURATION_MS = 4000

const NoticeContext = createContext(null)

// Коротке повідомлення внизу екрана. Будь-який компонент викликає
// notify('текст'), повідомлення саме зникає через кілька секунд
export function NoticeProvider({ children }) {
  const [text, setText] = useState('')
  const timerRef = useRef(null)

  const notify = useCallback((message) => {
    clearTimeout(timerRef.current)
    setText(message)
    timerRef.current = setTimeout(() => setText(''), NOTICE_DURATION_MS)
  }, [])

  useEffect(() => () => clearTimeout(timerRef.current), [])

  return (
    <NoticeContext.Provider value={notify}>
      {children}
      <Notice text={text} />
    </NoticeContext.Provider>
  )
}

export function useNotice() {
  const notify = useContext(NoticeContext)
  if (!notify) throw new Error('useNotice must be used inside NoticeProvider')
  return notify
}