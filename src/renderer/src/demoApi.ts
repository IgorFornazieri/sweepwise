// Versão de mentira da API, para o app rodar no navegador (GitHub Pages)
// sem tocar em disco nenhum. Implementa a mesma interface FaxinaApi.
import type { CleanResult, FaxinaApi, ScanItem } from '../../shared/types'
import { isStale } from '../../shared/rules'

const DAY = 86_400_000
const MB = 1024 * 1024
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

export function createDemoApi(now = Date.now(), delayMs = 700): FaxinaApi {
  const base = 'C:\\Users\\voce'
  let caches: ScanItem[] = [
    ['Arquivos temporários do Windows', `${base}\\AppData\\Local\\Temp`, 2_310, 4_812, 0],
    ['Cache do npm', `${base}\\AppData\\Local\\npm-cache`, 1_640, 21_377, 3],
    ['Cache do Google Chrome', `${base}\\AppData\\Local\\Google\\Chrome\\User Data\\Default\\Cache`, 812, 3_120, 0],
    ['Cache do Gradle', `${base}\\.gradle\\caches`, 590, 9_410, 40],
    ['Cache do VS Code', `${base}\\AppData\\Roaming\\Code\\Cache`, 96, 310, 1]
  ].map(([label, path, mb, files, daysAgo]) => ({
    id: path as string,
    kind: 'cache',
    label: label as string,
    path: path as string,
    sizeBytes: (mb as number) * MB,
    fileCount: files as number,
    lastModified: now - (daysAgo as number) * DAY
  }))

  const folder = `${base}\\Projetos`
  let stale: ScanItem[] = [
    ['tcc-faculdade-2018', 3_900, 12_044, 2_100],
    ['jogo-unity-teste', 7_450, 30_811, 420],
    ['app-ionic-antigo', 1_210, 48_990, 900],
    ['site-portfolio-v1', 380, 22_001, 260],
    ['estudos-angular-8', 640, 61_230, 1_500],
    ['backup-fotos-celular', 5_600, 2_311, 120],
    ['react-todo-2025', 290, 18_420, 60]
  ].map(([name, mb, files, daysAgo]) => ({
    id: `${folder}\\${name}`,
    kind: 'stale',
    label: name as string,
    path: `${folder}\\${name}`,
    sizeBytes: (mb as number) * MB,
    fileCount: files as number,
    lastModified: now - (daysAgo as number) * DAY
  }))

  return {
    async scanCaches() {
      await wait(delayMs)
      return [...caches]
    },
    async pickFolder() {
      return folder
    },
    async scanStale(_folder, months) {
      await wait(delayMs)
      return stale.filter((i) => isStale(i.lastModified, now, months)).sort((a, b) => b.sizeBytes - a.sizeBytes)
    },
    async clean(ids) {
      await wait(delayMs)
      const results: CleanResult[] = [...caches, ...stale]
        .filter((i) => ids.includes(i.id))
        .map((i) => ({ id: i.id, ok: true, trashed: i.fileCount, failed: 0, freedBytes: i.sizeBytes }))
      caches = caches.filter((i) => !ids.includes(i.id))
      stale = stale.filter((i) => !ids.includes(i.id))
      return results
    },
    async showInFolder() {}
  }
}
