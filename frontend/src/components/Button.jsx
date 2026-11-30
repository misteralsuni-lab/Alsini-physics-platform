import React from 'react';
import { Link } from 'react-router-dom';

const VARIANT_CLASSES = {
  primary:
    'bg-[#00D4AA] text-[#050505] border border-[#00D4AA] hover:bg-[#00E5B8] hover:border-[#00E5B8] font-semibold',
  cyan:
    'bg-[#00D4AA] text-[#050505] border border-[#00D4AA] hover:bg-[#00E5B8] hover:border-[#00E5B8] font-semibold',
  secondary:
    'bg-[#0D0D0D] text-[#F5F5F5] border border-[#1F1F1F] hover:bg-[#141414] hover:border-[#00D4AA]/45 font-medium',
  outline:
    'bg-transparent text-[#F5F5F5] border border-[#1F1F1F] hover:bg-[#141414] hover:border-[#00D4AA]/45 hover:text-[#00D4AA] font-medium',
  orange:
    'bg-[#FF6B35]/15 text-[#FF6B35] border border-[#FF6B35]/40 hover:bg-[#FF6B35]/25 font-medium',
  accent:
    'bg-[#6C5CE7] text-[#F5F5F5] border border-[#6C5CE7] hover:bg-[#7C6EF0] font-semibold',
};

export default function Button({
  children,
  className = '',
  variant = 'primary',
  onClick,
  to,
  href,
  target,
  rel,
  type = 'button',
  ...rest
}) {
  const baseClasses =
    'inline-flex items-center justify-center gap-2 min-h-[40px] px-5 py-2.5 rounded-md font-display text-sm tracking-tight transition-colors duration-150 ease-out cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#00D4AA] focus-visible:outline-offset-2 disabled:opacity-50 disabled:cursor-not-allowed';

  const variantClass = VARIANT_CLASSES[variant] || VARIANT_CLASSES.primary;
  const combinedClasses = `${baseClasses} ${variantClass} ${className}`.trim();

  // Security: prevent reverse tabnabbing on external links
  let finalRel = rel;
  if (target === '_blank') {
    const tokens = new Set((rel || '').split(/\s+/).filter(Boolean));
    tokens.add('noopener');
    tokens.add('noreferrer');
    finalRel = Array.from(tokens).join(' ');
  }

  if (to) {
    return (
      <Link to={to} onClick={onClick} className={combinedClasses} {...rest}>
        {children}
      </Link>
    );
  }

  if (href) {
    return (
      <a
        href={href}
        target={target}
        rel={finalRel}
        onClick={onClick}
        className={combinedClasses}
        {...rest}
      >
        {children}
      </a>
    );
  }

  return (
    <button
      type={type}
      onClick={onClick}
      className={combinedClasses}
      {...rest}
    >
      {children}
    </button>
  );
}
