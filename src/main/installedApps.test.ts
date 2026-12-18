// A leitura da lista de programas instalados (saída do PowerShell).
import { describe, expect, it } from 'vitest'
import { parseInstallLocations } from './installedApps'

describe('parseInstallLocations', () => {
  it('limpa aspas e barras do fim, tira repetidos e ignora o que não é caminho', () => {
    const output = ['"D:\\Epic Games\\JogoX\\"', 'D:\\epic games\\jogox', 'C:\\', 'D:', 'lixo', '', 'C:\\Área\\App'].join('\r\n')
    expect(parseInstallLocations(output)).toEqual(['D:\\Epic Games\\JogoX', 'C:\\Área\\App'])
  })
})
