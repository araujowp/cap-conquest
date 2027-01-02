import assert from 'node:assert/strict'
import { after, before, test, type TestContext } from 'node:test'
import { chromium, type Browser } from 'playwright-core'
import { createServer, type ViteDevServer } from 'vite'
import type { Edge } from '../src/types/game.ts'

let server: ViteDevServer
let browser: Browser

before(async () => {
  server = await createServer({ server: { host: '127.0.0.1', open: false } })
  await server.listen()
  browser = await chromium.launch({ channel: 'chrome', headless: true })
})

after(async () => {
  await browser?.close()
  await server?.close()
})

const free: Edge = [[0, 0], [1, 0]]
const left: Edge = [[1, 1], [2, 1]]
const middle: Edge = [[2, 1], [3, 1]]
const right: Edge = [[3, 1], [4, 1]]
const cases: { name: string; edge: Edge; area?: number; illegal?: boolean }[] = [
  { name: 'horizontal', edge: [[0, 1], [1, 1]] },
  { name: 'vertical', edge: [[1, 1], [1, 2]] },
  { name: 'salto', edge: [[0, 0], [2, 0]], illegal: true },
  { name: 'diagonal', edge: [[0, 0], [1, 1]], illegal: true },
  { name: 'quadrado', edge: [[1, 2], [2, 2]], area: 1 },
  { name: 'retângulo', edge: [[2, 4], [3, 4]], area: 3 },
  { name: 'área em L', edge: [[2, 5], [3, 5]], area: 3 },
  { name: 'contorno sem pontuar a célula neutra', edge: [[4, 1], [4, 2]], area: 8 },
  { name: 'jogada extra', edge: [[4, 4], [5, 4]], area: 1 },
]

async function openMission(t: TestContext, number: number) {
  const page = await browser.newPage({ hasTouch: true })
  t.after(() => page.close())
  page.setDefaultTimeout(5000)
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.route('**/services/supabase.ts*', route => route.fulfill({
    contentType: 'application/javascript',
    body: `
      export async function identify() { return 'tutorial-test' }
      export function supabase() { return { rpc(name) {
        if (name !== 'sync_room') window.unexpectedCalls.push(name)
        return { data: { room: null, server_now: new Date().toISOString() } }
      } } }
    `,
  }))
  await page.addInitScript(() => {
    const sounds: string[] = []
    Object.assign(window, { sounds, unexpectedCalls: [] })
    HTMLMediaElement.prototype.play = async function () {
      sounds.push(new URL(this.src).pathname.split('/').pop()!)
    }
  })
  await page.goto(server.resolvedUrls!.local[0])
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const point = ([x, y]: number[]) => button(`Coluna ${x + 1}, linha ${y + 1}`)
  async function connect([a, b]: Edge) {
    await point(a).press('Enter')
    await point(b).press('Enter')
  }
  const sounds = () => page.evaluate<string[]>('window.sounds.splice(0)')
  const areas = () => page.locator('.territory text').allTextContents()
  const progress = () => page.locator('.tutorial-progress .track > div').evaluate(el => (el as HTMLElement).style.width)
  const targets = () => page.locator('.tutorial-target circle').evaluateAll(nodes =>
    nodes.map(node => ['cx', 'cy'].map(attr => Number(node.getAttribute(attr)))))
  const next = button(number === 10 ? 'Concluir' : 'Próximo')
  await button('Como jogar').click()
  // Chega à missão pela navegação normal, sem alterar o estado interno do React.
  for (const prior of cases.slice(0, number - 1)) {
    await connect(prior.edge)
    if (prior === cases[8]) await connect(free)
    await button('Próximo').press('Enter')
  }
  assert.match(await page.locator('h1').innerText(), new RegExp('^' + number + ' '))
  assert.equal(await progress(), (number - 1) * 10 + '%')
  assert.ok(await next.isDisabled())
  await sounds()

  async function retry() {
    await page.getByText('Tente novamente', { exact: true }).waitFor()
    assert.deepEqual(await sounds(), ['defeat.wav'])
    await button('Tentar novamente').click()
    assert.deepEqual(await areas(), [])
    assert.equal(await progress(), (number - 1) * 10 + '%')
    assert.ok(await next.isDisabled())
  }
  async function capture(edge: Edge, count: number) {
    await connect(edge)
    await page.getByText('Jogada extra!', { exact: true }).waitFor()
    assert.deepEqual(await sounds(), ['area-capture.wav'])
    assert.deepEqual(await areas(), Array(count).fill('1'))
    assert.ok(await next.isDisabled())
    assert.equal(await progress(), (number - 1) * 10 + '%')
  }
  async function success(sound = 'victory.wav') {
    await page.getByText('Sucesso!', { exact: true }).waitFor()
    assert.deepEqual(await sounds(), [sound])
    assert.equal(await progress(), number * 10 + '%')
    assert.ok(await next.isEnabled())
    assert.deepEqual(await page.evaluate('window.unexpectedCalls'), [])
    assert.deepEqual(errors, [])
  }
  return { page, connect, targets, point, retry, capture, areas, success, next, sounds, button }
}

