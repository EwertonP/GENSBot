import React from 'react';
import { cn } from '@/lib/utils';

const PADDING = {
  none: 'p-0',
  sm: 'p-4',
  md: 'p-5',
  lg: 'p-6',
} as const;

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  padding?: keyof typeof PADDING;
  /** Hover-lift (leve elevação + sombra mais forte) — só pra cards clicáveis
   * de verdade (ex: item de board, item de lista). Não é o padrão porque um
   * card estático "levantando" ao passar o mouse sugere clicabilidade que
   * não existe (anti-padrão de affordance). */
  interactive?: boolean;
}

export const Card = React.forwardRef<HTMLDivElement, CardProps>(
  ({ className, padding = 'md', interactive, ...props }, ref) => (
    <div
      ref={ref}
      className={cn(
        'min-w-0 max-w-full bg-card border border-border shadow-2xs transition-[border-color,box-shadow,transform] duration-150',
        interactive && 'cursor-pointer hover:border-border-strong hover:shadow-sm hover:-translate-y-0.5 active:translate-y-0',
        padding === 'md' || padding === 'lg' ? 'rounded-3xl' : 'rounded-2xl',
        PADDING[padding],
        className
      )}
      {...props}
    />
  )
);
Card.displayName = 'Card';
