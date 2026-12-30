import { uiText } from "../localization/uiText";
import { Activity, CircleAlert, LoaderCircle } from "lucide-react";
import styles from "./ThreadStatus.module.less";

// A desktop list may stay visible for hours. Keep its status independent of the display refresh rate.
export function RunningIndicator({ mobile = false }: { mobile?: boolean }) {
  const label = uiText("client.chat.replying");
  return mobile ? <LoaderCircle size={14} className="chat-spinner" aria-label={label} />
    : <Activity size={14} className={styles.running} aria-label={label} />;
}

export function ThreadStatus({ running, unread, needsInput, mobile }: {
  running: boolean; unread: boolean; needsInput: boolean; mobile?: boolean;
}) {
  let indicator = unread ? <span className={styles.dot} aria-label={uiText("client.chat.unreadReply")} /> : null;
  if (needsInput) indicator = <CircleAlert size={14} className={styles.attention} aria-label={uiText("client.chat.finishing")} />;
  if (running) indicator = <RunningIndicator mobile={mobile} />;
  return <span className={styles.status}>{indicator}</span>;
}
