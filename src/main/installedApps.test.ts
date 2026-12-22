// A leitura da lista de programas instalados (saída do PowerShell).
import { describe, expect, it } from 'vitest'
import { parseUninstallOutput } from './installedApps'

const out = (...lines: string[]) => lines.join('\r\n')

describe('parseUninstallOutput', () => {
  it('usa a pasta de instalação: limpa aspas e barras, tira repetidos e raízes', () => {
    const output = out('L\t"D:\\Epic Games\\JogoX\\"', 'L\tD:\\epic games\\jogox', 'L\tC:\\', 'L\tD:', 'L\tlixo', 'L\tC:\\Área\\App')
    expect(parseUninstallOutput(output)).toEqual(['D:\\Epic Games\\JogoX', 'C:\\Área\\App'])
  })

  it('aceita caminhos com "/" e com "." e ".."', () => {
    const output = out('L\tD:/Riot/Riot Games/League of Legends', 'L\tD:\\Jogos\\.\\Foo\\..\\Bar\\')
    expect(parseUninstallOutput(output)).toEqual(['D:\\Riot\\Riot Games\\League of Legends', 'D:\\Jogos\\Bar'])
  })

  it('sem pasta de instalação, usa a pasta do desinstalador e do ícone', () => {
    const output = out(
      'U\t"D:\\Upscayl\\Uninstall Upscayl.exe" /allusers',
      'I\tD:\\Upscayl\\Upscayl.exe,0',
      'U\tD:\\FLStudio\\uninstall.exe',
      'I\t"D:\\QBitTorrent\\qbittorrent.exe",0',
      'U\tMsiExec.exe /X{1234-5678}'
    )
    expect(parseUninstallOutput(output)).toEqual(['D:\\Upscayl', 'D:\\FLStudio', 'D:\\QBitTorrent'])
  })

  it('sobe das subpastas típicas (bin, x64...) para a pasta do programa (#22)', () => {
    const output = out('U\t"D:\\Games\\Foo\\bin\\uninstall.exe"', 'I\tD:\\Games\\Bar\\Binaries\\Win64\\bar.exe,0')
    expect(parseUninstallOutput(output)).toEqual(['D:\\Games\\Foo', 'D:\\Games\\Bar'])
  })
})
