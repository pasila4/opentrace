import { Moon, Sun } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTheme } from '@/hooks/useTheme'
import { otherTheme } from '@/lib/theme'

/** Switches between the light and dark themes. The button shows the theme it switches to. */
export function ThemeToggle() {
  const { theme, toggleTheme } = useTheme()
  const label = `Switch to ${otherTheme(theme)} theme`
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant="ghost" size="icon" className="h-8 w-8" onClick={toggleTheme} aria-label={label}>
          {theme === 'dark' ? <Sun aria-hidden /> : <Moon aria-hidden />}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}
