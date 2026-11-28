interface Props {
  message: string;
  onDismiss: () => void;
}

export default function CensoredBanner({ message, onDismiss }: Props) {
  return (
    <div className="censored-overlay" onClick={onDismiss}>
      <div className="censored-box">
        <div className="censored-head">⚠ CENSORED BY THE NETWORK ⚠</div>
        <div className="censored-msg">{message}</div>
        <div className="censored-dismiss">[ click to dismiss ]</div>
      </div>
    </div>
  );
}
