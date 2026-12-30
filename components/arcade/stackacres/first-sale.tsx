import { StackAcresPixelIcon } from "./stackacres-pixel-icon";
import { StackAcresSpeech } from "./stackacres-speech";
import styles from "./first-sale.module.css";

/** The first thing a new farm sells: Iris behind her counter, what she says, and the first Gold it earned. */
export function FirstSale({ line, gold }: { line: string; gold: number }) {
  return (
    <div className={styles.sale} data-testid="first-sale">
      <span className={styles.iris} aria-hidden="true" />
      <StackAcresSpeech name="Iris" line={line} bare className={styles.line} />
      <p className={styles.gold}>
        <span>Your first sale</span>
        <strong><StackAcresPixelIcon name="coin" /> +{gold.toLocaleString()}</strong>
      </p>
    </div>
  );
}
