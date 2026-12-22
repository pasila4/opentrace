// @vitest-environment jsdom
import '@/test/dom'

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { TooltipProvider } from '@/components/ui/tooltip'
import { UpscaleToggle } from '@/components/UpscaleToggle'

function show(available: boolean, onCheckedChange = vi.fn()) {
  render(
    <TooltipProvider delayDuration={0}>
      <UpscaleToggle checked={false} available={available} onCheckedChange={onCheckedChange} />
    </TooltipProvider>,
  )
  return { user: userEvent.setup(), onCheckedChange }
}

describe('2x upscale control', () => {
  it('has a help label like the other controls, which explains the setting', async () => {
    const { user } = show(true)

    await user.tab()

    expect(document.activeElement).toBe(screen.getByRole('button', { name: /^2x upscale/ }))
    expect((await screen.findByRole('tooltip')).textContent).toMatch(/twice its size before tracing/)
  })

  it('switches the upscale on', async () => {
    const { user, onCheckedChange } = show(true)

    await user.click(screen.getByRole('switch', { name: '2x upscale' }))

    expect(onCheckedChange).toHaveBeenCalledWith(true)
  })

  it('says why the switch is unavailable for a large image', async () => {
    const { user } = show(false)

    expect(screen.getByRole('switch', { name: '2x upscale' })).toHaveProperty('disabled', true)
    await user.tab()

    expect((await screen.findByRole('tooltip')).textContent).toMatch(/Not available: this image is over 2048 px/)
  })
})