cases.forEach(({ name, edge, area, illegal }, i) => {
  test(`Missão ${i + 1} — ${name}`, async t => {
    const ui = await openMission(t, i + 1)
    assert.deepEqual(await ui.targets(), edge)
    if (illegal) {
      await ui.connect(free)
      await ui.retry()
      await ui.connect([[1, 0], [0, 1]])
      await ui.retry()
      await ui.connect([edge[1], edge[0]])
      assert.equal(await ui.page.locator('.board .edge').count(), 0)
      await ui.success('defeat.wav')
      return
    }
    await ui.connect(free)
    await ui.retry()
    if (i === 8) {
      await ui.capture(edge, 1)
      await ui.connect(free)
    } else if (i === 0) {
      await ui.point(edge[1]).tap()
      await ui.point(edge[0]).tap()
    } else {
      await ui.connect(edge)
    }
    await ui.success()
    assert.deepEqual(await ui.areas(), area ? [String(area)] : [])
    if (!area) assert.equal(await ui.page.locator('.board .edge').count(), 1)
  })
})

test('Missão 10 — exige três capturas antes da conexão livre', async t => {
  const ui = await openMission(t, 10)
  assert.deepEqual(await ui.targets(), [...left, ...right])
  await ui.capture(left, 1)
  await ui.connect(free)
  await ui.retry()
  await ui.capture(right, 1)
  await ui.capture(left, 2)
  await ui.capture(middle, 3)
  await ui.connect(free)
  await ui.success()
})

test('Missão 10 — falha ao traçar uma linha no topo com a área direita ainda aberta', async t => {
  const ui = await openMission(t, 10)
  await ui.capture(left, 1)
  await ui.capture(middle, 2)
  assert.equal(await ui.page.locator('.tutorial-heading p').textContent(), 'Conquiste outra área com a jogada extra.')
  await ui.connect([[3, 0], [4, 0]])
  assert.equal(await ui.next.count(), 0)
  await ui.retry()
})

test('Missão 10 — permite usar a terceira jogada extra antes de concluir', async t => {
  const ui = await openMission(t, 10)
  await ui.capture(left, 1)
  await ui.capture(right, 2)
  await ui.capture(middle, 3)
  assert.equal(await ui.page.locator('.tutorial-heading p').textContent(), 'Faça uma conexão válida em qualquer lugar.')
  await ui.connect(free)
  await ui.success()
  await ui.next.click()
  await ui.page.getByText('Parabéns você completou o tutorial').waitFor()
  assert.deepEqual(await ui.sounds(), ['victory.wav'])
  await ui.button('Voltar').click()
  await ui.button('Como jogar').waitFor()
})
