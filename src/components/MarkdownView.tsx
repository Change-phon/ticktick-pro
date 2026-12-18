import React, { useMemo } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  HelpCircle,
  Info,
  Lightbulb,
  Quote,
  Sparkles,
} from 'lucide-react';

type ListItem = {
  text: string;
  checked: boolean | null;
};

type MarkdownBlock =
  | { type: 'heading'; level: number; text: string }
  | { type: 'paragraph'; lines: string[] }
  | { type: 'list'; ordered: boolean; start: number; items: ListItem[] }
  | { type: 'code'; language: string; code: string }
  | { type: 'quote'; lines: string[] }
  | { type: 'callout'; kind: string; title: string; lines: string[] }
  | { type: 'hr' }
  | { type: 'table'; headers: string[]; rows: string[][]; aligns: ('left' | 'center' | 'right')[] };

const UNORDERED_ITEM = /^\s*[-*+]\s+(.*)$/;
const ORDERED_ITEM = /^\s*(\d+)[.)]\s+(.*)$/;
const TABLE_SEPARATOR = /^\s*\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)+\|?\s*$/;

const CALLOUT_TONES = {
  blue: 'border-blue-200/80 bg-blue-50 text-blue-700',
  emerald: 'border-emerald-200/80 bg-emerald-50 text-emerald-700',
  amber: 'border-amber-200/80 bg-amber-50 text-amber-700',
  rose: 'border-rose-200/80 bg-rose-50 text-rose-700',
  neutral: 'border-zinc-200/80 bg-zinc-50 text-zinc-600',
} as const;

function getCalloutMeta(kind: string): {
  label: string;
  tone: keyof typeof CALLOUT_TONES;
  icon: React.ReactNode;
} {
  const iconClass = 'w-3.5 h-3.5 shrink-0';
  if (['success', 'check', 'done'].includes(kind)) {
    return {
      label: '成功',
      tone: 'emerald',
      icon: <CheckCircle2 className={iconClass} strokeWidth={1.9} />,
    };
  }
  if (['question', 'help', 'faq'].includes(kind)) {
    return {
      label: '问题',
      tone: 'amber',
      icon: <HelpCircle className={iconClass} strokeWidth={1.9} />,
    };
  }
  if (['warning', 'caution', 'attention'].includes(kind)) {
    return {
      label: '警告',
      tone: 'amber',
      icon: <AlertTriangle className={iconClass} strokeWidth={1.9} />,
    };
  }
  if (['failure', 'fail', 'missing', 'danger', 'error', 'bug'].includes(kind)) {
    return {
      label: kind === 'danger' || kind === 'error' ? '危险' : '失败',
      tone: 'rose',
      icon: <AlertTriangle className={iconClass} strokeWidth={1.9} />,
    };
  }
  if (['quote', 'cite'].includes(kind)) {
    return {
      label: '引用',
      tone: 'neutral',
      icon: <Quote className={iconClass} strokeWidth={1.9} />,
    };
  }
  if (kind === 'example') {
    return {
      label: '示例',
      tone: 'amber',
      icon: <Sparkles className={iconClass} strokeWidth={1.9} />,
    };
  }
  if (['tip', 'hint', 'important'].includes(kind)) {
    return {
      label: '提示',
      tone: 'blue',
      icon: <Lightbulb className={iconClass} strokeWidth={1.9} />,
    };
  }
  if (['abstract', 'summary', 'tldr'].includes(kind)) {
    return {
      label: '摘要',
      tone: 'blue',
      icon: <Info className={iconClass} strokeWidth={1.9} />,
    };
  }
  if (kind === 'todo') {
    return {
      label: '待办',
      tone: 'blue',
      icon: <CheckCircle2 className={iconClass} strokeWidth={1.9} />,
    };
  }
  if (kind === 'note') {
    return {
      label: '笔记',
      tone: 'blue',
      icon: <Info className={iconClass} strokeWidth={1.9} />,
    };
  }
  if (kind === 'info') {
    return {
      label: '信息',
      tone: 'blue',
      icon: <Info className={iconClass} strokeWidth={1.9} />,
    };
  }
  return {
    label: kind ? kind[0].toUpperCase() + kind.slice(1) : '笔记',
    tone: 'blue',
    icon: <Info className={iconClass} strokeWidth={1.9} />,
  };
}

function splitTableRow(line: string): string[] {
  let value = line.trim();
  if (value.startsWith('|')) value = value.slice(1);
  if (value.endsWith('|')) value = value.slice(0, -1);
  return value.split('|').map((cell) => cell.trim());
}

