import { clsx } from 'clsx';

const Card = ({ 
  children, 
  title, 
  subtitle,
  actions,
  className,
  padding = true,
  ...props 
}) => {
  return (
    <div 
      className={clsx(
        'bg-white dark:bg-gray-800 rounded-lg shadow-sm border border-gray-200 dark:border-gray-700 text-gray-900 dark:text-gray-100',
        className
      )}
      {...props}
    >
      {(title || actions) && (
        <div className="px-6 py-4 border-b border-gray-200 dark:border-gray-700 flex items-center justify-between">
          <div>
            {title && (
              <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">{title}</h3>
            )}
            {subtitle && (
              <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">{subtitle}</p>
            )}
          </div>
          {actions && (
            <div className="flex items-center gap-2">
              {actions}
            </div>
          )}
        </div>
      )}
      <div className={clsx(padding && 'p-6')}>
        {children}
      </div>
    </div>
  );
};

export default Card;
