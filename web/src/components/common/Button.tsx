import { forwardRef, ButtonHTMLAttributes, ReactNode } from 'react';
import { LucideIcon } from 'lucide-react';

export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost' | 'frappe';

type NativeButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'>;

export interface ButtonProps extends NativeButtonProps {
  children?: ReactNode;
  variant?: ButtonVariant;
  icon?: LucideIcon;
}

const VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-gray-900 text-white hover:bg-gray-800 focus:ring-gray-900 shadow-sm border border-transparent',
  secondary: 'bg-white text-gray-700 border border-gray-300 hover:bg-gray-50 focus:ring-gray-500 shadow-sm',
  danger: 'bg-red-600 text-white hover:bg-red-700 focus:ring-red-600 shadow-sm border border-transparent',
  ghost: 'text-gray-600 hover:text-gray-900 hover:bg-gray-100 border border-transparent',
  frappe: 'bg-indigo-600 text-white hover:bg-indigo-700 shadow-sm border border-transparent',
};

const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { children, variant = 'primary', icon: Icon, className = '', disabled, ...props },
  ref
) {
  const baseStyle =
    'inline-flex items-center justify-center gap-2 px-3 py-1.5 text-sm font-medium rounded-md transition-all focus:outline-none focus:ring-2 focus:ring-offset-1 disabled:opacity-50 disabled:cursor-not-allowed';

  return (
    <button
      ref={ref}
      disabled={disabled}
      className={`${baseStyle} ${VARIANTS[variant]} ${className}`}
      {...props}
    >
      {Icon && <Icon size={16} className={children ? '-ml-0.5' : ''} />}
      {children}
    </button>
  );
});

export default Button;
