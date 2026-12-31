import { CircleUser, LogOut, Monitor, Moon, Sun } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/providers/AuthProvider';
import { useMediaQuery } from '@/hooks/useMediaQuery';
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
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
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
  const { theme, setTheme, canChooseTheme } = useTheme();
  const isPhone = useMediaQuery('(max-width: 639px)');
  const current = THEMES.find(({ value }) => value === theme) ?? THEMES[0];
  const CurrentIcon = current.icon;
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
        {canChooseTheme && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuSub>
              <DropdownMenuSubTrigger className={`group ${ITEM}`}>
                <CurrentIcon aria-hidden="true" />
                Theme{' '}
                <span className="ml-auto text-[13px] text-muted-foreground group-focus:text-accent-foreground group-data-[state=open]:text-accent-foreground">{current.label}</span>
              </DropdownMenuSubTrigger>
              {/* A phone has no room beside the menu, so there the choices open below "Theme". */}
              <DropdownMenuSubContent
                className="w-40"
                sideOffset={isPhone ? -200 : 4}
                alignOffset={isPhone ? 40 : -4}
              >
                <DropdownMenuRadioGroup
                  aria-label="Theme"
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
              </DropdownMenuSubContent>
            </DropdownMenuSub>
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
