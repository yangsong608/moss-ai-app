/**
 * 从 logo.svg 出各密度的应用图标。
 *
 * 为什么用 Chrome 而不是 sharp / ImageMagick：
 *   本机没有这些依赖，而 Chrome 一定在（smoke 脚本已在用）。
 *   Chrome 按目标尺寸**原生栅格化矢量**，比 1024 缩下来的图更锐利。
 *
 * 用法：node resources/icons/render-icons.mjs
 * 产物：resources/icons/icon-<size>.png（覆盖），app-icon-1024.png
 */
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const CHROME = process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'

/** Android 1x/1.5x/2x/3x/4x + iOS 各档 + 商店大图 */
const SIZES = [72, 76, 96, 120, 144, 152, 180, 192, 512, 1024]

const svg = readFileSync(join(HERE, 'logo.svg'), 'utf8')
const work = mkdtempSync(join(tmpdir(), 'moss-icons-'))

for (const size of SIZES) {
  // 每档一个独立 HTML：窗口尺寸 = 目标尺寸，svg 铺满且不留 margin，
  // 这样截出来就是精确 size×size 的一比一图像，没有缩放误差。
  const html = `<!doctype html><meta charset="utf-8">
<style>html,body{margin:0;padding:0;overflow:hidden;background:transparent}
svg{display:block;width:${size}px;height:${size}px}</style>
${svg.replace(/width="1024"/, `width="${size}"`).replace(/height="1024"/, `height="${size}"`)}`
  const page = join(work, `icon-${size}.html`)
  writeFileSync(page, html)

  const out = size === 1024 ? join(HERE, 'app-icon-1024.png') : join(HERE, `icon-${size}.png`)
  execFileSync(CHROME, [
    '--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars',
    '--force-device-scale-factor=1', '--default-background-color=00000000',
    '--virtual-time-budget=1500',
    `--window-size=${size},${size}`,
    `--user-data-dir=${join(work, `profile-${size}`)}`,
    `--screenshot=${out}`,
    `file://${page}`,
  ], { stdio: ['ignore', 'ignore', 'ignore'], timeout: 60_000 })

  const got = execFileSync('/usr/bin/sips', ['-g', 'pixelWidth', '-g', 'pixelHeight', out], { encoding: 'utf8' })
  const [w, h] = [...got.matchAll(/(\d+)/g)].map((m) => m[1]).slice(-2)
  console.log(`  ${String(size).padStart(4)} → ${out.split('/').pop()}  ${w}×${h}`)
  if (Number(w) !== size || Number(h) !== size) throw new Error(`尺寸不符：期望 ${size}，实际 ${w}×${h}`)
}

rmSync(work, { recursive: true, force: true })
console.log(`\n完成：${SIZES.length} 个尺寸 → ${resolve(HERE)}`)
