import { CircleUser, LogOut, Monitor, Moon, Sun } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/providers/AuthProvider';
import { useFeatureFlag } from '@/providers/FeatureFlagsProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

const THEMES = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'system', label: 'System', icon: Monitor },
] as const;

const ITEM = 'gap-2.5 py-2';

export function UserMenu() {
  const { user, logout } = useAuth();
  const { theme, setTheme } = useTheme();
  const isDarkModeEnabled = useFeatureFlag('dark_mode');
  const navigate = useNavigate();

  const initials =
    (user?.firstName?.charAt(0) ?? '') + (user?.lastName?.charAt(0) ?? '') || 'U';
  const displayName = `${user?.firstName ?? ''} ${user?.lastName ?? ''}`.trim() || 'User';

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          className="shrink-0 rounded-full transition-opacity hover:opacity-85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          aria-label={`Account menu, ${displayName}, ${initials}`}
        >
          <Avatar className="h-8 w-8" aria-hidden="true">
            <AvatarFallback className="bg-primary text-xs font-semibold text-primary-foreground">
              {initials}
            </AvatarFallback>
          </Avatar>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={8} className="w-[270px] p-2">
        <DropdownMenuLabel className="flex items-center gap-2.5 pb-3 font-normal">
          <Avatar className="h-10 w-10" aria-hidden="true">
            <AvatarFallback className="bg-primary text-sm font-semibold text-primary-foreground">
              {initials}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <p className="truncate font-semibold">{displayName}</p>
            <p className="truncate text-[13px] text-muted-foreground">{user?.email}</p>
          </div>
        </DropdownMenuLabel>
        {isDarkModeEnabled && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuLabel
              id="account-menu-theme"
              className="text-xs font-normal text-muted-foreground"
            >
              Theme
            </DropdownMenuLabel>
            <DropdownMenuRadioGroup
              aria-labelledby="account-menu-theme"
              value={theme}
              onValueChange={(value) => setTheme(value as typeof theme)}
            >
              {THEMES.map(({ value, label, icon: Icon }) => (
                <DropdownMenuRadioItem key={value} value={value} className={ITEM}>
                  <Icon aria-hidden="true" />
                  {label}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem className={ITEM} onClick={() => navigate('/profile')}>
          <CircleUser aria-hidden="true" />
          Profile and settings
        </DropdownMenuItem>
        <DropdownMenuItem className={ITEM} onClick={() => logout()}>
          <LogOut aria-hidden="true" />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
