import { useState, useEffect } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { Eye, EyeOff, Lock, Loader2, AlertCircle, CheckCircle2, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../providers/AuthProvider';
import { AuthLayout } from '@/components/auth/AuthLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { authService } from '@/services/auth.service';
import type { AuthResponse, User as AppUser } from '@/types/user.types';
import { getErrorMessage } from '@/utils/http';
import { cn } from '@/utils/cn';

export function ChangePasswordPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const state = location.state as { userId?: string; email?: string; changePasswordToken?: string } | null;
  const userId = state?.userId;
  const email = state?.email;
  const changePasswordToken = state?.changePasswordToken;

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errors, setErrors] = useState<{
    currentPassword?: string;
    newPassword?: string;
    confirmPassword?: string;
    general?: string;
  }>({});

  // If user navigates here directly without state, send to login
  useEffect(() => {
    if (!changePasswordToken) {
      navigate('/login', { replace: true });
    }
  }, [changePasswordToken, navigate]);

  const validate = () => {
    const newErrors: typeof errors = {};
    if (!currentPassword) newErrors.currentPassword = 'Current password is required';
    if (!newPassword) newErrors.newPassword = 'New password is required';
    else if (newPassword.length < 8) newErrors.newPassword = 'Password must be at least 8 characters';
    else if (newPassword === currentPassword) newErrors.newPassword = 'New password must be different from current';
    if (!confirmPassword) newErrors.confirmPassword = 'Please confirm your new password';
    else if (confirmPassword !== newPassword) newErrors.confirmPassword = 'Passwords do not match';
    return newErrors;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validationErrors = validate();
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }
    setErrors({});
    setIsLoading(true);

    try {
      const response: AuthResponse = await authService.changePassword({
        changePasswordToken: changePasswordToken!,
        currentPassword,
        newPassword,
      });

      if (response.accessToken && response.user) {
        const splitName = (name?: string) => {
          const safeName = (name ?? '').trim();
          const [firstName, ...rest] = safeName.split(/\s+/);
          return { firstName: firstName ?? 'User', lastName: rest.join(' ') };
        };
        const parsedName = splitName(response.user.name);
        login(response.accessToken, {
          id: response.user.id,
          email: response.user.email,
          firstName: parsedName.firstName,
          lastName: parsedName.lastName,
          role: response.user.role,
        } as AppUser, response.refreshToken);
        navigate('/dashboard', { replace: true });
      }
    } catch (error: unknown) {
      setErrors({ general: getErrorMessage(error, 'Failed to change password. Please try again.') });
    } finally {
      setIsLoading(false);
    }
  };

  if (!changePasswordToken) return null;

  return (
    <AuthLayout>
      <div className="space-y-6">
        <div className="flex items-start gap-3">
          <div className="p-2 bg-amber-100 dark:bg-amber-900/40 rounded-full mt-0.5">
            <ShieldCheck className="h-5 w-5 text-amber-600 dark:text-amber-400" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
              Set a new password
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Your account requires a password change before you can continue.
              {email && (
                <span className="block mt-0.5 font-medium text-slate-700 dark:text-slate-300">{email}</span>
              )}
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* General error */}
          {errors.general && (
            <div className="flex items-center gap-2 rounded-lg border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/50 px-3 py-2.5">
              <AlertCircle className="h-4 w-4 text-red-600 dark:text-red-400 shrink-0" />
              <p className="text-sm text-red-600 dark:text-red-400">{errors.general}</p>
            </div>
          )}

          {/* Current (temp) password */}
          <div className="space-y-2">
            <Label htmlFor="currentPassword">Temporary Password</Label>
            <div className="relative">
              <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                id="currentPassword"
                type={showCurrent ? 'text' : 'password'}
                value={currentPassword}
                onChange={(e) => {
                  setCurrentPassword(e.target.value);
                  if (errors.currentPassword) setErrors((p) => ({ ...p, currentPassword: undefined }));
                }}
                placeholder="Enter your temporary password"
                className={cn('pl-10 pr-10', errors.currentPassword && 'border-red-300 dark:border-red-700')}
                autoComplete="current-password"
              />
              <button
                type="button"
                onClick={() => setShowCurrent(!showCurrent)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-slate-900 dark:hover:text-white"
                tabIndex={-1}
              >
                {showCurrent ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {errors.currentPassword && (
              <p className="text-xs text-red-600 dark:text-red-400 flex items-center gap-1">
                <AlertCircle className="h-3 w-3" />{errors.currentPassword}
              </p>
            )}
          </div>

          {/* New password */}
          <div className="space-y-2">
            <Label htmlFor="newPassword">New Password</Label>
            <div className="relative">
              <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                id="newPassword"
                type={showNew ? 'text' : 'password'}
                value={newPassword}
                onChange={(e) => {
                  setNewPassword(e.target.value);
                  if (errors.newPassword) setErrors((p) => ({ ...p, newPassword: undefined }));
                }}
                placeholder="At least 8 characters"
                className={cn('pl-10 pr-10', errors.newPassword && 'border-red-300 dark:border-red-700')}
                autoComplete="new-password"
              />
              <button
                type="button"
                onClick={() => setShowNew(!showNew)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-slate-900 dark:hover:text-white"
                tabIndex={-1}
              >
                {showNew ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {errors.newPassword && (
              <p className="text-xs text-red-600 dark:text-red-400 flex items-center gap-1">
                <AlertCircle className="h-3 w-3" />{errors.newPassword}
              </p>
            )}
            {newPassword && !errors.newPassword && newPassword.length >= 8 && (
              <p className="text-xs text-green-600 dark:text-green-400 flex items-center gap-1">
                <CheckCircle2 className="h-3 w-3" />Password length OK
              </p>
            )}
          </div>

          {/* Confirm new password */}
          <div className="space-y-2">
            <Label htmlFor="confirmPassword">Confirm New Password</Label>
            <div className="relative">
              <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                id="confirmPassword"
                type={showConfirm ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  if (errors.confirmPassword) setErrors((p) => ({ ...p, confirmPassword: undefined }));
                }}
                placeholder="Repeat your new password"
                className={cn('pl-10 pr-10', errors.confirmPassword && 'border-red-300 dark:border-red-700')}
                autoComplete="new-password"
              />
              <button
                type="button"
                onClick={() => setShowConfirm(!showConfirm)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-slate-900 dark:hover:text-white"
                tabIndex={-1}
              >
                {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {errors.confirmPassword && (
              <p className="text-xs text-red-600 dark:text-red-400 flex items-center gap-1">
                <AlertCircle className="h-3 w-3" />{errors.confirmPassword}
              </p>
            )}
            {confirmPassword && confirmPassword === newPassword && !errors.confirmPassword && (
              <p className="text-xs text-green-600 dark:text-green-400 flex items-center gap-1">
                <CheckCircle2 className="h-3 w-3" />Passwords match
              </p>
            )}
          </div>

          <Button
            type="submit"
            className="w-full"
            disabled={isLoading}
          >
            {isLoading ? (
              <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Saving…</>
            ) : (
              'Set New Password & Continue'
            )}
          </Button>
        </form>

        <p className="text-center text-sm text-muted-foreground">
          <Link to="/login" className="hover:text-slate-900 dark:hover:text-white underline underline-offset-4">
            Back to login
          </Link>
        </p>
      </div>
    </AuthLayout>
  );
}
