// Lista os discos do PC (C:, D:...) com espaço livre e total.
import { existsSync } from 'node:fs'
import { statfs } from 'node:fs/promises'
import type { DriveInfo } from '../shared/types'

export async function listDrives(): Promise<DriveInfo[]> {
  if (process.platform !== 'win32') return []
  const drives: DriveInfo[] = []
  for (const letter of 'CDEFGHIJKLMNOPQRSTUVWXYZ') {
    const root = `${letter}:\\`
    if (!existsSync(root)) continue
    try {
      const s = await statfs(root)
      drives.push({ root, freeBytes: s.bavail * s.bsize, totalBytes: s.blocks * s.bsize })
    } catch {
      // disco sem mídia (leitor de cartão vazio, por exemplo)
    }
  }
  return drives
}

/** Só aceita raízes de disco ("C:\"), para a tela não pedir caminhos estranhos. */
export function isDriveRoot(path: string): boolean {
  return /^[A-Z]:\\$/.test(path)
}
