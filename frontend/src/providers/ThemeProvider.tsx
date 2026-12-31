import React, { createContext, useContext, useLayoutEffect, useState } from "react"
import { useFeatureFlag } from "@/hooks/useFeatureFlags"
import { useMediaQuery } from "@/hooks/useMediaQuery"

type Theme = "dark" | "light" | "system"

type ThemeProviderProps = {
  children: React.ReactNode
  /** public/theme-init.js reads the same key and default */
  storageKey?: string
}

type ThemeProviderState = {
  /** What the person chose. It is kept while dark mode is switched off. */
  theme: Theme
  /** What the page shows */
  activeTheme: "dark" | "light"
  /** False while the `dark_mode` flag is off: offer no theme controls then */
  canChooseTheme: boolean
  setTheme: (theme: Theme) => void
}

const ThemeContext = createContext<ThemeProviderState>({
  theme: "light",
  activeTheme: "light",
  canChooseTheme: false,
  setTheme: () => null,
})

export function ThemeProvider({ children, storageKey = "ui-theme" }: ThemeProviderProps) {
  const [theme, setTheme] = useState<Theme>(
    () => (localStorage.getItem(storageKey) as Theme) || "light"
  )
  const canChooseTheme = useFeatureFlag("dark_mode")
  const systemIsDark = useMediaQuery("(prefers-color-scheme: dark)")
  const chosen = theme === "system" ? (systemIsDark ? "dark" : "light") : theme
  const activeTheme = canChooseTheme ? chosen : "light"

  useLayoutEffect(() => {
    const root = window.document.documentElement
    root.classList.remove("light", "dark")
    root.classList.add(activeTheme)
  }, [activeTheme])

  const value = {
    theme,
    activeTheme,
    canChooseTheme,
    setTheme: (theme: Theme) => {
      localStorage.setItem(storageKey, theme)
      setTheme(theme)
    },
  }

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export const useTheme = () => useContext(ThemeContext)
