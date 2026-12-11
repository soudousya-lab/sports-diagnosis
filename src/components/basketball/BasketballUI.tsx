import type { ReactNode } from 'react'
import styles from './BasketballUI.module.css'

/** Inline artwork keeps the private result page free of external image requests. */
export function CourtMark() {
  return (
    <svg viewBox="0 0 40 40" width="40" height="40" fill="none" aria-hidden="true">
      <rect x="5" y="3" width="30" height="34" rx="7" stroke="currentColor" strokeWidth="1.5" />
      <path d="M5 20h30M14 3v7a6 6 0 0 0 12 0V3M14 37v-7a6 6 0 0 1 12 0v7" stroke="currentColor" strokeWidth="1.5" />
      <circle cx="20" cy="20" r="4" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  )
}

export function BasketballBrand() {
  return (
    <div className={styles.brand}>
      <span className={styles.brandMark}><CourtMark /></span>
      <p><strong>のびしろ<span className={styles.brandDot}>.</span></strong><span className={styles.brandSport}>バスケットボール</span></p>
    </div>
  )
}

export function SheetHeading({ number, children }: { number: string; children: ReactNode }) {
  return <h2 className={styles.sectionTitle}><span aria-hidden="true">{number}</span>{children}</h2>
}
