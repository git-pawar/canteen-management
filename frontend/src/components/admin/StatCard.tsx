import React from 'react';
import clsx from 'clsx';

interface Props {
  label:     string;
  value:     string | number;
  icon:      React.ReactNode;
  color:     'blue' | 'green' | 'purple' | 'orange' | 'red';
  loading?:  boolean;
  sub?:      string;
}

const BG: Record<string, string> = {
  blue:   'bg-blue-50 dark:bg-blue-900/20',
  green:  'bg-green-50 dark:bg-green-900/20',
  purple: 'bg-purple-50 dark:bg-purple-900/20',
  orange: 'bg-orange-50 dark:bg-orange-900/20',
  red:    'bg-red-50 dark:bg-red-900/20',
};
const ICON_BG: Record<string, string> = {
  blue:   'bg-blue-100 text-blue-600 dark:bg-blue-800 dark:text-blue-300',
  green:  'bg-green-100 text-green-600 dark:bg-green-800 dark:text-green-300',
  purple: 'bg-purple-100 text-purple-600 dark:bg-purple-800 dark:text-purple-300',
  orange: 'bg-orange-100 text-orange-600 dark:bg-orange-800 dark:text-orange-300',
  red:    'bg-red-100 text-red-600 dark:bg-red-800 dark:text-red-300',
};
const TEXT: Record<string, string> = {
  blue:   'text-blue-700 dark:text-blue-300',
  green:  'text-green-700 dark:text-green-300',
  purple: 'text-purple-700 dark:text-purple-300',
  orange: 'text-orange-700 dark:text-orange-300',
  red:    'text-red-700 dark:text-red-300',
};

export default function StatCard({ label, value, icon, color, loading, sub }: Props) {
  return (
    <div className={clsx('rounded-2xl p-5 flex items-center gap-4', BG[color])}>
      <div className={clsx('w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0', ICON_BG[color])}>
        {icon}
      </div>
      <div className="min-w-0">
        <p className="text-sm text-gray-500 dark:text-gray-400 truncate">{label}</p>
        {loading ? (
          <div className="h-7 w-24 bg-gray-200 dark:bg-gray-700 rounded animate-pulse mt-1" />
        ) : (
          <p className={clsx('text-2xl font-bold truncate', TEXT[color])}>{value}</p>
        )}
        {sub && !loading && <p className="text-xs text-gray-400 mt-0.5">{sub}</p>}
      </div>
    </div>
  );
}
