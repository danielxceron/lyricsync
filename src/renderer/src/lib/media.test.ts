import { describe, expect, it } from 'vitest'
import { baseName, dirName, fileName, joinPath, safeFileName } from './media'

describe('media path helpers', () => {
  it('extrae el nombre sin extension', () => {
    expect(baseName('C:/musica/tema.mp3')).toBe('tema')
    expect(baseName('C:\\musica\\tema.lsproj')).toBe('tema')
  })

  it('extrae el nombre con extension', () => {
    expect(fileName('C:/musica/tema.mp3')).toBe('tema.mp3')
    expect(fileName('C:\\musica\\tema.mp3')).toBe('tema.mp3')
  })

  it('extrae la carpeta', () => {
    expect(dirName('C:/musica/tema.mp3')).toBe('C:/musica')
    expect(dirName('C:\\musica\\tema.mp3')).toBe('C:\\musica')
    expect(dirName('tema.mp3')).toBe('')
  })

  it('une carpeta y nombre respetando el separador', () => {
    expect(joinPath('C:\\musica', 'tema.mp3')).toBe('C:\\musica\\tema.mp3')
    expect(joinPath('C:/musica', 'tema.mp3')).toBe('C:/musica/tema.mp3')
    expect(joinPath('C:/musica/', 'tema.mp3')).toBe('C:/musica/tema.mp3')
    expect(joinPath('', 'tema.mp3')).toBe('tema.mp3')
  })

  it('sanea nombres de archivo', () => {
    expect(safeFileName('Mi: tema / karaoke?')).toBe('Mi_ tema _ karaoke_')
    expect(safeFileName('')).toBe('lyricsync')
  })
})
