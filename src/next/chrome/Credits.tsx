import { useAbout } from './aboutStore'
import styles from './chrome.module.css'

/**
 * The foot of the home (#288): the preview's badge with the way out, and the footer's credits, the
 * same words and links as the classic `Footer` (`tests/unit/chrome-credits.test.tsx` pins them),
 * with a link to About, which lists every source. Written for look A, not reused: the classic
 * Footer is copper and lives in the entry.
 */
export function Credits() {
  const showAbout = useAbout((s) => s.show)
  return (
    <footer className={styles.credits ?? ''} data-credits="">
      <p className={styles.badge ?? ''}>
        <span>Preview</span>
        <a href="/?next=0">Leave preview</a>
      </p>
      <p className={styles.creditLine ?? ''}>
        <span>Inspired by</span>
        <a
          href="https://github.com/irahulstomar/cosmo-tui"
          target="_blank"
          rel="noopener noreferrer"
        >
          cosmo-tui
        </a>
        <span className={styles.sep ?? ''} aria-hidden="true">
          ·
        </span>
        <span>Data from NASA</span>
        <span className={styles.sep ?? ''} aria-hidden="true">
          ·
        </span>
        <button type="button" className={styles.link ?? ''} onClick={showAbout}>
          Sources
        </button>
        <span className={styles.sep ?? ''} aria-hidden="true">
          ·
        </span>
        <span>Built by Chris Favero</span>
        <span className={styles.sep ?? ''} aria-hidden="true">
          ·
        </span>
        <a
          href="https://github.com/geektechlive/observatory"
          target="_blank"
          rel="noopener noreferrer"
        >
          Source on GitHub
        </a>
      </p>
    </footer>
  )
}
