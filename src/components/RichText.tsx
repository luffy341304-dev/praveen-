import React from 'react';

function renderInline(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-slate-900 dark:text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className="px-1.5 py-0.5 rounded bg-blue-50 dark:bg-blue-950/60 text-blue-800 dark:text-blue-200 font-mono text-[0.9em]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export const RichText: React.FC<{ content: string; className?: string }> = ({
  content,
  className = '',
}) => {
  const lines = content.split('\n');
  const blocks: React.ReactNode[] = [];
  let listItems: string[] = [];
  let orderedItems: string[] = [];

  const flushLists = (keyPrefix: string) => {
    if (listItems.length > 0) {
      blocks.push(
        <ul key={`${keyPrefix}-ul`} className="list-disc pl-5 space-y-1.5 my-2">
          {listItems.map((item, i) => (
            <li key={i} className="leading-relaxed">
              {renderInline(item)}
            </li>
          ))}
        </ul>
      );
      listItems = [];
    }
    if (orderedItems.length > 0) {
      blocks.push(
        <ol key={`${keyPrefix}-ol`} className="list-decimal pl-5 space-y-1.5 my-2">
          {orderedItems.map((item, i) => (
            <li key={i} className="leading-relaxed">
              {renderInline(item)}
            </li>
          ))}
        </ol>
      );
      orderedItems = [];
    }
  };

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trim();
    if (!line) {
      flushLists(`b-${idx}`);
      return;
    }

    if (line === '---' || line === '***') {
      flushLists(`hr-${idx}`);
      blocks.push(
        <hr key={`hr-${idx}`} className="my-3 border-slate-200 dark:border-slate-700/70" />
      );
      return;
    }

    if (line.startsWith('### ')) {
      flushLists(`h3-${idx}`);
      blocks.push(
        <h4
          key={`h3-${idx}`}
          className="text-[15px] font-semibold text-indigo-700 dark:text-indigo-300 mt-3 mb-1"
        >
          {renderInline(line.slice(4))}
        </h4>
      );
      return;
    }

    if (line.startsWith('## ')) {
      flushLists(`h2-${idx}`);
      blocks.push(
        <h3
          key={`h2-${idx}`}
          className="text-base font-bold text-slate-900 dark:text-white mt-4 mb-1.5 pb-1 border-b border-slate-200/80 dark:border-slate-700/70"
        >
          {renderInline(line.slice(3))}
        </h3>
      );
      return;
    }

    if (line.startsWith('# ')) {
      flushLists(`h1-${idx}`);
      blocks.push(
        <h2
          key={`h1-${idx}`}
          className="text-lg font-bold text-slate-900 dark:text-white mt-4 mb-2"
        >
          {renderInline(line.slice(2))}
        </h2>
      );
      return;
    }

    const bulletMatch = line.match(/^[-*•]\s+(.*)$/);
    if (bulletMatch) {
      if (orderedItems.length > 0) flushLists(`sw-${idx}`);
      listItems.push(bulletMatch[1]);
      return;
    }

    const ordMatch = line.match(/^\d+[.)]\s+(.*)$/);
    if (ordMatch) {
      if (listItems.length > 0) flushLists(`sw-${idx}`);
      orderedItems.push(ordMatch[1]);
      return;
    }

    flushLists(`p-${idx}`);
    blocks.push(
      <p key={`p-${idx}`} className="my-1.5 leading-relaxed">
        {renderInline(line)}
      </p>
    );
  });

  flushLists('end');

  return (
    <div className={`text-[15px] text-slate-800 dark:text-slate-200 space-y-0.5 ${className}`}>
      {blocks}
    </div>
  );
};
