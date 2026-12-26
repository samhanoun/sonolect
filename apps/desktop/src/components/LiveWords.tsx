import "../styles/live.css";

/**
 * Live text whose last `provisional` characters are still being spoken. They
 * are dimmer, since they can change.
 */
export function LiveWords(props: { text: string; provisional: number }) {
  const { text, provisional } = props;
  const from = Math.max(0, text.length - provisional);
  return (
    <>
      {text.slice(0, from)}
      {provisional > 0 && (
        <em className="live-provisional">{text.slice(from)}</em>
      )}
    </>
  );
}
