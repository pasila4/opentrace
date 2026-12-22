// @vitest-environment jsdom
import '@/test/dom'

import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ExportBar } from '@/components/ExportBar'
import { TooltipProvider } from '@/components/ui/tooltip'

const native = vi.hoisted(() => ({ save: vi.fn(), invoke: vi.fn(), writeText: vi.fn() }))
vi.mock('@tauri-apps/api/core', () => ({ invoke: native.invoke }))
vi.mock('@tauri-apps/plugin-dialog', () => ({ save: native.save }))
vi.mock('@tauri-apps/plugin-clipboard-manager', () => ({ writeText: native.writeText }))

const SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8" width="8" height="8">\n<path d="M0,0Z" fill="none"/>\n</svg>\n`

beforeEach(() => {
  native.save.mockReset().mockResolvedValue(null)
})

function openBar() {
  const user = userEvent.setup()
  render(
    <TooltipProvider delayDuration={300}>
      <ExportBar name="logo.png" svg={SVG} stats={{ bytes: 100, paths: 1, colors: 1 }} traceMs={5} />
    </TooltipProvider>,
  )
  return user
}

const tooltips = () => screen.queryAllByRole('tooltip')

describe('export bar after the code dialog closes', () => {
  it.each([
    ['Escape', async (user: ReturnType<typeof userEvent.setup>) => user.keyboard('{Escape}')],
    ['the close button', async (user: ReturnType<typeof userEvent.setup>) => user.click(screen.getByRole('button', { name: 'Close' }))],
  ])('shows no tooltip and saves on the first click when closed with %s', async (_how, close) => {
    const user = openBar()
    await user.click(screen.getByRole('button', { name: 'View code' }))
    expect(await screen.findByRole('dialog', { name: 'SVG code' })).toBeTruthy()

    await close(user)
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(tooltips()).toEqual([])

    await user.click(screen.getByRole('button', { name: 'Save SVG' }))
    expect(native.save).toHaveBeenCalledTimes(1)
    expect(tooltips()).toEqual([])
  })

  it('still explains the button to someone who reaches it with the keyboard', async () => {
    const user = openBar()
    await user.click(screen.getByRole('button', { name: 'View code' }))
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

    await user.tab()
    await user.tab({ shift: true })

    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'View code' }))
    expect(tooltips().map((tooltip) => tooltip.textContent)).toEqual(['Show the SVG code that will be exported'])
  })
})
