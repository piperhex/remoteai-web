import { uiText } from "../localization/uiText";
import { CircleAlert, LoaderCircle } from "lucide-react";
import styles from "./ThreadStatus.module.less";

export function RunningIndicator({ mobile = false }: { mobile?: boolean }) {
  return <LoaderCircle size={14} className={mobile ? "chat-spinner" : styles.running}
    aria-label={uiText("client.chat.replying")} />;
}

export function ThreadStatus({ running, unread, needsInput, mobile }: {
  running: boolean; unread: boolean; needsInput: boolean; mobile?: boolean;
}) {
  let indicator = unread ? <span className={styles.dot} aria-label={uiText("client.chat.unreadReply")} /> : null;
  if (needsInput) indicator = <CircleAlert size={14} className={styles.attention} aria-label={uiText("client.chat.finishing")} />;
  if (running) indicator = <RunningIndicator mobile={mobile} />;
  return <span className={styles.status}>{indicator}</span>;
}