function parseAlignment(line: string): ('left' | 'center' | 'right')[] {
  return splitTableRow(line).map((cell) => {
    const left = cell.startsWith(':');
    const right = cell.endsWith(':');
    if (left && right) return 'center';
    if (right) return 'right';
    return 'left';
  });
}

function isBlockStart(lines: string[], index: number): boolean {
  const line = lines[index];
  return (
    /^\s*#{1,6}\s+/.test(line) ||
    /^\s*```/.test(line) ||
    /^\s*>/.test(line) ||
    UNORDERED_ITEM.test(line) ||
    ORDERED_ITEM.test(line) ||
    /^\s*([-*_])(?:\s*\1){2,}\s*$/.test(line) ||
    (line.includes('|') && index + 1 < lines.length && TABLE_SEPARATOR.test(lines[index + 1]))
  );
}

function parseMarkdown(source: string): MarkdownBlock[] {
  const lines = source.replace(/\r\n?/g, '\n').split('\n');
  const blocks: MarkdownBlock[] = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index];
    if (!line.trim()) {
      index++;
      continue;
    }

    const fence = line.match(/^\s*```\s*([\w+-]*)\s*$/);
    if (fence) {
      const codeLines: string[] = [];
      index++;
      while (index < lines.length && !/^\s*```\s*$/.test(lines[index])) {
        codeLines.push(lines[index]);
        index++;
      }
      if (index < lines.length) index++;
      blocks.push({ type: 'code', language: fence[1] || '', code: codeLines.join('\n') });
      continue;
    }

    const heading = line.match(/^\s*(#{1,6})\s+(.+?)\s*#*\s*$/);
    if (heading) {
      blocks.push({ type: 'heading', level: heading[1].length, text: heading[2] });
      index++;
      continue;
    }

    if (/^\s*([-*_])(?:\s*\1){2,}\s*$/.test(line)) {
      blocks.push({ type: 'hr' });
      index++;
      continue;
    }

    if (/^\s*>/.test(line)) {
      const quoteLines: string[] = [];
      while (index < lines.length && /^\s*>/.test(lines[index])) {
        quoteLines.push(lines[index].replace(/^\s*>\s?/, ''));
        index++;
      }
      const callout = quoteLines[0]?.match(/^\[!([a-zA-Z-]+)\]([+-])?(?:\s+(.*))?$/);
      if (callout) {
        blocks.push({
          type: 'callout',
          kind: callout[1].toLowerCase(),
          title: callout[3]?.trim() || '',
          lines: quoteLines.slice(1),
        });
      } else {
        blocks.push({ type: 'quote', lines: quoteLines });
      }
      continue;
    }

    if (line.includes('|') && index + 1 < lines.length && TABLE_SEPARATOR.test(lines[index + 1])) {
      const headers = splitTableRow(line);
      const aligns = parseAlignment(lines[index + 1]);
      const rows: string[][] = [];
      index += 2;
      while (index < lines.length && lines[index].trim() && lines[index].includes('|')) {
        rows.push(splitTableRow(lines[index]));
        index++;
      }
      blocks.push({ type: 'table', headers, rows, aligns });
      continue;
    }

    const unordered = line.match(UNORDERED_ITEM);
    const ordered = line.match(ORDERED_ITEM);
    if (unordered || ordered) {
      const isOrdered = Boolean(ordered);
      const start = ordered ? parseInt(ordered[1], 10) : 1;
      const items: ListItem[] = [];
      while (index < lines.length) {
        const current = isOrdered ? lines[index].match(ORDERED_ITEM) : lines[index].match(UNORDERED_ITEM);
        if (!current) break;
        let text = isOrdered ? current[2] : current[1];
        let checked: boolean | null = null;
        const task = text.match(/^\[([ xX])\]\s+(.*)$/);
        if (task) {
          checked = task[1].toLowerCase() === 'x';
          text = task[2];
        }
        items.push({ text, checked });
        index++;
      }
      blocks.push({ type: 'list', ordered: isOrdered, start, items });
      continue;
    }

    const paragraphLines: string[] = [];
    while (index < lines.length && lines[index].trim() && !isBlockStart(lines, index)) {
      paragraphLines.push(lines[index].trim());
      index++;
    }
    if (paragraphLines.length > 0) {
      blocks.push({ type: 'paragraph', lines: paragraphLines });
    } else {
      // Defensive fallback: never leave an unparsed line stuck at the same index.
      blocks.push({ type: 'paragraph', lines: [line.trim()] });
      index++;
    }
  }

  return blocks;
}

function sanitizeHref(raw: string): string | null {
  try {
    const parsed = new URL(raw, window.location.href);
    if (['http:', 'https:', 'mailto:'].includes(parsed.protocol)) {
      return parsed.href;
    }
  } catch {
    // Invalid links are shown as plain text rather than turned into clickable markup.
  }
  return null;
}

function renderInline(text: string, keyPrefix = ''): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const pattern =
    /(`[^`\n]+`|\*\*[^*\n]+\*\*|__[^_\n]+__|~~[^~\n]+~~|\*[^*\n]+\*|_[^_\n]+_|==[^=\n]+==|\[\[[^\]\n]+\]\]|\[[^\]\n]+\]\([^)\s]+\)|<https?:\/\/[^>\s]+>)/g;
  let cursor = 0;
  let match: RegExpExecArray | null;
  let tokenIndex = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > cursor) {
      nodes.push(text.slice(cursor, match.index));
    }
    const token = match[0];
    const key = `${keyPrefix}-inline-${tokenIndex++}`;
    if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={key}
          className="rounded bg-zinc-100 px-1 py-0.5 font-mono text-[0.9em] text-zinc-800"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (
      (token.startsWith('**') && token.endsWith('**')) ||
      (token.startsWith('__') && token.endsWith('__'))
    ) {
      nodes.push(
        <strong key={key} className="font-semibold text-zinc-900">
          {renderInline(token.slice(2, -2), key)}
        </strong>
      );
    } else if (token.startsWith('~~') && token.endsWith('~~')) {
      nodes.push(
        <del key={key} className="text-zinc-400">
          {renderInline(token.slice(2, -2), key)}
        </del>
      );
    } else if (
      (token.startsWith('*') && token.endsWith('*')) ||
      (token.startsWith('_') && token.endsWith('_'))
    ) {
      nodes.push(
        <em key={key} className="italic">
          {renderInline(token.slice(1, -1), key)}
        </em>
      );
    } else if (token.startsWith('==') && token.endsWith('==')) {
      nodes.push(
        <mark key={key} className="rounded bg-amber-100 px-0.5 text-inherit">
          {renderInline(token.slice(2, -2), key)}
        </mark>
      );
    } else if (token.startsWith('[[') && token.endsWith(']]')) {
      const inner = token.slice(2, -2);
      const separator = inner.indexOf('|');
      const target = (separator >= 0 ? inner.slice(0, separator) : inner).split('#')[0];
      const label = separator >= 0 ? inner.slice(separator + 1) : inner.replace(/#/g, ' › ');
      nodes.push(
        <span
          key={key}
          title={`Obsidian 内部链接：${target}`}
          className="rounded bg-blue-50 px-1 font-medium text-blue-700 underline decoration-blue-600/30 decoration-dotted underline-offset-2"
        >
          {label}
        </span>
      );
    } else if (token.startsWith('[')) {
      const link = token.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      if (link) {
        const href = sanitizeHref(link[2]);
        const label = renderInline(link[1], key);
        nodes.push(
          href ? (
            <a
              key={key}
              href={href}
              target="_blank"
              rel="noreferrer noopener"
              className="text-blue-600 underline decoration-blue-600/30 underline-offset-2 hover:decoration-blue-600"
            >
              {label}
            </a>
          ) : (
            <React.Fragment key={key}>{label}</React.Fragment>
          )
        );
      }
    } else if (token.startsWith('<http')) {
      const href = token.slice(1, -1);
      nodes.push(
        <a
          key={key}
          href={href}
          target="_blank"
          rel="noreferrer noopener"
          className="text-blue-600 underline decoration-blue-600/30 underline-offset-2 hover:decoration-blue-600"
        >
          {href}
        </a>
      );
    } else {
      nodes.push(token);
    }
    cursor = match.index + token.length;
  }

  if (cursor < text.length) {
    nodes.push(text.slice(cursor));
  }
  return nodes;
}

