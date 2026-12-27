import React from 'react';

function renderInline(line: string, keyPrefix: string): React.ReactNode[] {
  // Safe React tokenization for **bold** and `code` with zero HTML injection
  const tokens = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return tokens.map((tok, i) => {
    if (tok.startsWith('**') && tok.endsWith('**') && tok.length > 4) {
      return (
        <strong key={`${keyPrefix}-${i}`} className="font-semibold text-ink">
          {tok.slice(2, -2)}
        </strong>
      );
    }
    if (tok.startsWith('`') && tok.endsWith('`') && tok.length > 2) {
      return (
        <code
          key={`${keyPrefix}-${i}`}
          className="font-mono text-[12px] bg-surface-muted px-1 py-0.5 rounded text-ink"
        >
          {tok.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={`${keyPrefix}-${i}`}>{tok}</React.Fragment>;
  });
}

export const SafeText: React.FC<{ text: string; className?: string }> = ({ text, className = '' }) => {
  const lines = text.split('\n');
  const elements: React.ReactNode[] = [];
  let listItems: string[] = [];

  const flushList = (keyBase: number) => {
    if (listItems.length === 0) return;
    elements.push(
      <ul key={`ul-${keyBase}`} className="list-disc pl-5 space-y-1 my-1.5">
        {listItems.map((item, idx) => (
          <li key={`li-${keyBase}-${idx}`}>{renderInline(item, `li-${keyBase}-${idx}`)}</li>
        ))}
      </ul>
    );
    listItems = [];
  };

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trimEnd();
    const bulletMatch = line.match(/^\s*[-*•]\s+(.*)$/);
    if (bulletMatch) {
      listItems.push(bulletMatch[1]);
      return;
    }
    flushList(idx);
    if (!line.trim()) {
      elements.push(<div key={`sp-${idx}`} className="h-2" />);
      return;
    }
    const headingMatch = line.match(/^#{1,3}\s+(.*)$/);
    if (headingMatch) {
      elements.push(
        <p key={`h-${idx}`} className="font-semibold text-ink mt-2 mb-1">
          {renderInline(headingMatch[1], `h-${idx}`)}
        </p>
      );
      return;
    }
    elements.push(
      <p key={`p-${idx}`} className="leading-relaxed">
        {renderInline(line, `p-${idx}`)}
      </p>
    );
  });
  flushList(lines.length);

  return <div className={`text-[14px] text-ink space-y-0.5 ${className}`}>{elements}</div>;
};
