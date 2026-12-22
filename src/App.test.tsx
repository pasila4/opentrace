// @vitest-environment jsdom
import '@/test/dom'

import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { StrictMode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import App from '@/App'
import { ThemeProvider } from '@/components/ThemeProvider'

const svgOf = (...fills: string[]) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8" width="8" height="8">\n${fills
    .map((fill, index) => `<path d="M${index},0Z" fill="${fill}"/>`)
    .join('\n')}\n</svg>\n`

const IMAGE = { width: 8, height: 8, fileSize: 100, hasTransparency: false, canUpscale: true }

/** The backend. A clean logo traces to the very same SVG whatever the speckle filter is set to. */
const backend = vi.hoisted(() => ({
  invoke: vi.fn(),
  pick: vi.fn(),
}))
vi.mock('@tauri-apps/api/core', () => ({ invoke: backend.invoke }))
vi.mock('@tauri-apps/plugin-dialog', () => ({ open: backend.pick, save: vi.fn() }))
vi.mock('@tauri-apps/plugin-clipboard-manager', () => ({ writeText: vi.fn() }))
vi.mock('@tauri-apps/api/webview', () => ({
  getCurrentWebview: () => ({ onDragDropEvent: () => Promise.resolve(() => {}) }),
}))

beforeEach(() => {
  backend.pick.mockResolvedValue('/images/logo.png')
  backend.invoke.mockImplementation(async (command: string) => {
    if (command === 'load_image') return IMAGE
    if (command === 'original_image') return new ArrayBuffer(0)
    if (command === 'trace') {
      return {
        svg: svgOf('#DC2820', '#FFFFF0', '#102030', '#00AA50'),
        stats: { traceMs: 5 },
        image: IMAGE,
        downscaled: false,
        background: { status: 'notRequested' },
      }
    }
    throw new Error(`unexpected command ${command}`)
  })
})

async function openImage() {
  const user = userEvent.setup()
  render(
    <StrictMode>
      <ThemeProvider>
        <App />
      </ThemeProvider>
    </StrictMode>,
  )
  await user.click(screen.getByRole('button', { name: 'Open image' }))
  const inspector = within(await screen.findByRole('complementary', { name: 'Palette inspector' }))
  return { user, inspector }
}

describe('palette edits after a retrace', () => {
  it('says how many edits were reapplied after a moved slider retraced the image, even to the same SVG', async () => {
    const { user, inspector } = await openImage()
    fireEvent.change(inspector.getByLabelText('Recolour #DC2820'), { target: { value: '#aa00aa' } })
    await user.click(inspector.getByRole('button', { name: 'Delete #FFFFF0' }))
    await user.click(inspector.getByRole('button', { name: 'Select #102030 for merging' }))
    await user.click(inspector.getByRole('button', { name: 'Select #00AA50 for merging' }))
    await user.click(inspector.getByRole('button', { name: 'Merge selected' }))
    expect(inspector.getAllByRole('listitem').map((row) => row.textContent)).toEqual([
      '#1020302 paths',
      '#AA00AA1 path',
    ])

    const speckle = within(screen.getByLabelText('Filter speckle')).getByRole('slider')
    speckle.focus()
    await user.keyboard('{ArrowRight}')

    await waitFor(() => expect(backend.invoke.mock.calls.filter(([command]) => command === 'trace')).toHaveLength(2))
    expect(await inspector.findByText('After the retrace: 3 edits reapplied, 0 dropped.')).toBeTruthy()
    expect(inspector.getAllByRole('listitem')).toHaveLength(2)
  })
})