function renderParagraphLines(lines: string[], keyPrefix: string): React.ReactNode[] {
  return lines.flatMap((line, idx) => [
    ...renderInline(line, `${keyPrefix}-line-${idx}`),
    ...(idx < lines.length - 1 ? [<br key={`${keyPrefix}-br-${idx}`} />] : []),
  ]);
}

interface MarkdownViewProps {
  content: string;
  className?: string;
}

export const MarkdownView: React.FC<MarkdownViewProps> = ({ content, className = '' }) => {
  const blocks = useMemo(() => parseMarkdown(content), [content]);

  return (
    <div className={`min-w-0 text-sm leading-7 text-zinc-700 break-words ${className}`}>
      {blocks.map((block, blockIndex) => {
        const key = `md-block-${blockIndex}`;
        if (block.type === 'heading') {
          const size =
            block.level === 1
              ? 'text-xl'
              : block.level === 2
                ? 'text-lg'
                : block.level === 3
                  ? 'text-base'
                  : 'text-sm';
          const HeadingTag = (`h${Math.min(6, block.level)}` as keyof React.JSX.IntrinsicElements);
          return (
            <HeadingTag key={key} className={`${size} font-semibold text-zinc-900 mt-5 mb-2 first:mt-0`}>
              {renderInline(block.text, key)}
            </HeadingTag>
          );
        }

        if (block.type === 'paragraph') {
          return (
            <p key={key} className="my-2 first:mt-0 last:mb-0">
              {renderParagraphLines(block.lines, key)}
            </p>
          );
        }

        if (block.type === 'list') {
          const ListTag = block.ordered ? 'ol' : 'ul';
          return (
            <ListTag
              key={key}
              start={block.ordered ? block.start : undefined}
              className={`my-2 pl-5 space-y-1 marker:text-zinc-400 ${
                block.ordered ? 'list-decimal' : 'list-disc'
              }`}
            >
              {block.items.map((item, itemIndex) => (
                <li key={`${key}-item-${itemIndex}`} className={item.checked !== null ? 'list-none -ml-5' : ''}>
                  {item.checked !== null ? (
                    <span className="flex items-start gap-2">
                      <span
                        className={`mt-[5px] w-4 h-4 rounded-[4px] border flex items-center justify-center shrink-0 ${
                          item.checked
                            ? 'bg-zinc-900 border-zinc-900 text-white'
                            : 'border-zinc-300 text-transparent'
                        }`}
                      >
                        <Check className="w-3 h-3" strokeWidth={2.25} />
                      </span>
                      <span className={item.checked ? 'text-zinc-400 line-through' : ''}>
                        {renderInline(item.text, `${key}-item-${itemIndex}`)}
                      </span>
                    </span>
                  ) : (
                    renderInline(item.text, `${key}-item-${itemIndex}`)
                  )}
                </li>
              ))}
            </ListTag>
          );
        }

        if (block.type === 'code') {
          return (
            <pre
              key={key}
              className="my-3 p-3 rounded-lg bg-zinc-50 border border-zinc-200/80 overflow-x-auto text-xs leading-relaxed"
            >
              <code className="font-mono text-zinc-800 whitespace-pre">{block.code}</code>
            </pre>
          );
        }

        if (block.type === 'callout') {
          const meta = getCalloutMeta(block.kind);
          return (
            <div
              key={key}
              className={`my-3 rounded-lg border px-3.5 py-2.5 ${CALLOUT_TONES[meta.tone]}`}
            >
              <div className="flex items-center gap-1.5 text-xs font-semibold">
                {meta.icon}
                <span>{block.title || meta.label}</span>
              </div>
              {block.lines.some((line) => line.trim()) && (
                <div className="mt-1.5 text-zinc-700 [&>*:first-child]:mt-0 [&>*:last-child]:mb-0">
                  <MarkdownView content={block.lines.join('\n')} className="leading-6" />
                </div>
              )}
            </div>
          );
        }

        if (block.type === 'quote') {
          return (
            <blockquote key={key} className="my-2 pl-3 border-l-2 border-zinc-300 text-zinc-500">
              {renderParagraphLines(block.lines, key)}
            </blockquote>
          );
        }

        if (block.type === 'hr') {
          return <hr key={key} className="my-4 border-zinc-200" />;
        }

        if (block.type === 'table') {
          return (
            <div key={key} className="my-3 overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-zinc-200">
                    {block.headers.map((header, idx) => (
                      <th
                        key={`${key}-head-${idx}`}
                        className="py-1.5 pr-3 font-semibold text-zinc-800"
                        style={{ textAlign: block.aligns[idx] || 'left' }}
                      >
                        {renderInline(header, `${key}-head-${idx}`)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {block.rows.map((row, rowIndex) => (
                    <tr key={`${key}-row-${rowIndex}`} className="border-b border-zinc-100 last:border-0">
                      {block.headers.map((_, cellIndex) => (
                        <td
                          key={`${key}-cell-${rowIndex}-${cellIndex}`}
                          className="py-1.5 pr-3 align-top"
                          style={{ textAlign: block.aligns[cellIndex] || 'left' }}
                        >
                          {renderInline(row[cellIndex] || '', `${key}-cell-${rowIndex}-${cellIndex}`)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }

        return null;
      })}
    </div>
  );
};
