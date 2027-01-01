import { chromium, type Page } from 'playwright-core'
import { createServer } from 'vite'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { database, users } from './database.ts'

const { rpc, db } = await database()
const server = await createServer({ server: { host: '127.0.0.1', open: false } })
await server.listen()
const url = server.resolvedUrls!.local[0]
const captures = 'node_modules/.screens'
mkdirSync(captures, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const pages: Page[] = []

async function device(index: number, width: number, height: number) {
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: true })
  pages.push(page)
  page.setDefaultTimeout(8000)
  page.on('pageerror', error => console.error(error.message))
  await page.exposeFunction('localRPC', async (name: string, params: Record<string, unknown>) => {
    const data = await rpc(users[index], name, params)
    if (name === 'submit_move' || name === 'resign_room') {
      for (const other of pages) {
        await other.evaluate(() => window.dispatchEvent(new Event('localChange')))
      }
    }
    return { data, error: null }
  })
  // O navegador usa as RPCs reais em memória. Nenhum login ou dado sai do computador.
  await page.route('**/services/supabase.ts*', route => route.fulfill({
    contentType: 'application/javascript',
    body: `
      export async function identify(){ return '${users[index]}' }
      export function supabase() { return {
        rpc: window.localRPC,
        channel() { return {
          on(event, options, change) {
            this.change = change
            window.addEventListener('localChange', change)
            return this
          },
          subscribe(ready) { queueMicrotask(() => ready('SUBSCRIBED')); return this }
        }},
        removeChannel(c) {window.removeEventListener('localChange', c.change)}
      }}
    `,
  }))
  await page.goto(url)
  return page
}

try {
  const a = await device(0, 390, 844)
  await a.getByText('Jogar contra IA').click()
  assert.deepEqual(await a.locator('.difficulty-card strong').allTextContents(), ['Capivara','Rabisco','Sagaz','Mister Dot'])
  assert.equal(await a.locator('.difficulty-card.selected strong').innerText(), 'Rabisco')
  await a.screenshot({ path: captures + '/bots.png' })
  await a.getByText('Voltar').click()
  assert.equal(await a.locator('.elapsed').count(), 0)
  await a.screenshot({ path: captures + '/search.png' })
  await a.getByText('Jogar online').click()
  await a.locator('.elapsed').waitFor()
  const b = await device(1, 1440, 900)
  await b.getByText('Jogar online').click()
  await a.locator('.countdown').waitFor()
  await b.locator('.countdown').waitFor()
  await a.locator('.countdown').waitFor({ state: 'hidden' })
  const point = (p: Page, x: number, y: number) => p.getByLabel('Coluna ' + x + ', linha ' + y, { exact: true })
  const path = [[1,1],[2,1],[3,1],[3,2],[3,3],[2,3],[1,3],[1,2],[1,1]]
  for (let i=1; i<path.length; i++) {
    const p = i % 2 ? a : b
    const [x,y] = path[i-1]
    const [u,v] = path[i]
    const start = point(p, x, y)
    const end = point(p, u, v)
    await p.locator('.board:not(.disabled)').waitFor()
    assert.ok(await point(p === a ? b : a, x, y).isDisabled())
    if (p === a) {
      await start.tap()
      await end.tap()
    } else {
      await start.dragTo(end)
    }
    await p.locator('.edge').nth(i - 1).waitFor({ state: 'attached' })
  }
  await a.locator('.territory').waitFor()
  await a.screenshot({ path: captures + '/mobile.png' })
  await b.screenshot({ path: captures + '/desktop.png' })
  await b.reload()
  await b.locator('.territory').waitFor()
  assert.ok(await point(b, 2, 2).isDisabled())
  await b.context().setOffline(true)
  await b.getByText(/Desconectado/).waitFor()
  assert.ok(await point(b, 6, 6).isDisabled())
  await b.setViewportSize({ width: 844, height: 390 })
  await b.screenshot({ path: captures + '/offline.png' })
  await b.context().setOffline(false)
  await b.locator('.board:not(.disabled)').waitFor()
  await b.getByText('Conectado', { exact: true }).waitFor()
  await b.getByText('Sair e desistir').click()
  await a.getByText('Você venceu!').waitFor()
  await b.getByText('Adversário venceu').waitFor()
  await a.screenshot({ path: captures + '/result.png' })
  await a.getByText('Jogar novamente').click()
  await a.locator('.elapsed').waitFor()
  await b.getByText('Jogar novamente').click()
  await a.locator('.countdown').waitFor()
  await a.context().setOffline(true)
  await a.getByText(/Desconectado/).waitFor()
  await db.exec("update rooms set created_at = now() - interval '185 seconds' where status = 'countdown'")
  await a.context().setOffline(false)
  await a.getByText('Tempo esgotado').waitFor()
  await a.getByText('Adversário venceu').waitFor()
  await b.getByText('Você venceu!').waitFor()
  await db.exec('update capbot.settings set enabled = true')
  await a.getByText('Sair', { exact: true }).click()
  await a.getByText('Jogar contra IA').click()
  await a.getByText('Sagaz').click()
  await a.locator('.countdown').waitFor()
  assert.deepEqual((await db.query('select difficulty from capbot.games')).rows, [{ difficulty: 'medium' }])
  await db.exec("update rooms set created_at = now() - interval '185 seconds' where status = 'countdown'")
  await a.getByText('Sagaz venceu').waitFor()
  await a.getByText('Revanche', { exact: true }).waitFor()
  console.log('OK — busca, cancelamento, toque, arraste, bloqueio, reconexão, desistência e revanche.')
} catch (error) {
  for (const page of pages) console.error(await page.locator('body').innerText())
  throw error
} finally {
  await browser.close()
  await server.close()
  await db.close()
}
