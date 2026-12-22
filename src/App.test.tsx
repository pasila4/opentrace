// @vitest-environment jsdom
import '@/test/dom'

import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { StrictMode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import App from '@/App'
import { ThemeProvider } from '@/components/ThemeProvider'
import type { BackgroundOutcome } from '@/lib/api'
import { PREFERENCES_KEY } from '@/lib/preferences'
import type { TraceSettings } from '@/lib/settings'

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

/** What the backend says removal did when a trace asks for it. Each test may replace it. */
let removal: (settings: TraceSettings) => BackgroundOutcome

beforeEach(() => {
  removal = () => ({ status: 'removed', color: '#FFFFFF', tolerance: 4 })
  backend.invoke.mockClear()
  backend.pick.mockResolvedValue('/images/logo.png')
  backend.invoke.mockImplementation(async (command: string, args?: { settings: TraceSettings }) => {
    if (command === 'load_image') return IMAGE
    if (command === 'original_image') return new ArrayBuffer(0)
    if (command === 'trace') {
      return {
        svg: svgOf('#DC2820', '#FFFFF0', '#102030', '#00AA50'),
        stats: { traceMs: 5 },
        image: IMAGE,
        downscaled: false,
        background: args?.settings.removeBackground ? removal(args.settings) : { status: 'notRequested' },
      }
    }
    throw new Error(`unexpected command ${command}`)
  })
})

function launch() {
  const user = userEvent.setup()
  render(
    <StrictMode>
      <ThemeProvider>
        <App />
      </ThemeProvider>
    </StrictMode>,
  )
  return user
}

async function openImage() {
  const user = launch()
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

/** The settings of every trace asked of the backend so far, oldest first. */
const tracedSettings = () =>
  backend.invoke.mock.calls
    .filter(([command]) => command === 'trace')
    .map(([, args]) => (args as { settings: TraceSettings }).settings)

/** Waits for the retrace that follows a changed control, and gives the settings it was asked with. */
async function retraced(count: number) {
  await waitFor(() => expect(tracedSettings()).toHaveLength(count))
  return tracedSettings()[count - 1]
}

describe('background removal', () => {
  it('is off on a first launch, and switching it on retraces without the backdrop and shows its two controls', async () => {
    const { user } = await openImage()
    const remove = screen.getByRole('switch', { name: 'Remove background' })
    expect(remove.getAttribute('aria-checked')).toBe('false')
    expect(tracedSettings()[0]).toMatchObject({ removeBackground: false })
    expect(screen.queryByRole('switch', { name: 'Also remove enclosed areas' })).toBeNull()
    expect(screen.queryByLabelText('Tolerance')).toBeNull()

    await user.click(remove)

    expect(await retraced(2)).toMatchObject({
      removeBackground: true,
      removeEnclosed: false,
      backgroundTolerance: null,
    })
    expect(screen.getByRole('switch', { name: 'Also remove enclosed areas' }).getAttribute('aria-checked')).toBe('false')
    expect(within(screen.getByLabelText('Tolerance')).getByRole('slider')).toBeTruthy()
  })

  const statusLine = () => screen.queryByRole('status', { name: 'Background removal' })

  it('names the colour it is removing, beside a swatch of it', async () => {
    removal = () => ({ status: 'removed', color: '#1A2B3C', tolerance: 4 })
    const { user } = await openImage()
    expect(statusLine()).toBeNull()

    await user.click(screen.getByRole('switch', { name: 'Remove background' }))

    await waitFor(() => expect(statusLine()?.textContent).toBe('Removing #1A2B3C'))
    const swatch = statusLine()?.querySelector<HTMLElement>('[aria-hidden="true"]')
    expect(swatch?.style.backgroundColor).toBe('rgb(26, 43, 60)')
  })

  it.each([
    ['alreadyTransparent', 'This image already has a transparent background'],
    ['notFound', 'No flat background found'],
  ] as const)('says why nothing was removed when the backend reports %s', async (status, text) => {
    removal = () => ({ status })
    const { user } = await openImage()

    await user.click(screen.getByRole('switch', { name: 'Remove background' }))

    await waitFor(() => expect(statusLine()?.textContent).toBe(text))
  })

  it('says nothing once the switch is off again', async () => {
    const { user } = await openImage()
    const remove = screen.getByRole('switch', { name: 'Remove background' })
    await user.click(remove)
    await waitFor(() => expect(statusLine()?.textContent).toBe('Removing #FFFFFF'))

    await user.click(remove)

    expect(statusLine()).toBeNull()
    expect(await retraced(3)).toMatchObject({ removeBackground: false })
  })

  it('retraces with enclosed areas removed when that switch is turned on', async () => {
    const { user } = await openImage()
    await user.click(screen.getByRole('switch', { name: 'Remove background' }))
    await retraced(2)

    await user.click(screen.getByRole('switch', { name: 'Also remove enclosed areas' }))

    expect(await retraced(3)).toMatchObject({ removeBackground: true, removeEnclosed: true })
  })

  it('shows the measured tolerance until the slider is moved, then asks for that value, and Auto goes back', async () => {
    removal = (settings) => ({ status: 'removed', color: '#FFFFFF', tolerance: settings.backgroundTolerance ?? 7 })
    const { user } = await openImage()
    await user.click(screen.getByRole('switch', { name: 'Remove background' }))
    const tolerance = within(screen.getByLabelText('Tolerance')).getByRole('slider')
    const auto = screen.getByRole('button', { name: 'Use the measured tolerance' })
    await waitFor(() => expect(tolerance.getAttribute('aria-valuenow')).toBe('7'))
    expect(tracedSettings()[1]).toMatchObject({ backgroundTolerance: null })
    expect(auto).toHaveProperty('disabled', true)

    tolerance.focus()
    await user.keyboard('{ArrowRight}{ArrowRight}{ArrowRight}')

    expect(await retraced(3)).toMatchObject({ removeBackground: true, backgroundTolerance: 10 })
    expect(tolerance.getAttribute('aria-valuenow')).toBe('10')

    await user.click(auto)

    expect(await retraced(4)).toMatchObject({ removeBackground: true, backgroundTolerance: null })
    await waitFor(() => expect(tolerance.getAttribute('aria-valuenow')).toBe('7'))
  })

  it('keeps all three controls as they are when another preset is chosen, and through Reset', async () => {
    const { user } = await openImage()
    await user.click(screen.getByRole('switch', { name: 'Remove background' }))
    await user.click(screen.getByRole('switch', { name: 'Also remove enclosed areas' }))
    const tolerance = within(screen.getByLabelText('Tolerance')).getByRole('slider')
    await waitFor(() => expect(tolerance.getAttribute('aria-valuenow')).toBe('4'))
    tolerance.focus()
    await user.keyboard('{ArrowRight}')
    const removal = { removeBackground: true, removeEnclosed: true, backgroundTolerance: 5 }
    await waitFor(() => expect(tracedSettings().at(-1)).toMatchObject(removal))
    // Background removal is no adjustment of the preset.
    expect(screen.getByRole('button', { name: 'Reset' })).toHaveProperty('disabled', true)

    await user.click(screen.getByRole('combobox', { name: 'Preset' }))
    await user.click(await screen.findByRole('option', { name: 'Monochrome / Flat Icon' }))

    await waitFor(() => expect(tracedSettings().at(-1)).toMatchObject({ colorMode: 'bw', ...removal }))
    expect(screen.getByRole('switch', { name: 'Remove background' }).getAttribute('aria-checked')).toBe('true')
    expect(screen.getByRole('switch', { name: 'Also remove enclosed areas' }).getAttribute('aria-checked')).toBe('true')
    expect(within(screen.getByLabelText('Tolerance')).getByRole('slider').getAttribute('aria-valuenow')).toBe('5')

    const speckle = within(screen.getByLabelText('Filter speckle')).getByRole('slider')
    speckle.focus()
    await user.keyboard('{ArrowRight}')
    await waitFor(() => expect(tracedSettings().at(-1)).toMatchObject({ filterSpeckle: 5, ...removal }))
    await user.click(screen.getByRole('button', { name: 'Reset' }))

    await waitFor(() => expect(tracedSettings().at(-1)).toMatchObject({ colorMode: 'bw', filterSpeckle: 4, ...removal }))
  })

  it('stays on for the next image', async () => {
    const { user } = await openImage()
    await user.click(screen.getByRole('switch', { name: 'Remove background' }))
    await retraced(2)

    await user.click(screen.getByRole('button', { name: 'Open image' }))

    expect(await retraced(3)).toMatchObject({ removeBackground: true })
    expect(screen.getByRole('switch', { name: 'Remove background' }).getAttribute('aria-checked')).toBe('true')
  })

  it('goes back to the measured tolerance for a newly opened image', async () => {
    const { user } = await openImage()
    await user.click(screen.getByRole('switch', { name: 'Remove background' }))
    const tolerance = within(screen.getByLabelText('Tolerance')).getByRole('slider')
    await waitFor(() => expect(tolerance.getAttribute('aria-valuenow')).toBe('4'))
    tolerance.focus()
    await user.keyboard('{ArrowRight}')
    expect(await retraced(3)).toMatchObject({ backgroundTolerance: 5 })

    await user.click(screen.getByRole('button', { name: 'Open image' }))

    expect(await retraced(4)).toMatchObject({ removeBackground: true, backgroundTolerance: null })
    expect(screen.getByRole('button', { name: 'Use the measured tolerance' })).toHaveProperty('disabled', true)
  })

  it('is remembered for the next launch, without the other two controls', async () => {
    const { user } = await openImage()
    await user.click(screen.getByRole('switch', { name: 'Remove background' }))
    await user.click(screen.getByRole('switch', { name: 'Also remove enclosed areas' }))
    const tolerance = within(screen.getByLabelText('Tolerance')).getByRole('slider')
    await waitFor(() => expect(tolerance.getAttribute('aria-valuenow')).toBe('4'))
    tolerance.focus()
    await user.keyboard('{ArrowRight}')
    await waitFor(() => expect(tracedSettings().at(-1)).toMatchObject({ removeEnclosed: true, backgroundTolerance: 5 }))

    const saved = JSON.parse(window.localStorage.getItem(PREFERENCES_KEY) ?? '{}')
    expect(saved).toMatchObject({ removeBackground: true })
    expect(Object.keys(saved).sort()).toEqual(['presetId', 'removeBackground', 'theme', 'view'])
  })

  it('starts on when the last launch left it on, with the other two controls back at their defaults', async () => {
    window.localStorage.setItem(PREFERENCES_KEY, JSON.stringify({ removeBackground: true }))

    await openImage()

    expect(screen.getByRole('switch', { name: 'Remove background' }).getAttribute('aria-checked')).toBe('true')
    expect(tracedSettings()[0]).toMatchObject({
      removeBackground: true,
      removeEnclosed: false,
      backgroundTolerance: null,
    })
    expect((await screen.findByRole('status', { name: 'Background removal' })).textContent).toBe('Removing #FFFFFF')
  })

  it('leaves the original pane showing the image as it was loaded', async () => {
    const { user } = await openImage()
    const originals = () => backend.invoke.mock.calls.filter(([command]) => command === 'original_image')
    const before = originals().length

    await user.click(screen.getByRole('switch', { name: 'Remove background' }))
    await retraced(2)

    expect(originals()).toHaveLength(before)
  })

  it('explains each control from its label, reached with the keyboard', async () => {
    const user = launch()
    const help = screen.getByRole('button', { name: /^Remove background/ })
    help.focus()
    expect((await screen.findByRole('tooltip')).textContent).toMatch(/Erases the background behind your logo/)

    await user.tab()
    expect(document.activeElement).toBe(screen.getByRole('switch', { name: 'Remove background' }))
    await user.keyboard(' ')

    await user.tab()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: /^Also remove enclosed areas/ }))
    expect((await screen.findByRole('tooltip')).textContent).toMatch(/inside of an O/)
    await user.tab()
    expect(document.activeElement).toBe(screen.getByRole('switch', { name: 'Also remove enclosed areas' }))
    await user.tab()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: /^Tolerance/ }))
    expect((await screen.findByRole('tooltip')).textContent).toMatch(/to get erased/)
    await user.tab()
    expect(document.activeElement).toBe(within(screen.getByLabelText('Tolerance')).getByRole('slider'))
  })
})
