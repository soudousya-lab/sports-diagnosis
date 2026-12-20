'use client'

import { useState } from 'react'
import styles from './BasketballUI.module.css'

/** 印刷時だけ表示するシートの写真も、すべて読み込まれてから印刷する。 */
export default function PrintReport() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)

  async function print() {
    setBusy(true)
    setError(false)
    try {
      const photos = Array.from(document.querySelectorAll<HTMLImageElement>('img[data-drill]'))
      await Promise.all([document.fonts.ready, ...photos.map(photo => photo.decode())])
      window.print()
    } catch {
      setError(true)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <button type="button" className={styles.primary} disabled={busy} onClick={print}>
        {busy ? '写真を準備中…' : '印刷・PDF'}
      </button>
      {error && <p role="alert">写真を読み込めませんでした。ページを再読み込みしてください。</p>}
    </>
  )
}
