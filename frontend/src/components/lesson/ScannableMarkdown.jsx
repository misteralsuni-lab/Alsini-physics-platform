import React, { memo, useMemo } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import {
  sanitizeMarkdownHref,
  isExternalHttpHref,
  resolveShiftedHeadingTag,
} from '../../lib/markdownHelpers';

const REMARK_PLUGINS = [remarkMath];
const REHYPE_PLUGINS = [rehypeKatex];

const VARIANT_CLASSES = {
  lesson: 'eduvle-markdown--lesson',
  tutor: 'eduvle-markdown--tutor',
};

function createHeadingRenderer(level, headingOffset) {
  const tag = resolveShiftedHeadingTag(level, headingOffset);
  const visualClass = `eduvle-md-h${level}`;
  return function MarkdownHeading({ children }) {
    return React.createElement(tag, { className: visualClass }, children);
  };
}

/**
 * Shared, XSS-safe Markdown + KaTeX renderer for EDUVLE's Lesson Studio & AI Tutor.
 *
 * Replaces raw `prose` classes (which are a no-op without `@tailwindcss/typography`)
 * with semantic lists, JetBrains Mono numbered step badges, `#00D4AA` bullet markers,
 * `#FFFFFF` bold key physics terms over `#C8CDD5` body copy, `#FF6B35` examiner
 * alert blockquotes, safe URL allow-listing, and overflow-safe stacked KaTeX math.
 */
const ScannableMarkdown = memo(function ScannableMarkdown({
  children,
  variant = 'lesson',
  inline = false,
  headingOffset = 0,
  className = '',
}) {
  const components = useMemo(() => {
    return {
      h1: createHeadingRenderer(1, headingOffset),
      h2: createHeadingRenderer(2, headingOffset),
      h3: createHeadingRenderer(3, headingOffset),
      h4: createHeadingRenderer(4, headingOffset),
      h5: createHeadingRenderer(5, headingOffset),
      h6: createHeadingRenderer(6, headingOffset),
      p: ({ children: pChildren }) =>
        inline ? <span>{pChildren}</span> : <p className="eduvle-md-p">{pChildren}</p>,
      ul: ({ children: ulChildren }) => (
        <ul role="list" className="eduvle-md-ul">
          {ulChildren}
        </ul>
      ),
      ol: ({ children: olChildren }) => (
        <ol role="list" className="eduvle-md-ol">
          {olChildren}
        </ol>
      ),
      li: ({ children: liChildren }) => <li className="eduvle-md-li">{liChildren}</li>,
      strong: ({ children: strongChildren }) => (
        <strong className="eduvle-md-strong">{strongChildren}</strong>
      ),
      em: ({ children: emChildren }) => <em className="eduvle-md-em">{emChildren}</em>,
      blockquote: ({ children: quoteChildren }) => (
        <blockquote className="eduvle-md-blockquote">{quoteChildren}</blockquote>
      ),
      a: ({ href, children: linkChildren }) => {
        const safeHref = sanitizeMarkdownHref(href);
        if (!safeHref) {
          return <span>{linkChildren}</span>;
        }
        const external = isExternalHttpHref(safeHref);
        return (
          <a
            href={safeHref}
            className="eduvle-md-link"
            target={external ? '_blank' : undefined}
            rel={external ? 'noopener noreferrer' : undefined}
          >
            {linkChildren}
          </a>
        );
      },
      code: ({ className: codeClassName, children: codeChildren }) => (
        <code className={['eduvle-md-code', codeClassName].filter(Boolean).join(' ')}>
          {codeChildren}
        </code>
      ),
      pre: ({ children: preChildren }) => <pre className="eduvle-md-pre">{preChildren}</pre>,
      hr: () => <hr className="eduvle-md-hr" />,
      table: ({ children: tableChildren }) => (
        <div
          tabIndex={0}
          role="region"
          aria-label="Reference table"
          className="eduvle-table-wrapper"
        >
          <table className="eduvle-md-table">{tableChildren}</table>
        </div>
      ),
      thead: ({ children: theadChildren }) => (
        <thead className="eduvle-md-thead">{theadChildren}</thead>
      ),
      tbody: ({ children: tbodyChildren }) => (
        <tbody className="eduvle-md-tbody">{tbodyChildren}</tbody>
      ),
      tr: ({ children: trChildren }) => <tr className="eduvle-md-tr">{trChildren}</tr>,
      th: ({ scope, children: thChildren }) => (
        <th scope={scope || 'col'} className="eduvle-md-th">
          {thChildren}
        </th>
      ),
      td: ({ children: tdChildren }) => <td className="eduvle-md-td">{tdChildren}</td>,
    };
  }, [headingOffset, inline]);

  const content = typeof children === 'string' ? children : '';
  if (!content) return null;

  const variantClass = VARIANT_CLASSES[variant] || VARIANT_CLASSES.lesson;
  const wrapperClass = [
    'eduvle-markdown',
    variantClass,
    inline ? 'eduvle-markdown--inline' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  if (inline) {
    return (
      <span className={wrapperClass}>
        <ReactMarkdown
          remarkPlugins={REMARK_PLUGINS}
          rehypePlugins={REHYPE_PLUGINS}
          components={components}
        >
          {content}
        </ReactMarkdown>
      </span>
    );
  }

  return (
    <div className={wrapperClass}>
      <ReactMarkdown
        remarkPlugins={REMARK_PLUGINS}
        rehypePlugins={REHYPE_PLUGINS}
        components={components}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
});

export default ScannableMarkdown;
