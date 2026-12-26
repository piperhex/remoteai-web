import { memo, useMemo, type ReactNode } from "react";
import { useGuiLanguage } from '../localization/useGuiLanguage';
import Markdown, { defaultUrlTransform, type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkBreaks from "remark-breaks";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import { mathOptions } from "../chat/mathMarkdown";
import { StreamingMarkdown } from '../chat/StreamingMarkdown';
import "katex/dist/katex.min.css";
import { CodeBlock } from "./CodeBlock";
import { MessageImage } from "./MessageImage";
import { isInlineImage, localImageSource } from "./imageSources";
import { MessageLink, isFileReference } from "./MessageLink";
import styles from "./styles.module.less";
import { CodeReviewComment } from "./CodeReviewComment";
import { messageSections } from "./messageDirectives";
import { MarkdownTable } from "./MarkdownTable";
import { remarkWebLinks } from "./remarkWebLinks";
import { remarkPresentations } from "./remarkPresentations";

const COMPONENTS: Components = {
  a: ({ href, children }) => <MessageLink href={href}>{children}</MessageLink>,
  img: ({ src, alt, title }) => <MessageImage key={src} src={src} alt={alt} title={title} />,
  pre: ({ children }) => <CodeBlock>{children}</CodeBlock>,
  table: ({ children }) => <MarkdownTable>{children}</MarkdownTable>,
};
const PLUGINS = [remarkGfm, remarkWebLinks, remarkMath, remarkBreaks, remarkPresentations];

// Changes to copy/fork controls must not parse completed Markdown again.
const MarkdownSection = memo(function MarkdownSection({ text }: { text: string }) {
  useGuiLanguage();
  return <Markdown remarkPlugins={PLUGINS} rehypePlugins={[[rehypeKatex, mathOptions]]}
    skipHtml components={COMPONENTS} urlTransform={(url, key) => {
      if (key === "src" && (isInlineImage(url) || localImageSource(url))) return url;
      if (key === "href" && (isFileReference(url) || localImageSource(url))) return url;
      return defaultUrlTransform(url);
    }}>{text}</Markdown>;
});

export const RichText = memo(function RichText({ text, trailing, streaming = false, fileCitations = true }: {
  text: string; trailing?: ReactNode; streaming?: boolean; fileCitations?: boolean;
}) {
  useGuiLanguage();
  const sections = useMemo(() => messageSections(text), [text]);
  return <div className={styles.markdown}>
    {sections.map((section, index) => section.type === "review"
      ? <CodeReviewComment key={index} comment={section.comment} />
      : <StreamingMarkdown key={index} text={section.text} fileCitations={fileCitations}
        streaming={streaming && index === sections.length - 1}>
        {part => <MarkdownSection text={part} />}
      </StreamingMarkdown>)}
    {trailing && <div className={styles.messageCopy} data-quote-exclude>{trailing}</div>}
  </div>;
});
