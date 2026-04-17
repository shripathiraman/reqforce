import { cn } from '@/utils/cn';

interface PasswordStrengthMeterProps {
  password: string;
}

function getStrength(password: string): {
  score: 0 | 1 | 2 | 3 | 4;
  label: string;
  color: string;
} {
  if (!password) return { score: 0, label: '', color: '' };

  let score = 0;
  if (password.length >= 8) score++;
  if (password.length >= 12) score++;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score++;
  if (/[0-9]/.test(password)) score++;
  if (/[^A-Za-z0-9]/.test(password)) score++;

  const clamped = Math.min(4, score) as 0 | 1 | 2 | 3 | 4;
  const labels = ['', 'Weak', 'Fair', 'Good', 'Strong'];
  const colors = ['', 'bg-red-500', 'bg-orange-400', 'bg-yellow-400', 'bg-green-500'];

  return { score: clamped, label: labels[clamped], color: colors[clamped] };
}

export function PasswordStrengthMeter({ password }: PasswordStrengthMeterProps) {
  const { score, label, color } = getStrength(password);
  if (!password) return null;

  return (
    <div className="mt-2 space-y-1.5">
      {/* 4-bar strength indicator */}
      <div className="flex gap-1">
        {([1, 2, 3, 4] as const).map((bar) => (
          <div
            key={bar}
            className={cn(
              'h-1 flex-1 rounded-full transition-all duration-300',
              score >= bar ? color : 'bg-slate-200 dark:bg-slate-700',
            )}
          />
        ))}
      </div>
      {/* Label */}
      <p
        className={cn(
          'text-xs font-medium transition-colors',
          score === 1 && 'text-red-500',
          score === 2 && 'text-orange-400',
          score === 3 && 'text-yellow-500',
          score === 4 && 'text-green-500',
        )}
      >
        {label}
        {score < 3 && password.length > 0 && (
          <span className="text-muted-foreground font-normal ml-1">
            — try adding numbers, symbols or uppercase letters
          </span>
        )}
      </p>
    </div>
  );
}
