// Aba "Varredura completa": escolhe os discos, roda a varredura com
// andamento ao vivo e mostra os resultados separados por tipo.
import { useEffect } from 'react'
import {
  Alert,
  Box,
  Button,
  Chip,
  LinearProgress,
  MenuItem,
  Paper,
  Stack,
  TextField,
  Typography
} from '@mui/material'
import RadarIcon from '@mui/icons-material/Radar'
import StopIcon from '@mui/icons-material/StopCircleOutlined'
import StorageIcon from '@mui/icons-material/StorageOutlined'
import type { ItemKind } from '../../../shared/types'
import { formatBytes } from '../../../shared/rules'
import { useFaxina } from '../store'
import { MonthsSelect } from './MonthsSelect'
import { ResultsCard } from './ResultsCard'

const GB = 1024 ** 3
const MIN_SIZE_OPTIONS = [100 * 1024 ** 2, 500 * 1024 ** 2, GB, 5 * GB]

const SECTIONS: { kind: ItemKind; title: string; description: string }[] = [
  {
    kind: 'cache',
    title: 'Caches',
    description: 'Cópias temporárias que os programas recriam sozinhos.'
  },
  {
    kind: 'leftover',
    title: 'Restos de projetos parados',
    description: 'Pastas que ferramentas de desenvolvimento geram e sabem recriar (node_modules, Library do Unity, .godot).'
  },
  {
    kind: 'download',
    title: 'Downloads antigos',
    description: 'Instaladores e arquivos compactados na pasta Downloads que ficaram para trás.'
  },
  {
    kind: 'stale',
    title: 'Pastas paradas',
    description: 'Pastas grandes em que nenhum arquivo mudou no período. Confira antes de limpar.'
  }
]

const PHASE_TEXT = { caches: 'Medindo caches conhecidos', disk: 'Lendo', downloads: 'Olhando a pasta Downloads' }

function clock(ms: number): string {
  const s = Math.floor(ms / 1000)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

export function FullScanPanel() {
  const drives = useFaxina((s) => s.drives)
  const roots = useFaxina((s) => s.roots)
  const minBytes = useFaxina((s) => s.minBytes)
  const busy = useFaxina((s) => s.busy)
  const progress = useFaxina((s) => s.progress)
  const items = useFaxina((s) => s.lists.full)
  const scanned = useFaxina((s) => s.scanned.full)
  const loadDrives = useFaxina((s) => s.loadDrives)
  const toggleRoot = useFaxina((s) => s.toggleRoot)
  const setMinBytes = useFaxina((s) => s.setMinBytes)
  const start = useFaxina((s) => s.startFullScan)
  const cancel = useFaxina((s) => s.cancelFullScan)

  // Na primeira vez que a aba abre, pergunta ao processo principal quais discos existem.
  useEffect(() => {
    if (drives.length === 0) loadDrives()
  }, [drives.length, loadDrives])

  const running = busy === 'full'

  return (
    <Stack spacing={2}>
      <Typography color="text.secondary">
        Passa pelos discos inteiros e junta tudo num lugar só: caches, restos de projetos, downloads antigos e pastas
        paradas. Pastas do Windows, programas instalados e jogos da Steam ficam de fora.
      </Typography>

      <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', rowGap: 1 }}>
        {drives.map((d) => (
          <Chip
            key={d.root}
            icon={<StorageIcon />}
            label={`${d.root.replace('\\', '')}  ${formatBytes(d.freeBytes)} livres de ${formatBytes(d.totalBytes)}`}
            color={roots.includes(d.root) ? 'primary' : 'default'}
            variant={roots.includes(d.root) ? 'filled' : 'outlined'}
            onClick={() => toggleRoot(d.root)}
            disabled={running}
          />
        ))}
      </Stack>

      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ alignItems: { sm: 'center' } }}>
        <MonthsSelect />
        <TextField
          select
          size="small"
          label="Pastas paradas a partir de"
          value={minBytes}
          onChange={(e) => setMinBytes(Number(e.target.value))}
          sx={{ width: 210 }}
        >
          {MIN_SIZE_OPTIONS.map((b) => (
            <MenuItem key={b} value={b}>
              {formatBytes(b)}
            </MenuItem>
          ))}
        </TextField>
        <Box sx={{ flex: 1 }} />
        {running ? (
          <Button variant="outlined" color="error" startIcon={<StopIcon />} onClick={cancel}>
            Cancelar
          </Button>
        ) : (
          <Button
            variant="contained"
            startIcon={<RadarIcon />}
            onClick={start}
            disabled={busy !== null || roots.length === 0}
          >
            Iniciar varredura completa
          </Button>
        )}
      </Stack>

      {running && (
        <Paper variant="outlined" sx={{ p: 2 }}>
          <LinearProgress sx={{ mb: 1.5 }} />
          <Typography variant="body2" noWrap title={progress?.currentPath}>
            {progress ? `${PHASE_TEXT[progress.phase]}: ${progress.currentPath}` : 'Começando...'}
          </Typography>
          {progress && (
            <Typography variant="body2" color="text.secondary">
              {progress.files.toLocaleString('pt-BR')} arquivos · {formatBytes(progress.bytes)} lidos ·{' '}
              {progress.found} sugestões até agora · {clock(progress.elapsedMs)}
            </Typography>
          )}
          <Typography variant="caption" color="text.secondary">
            Discos grandes levam alguns minutos. Pode continuar usando o PC enquanto isso.
          </Typography>
        </Paper>
      )}

      {!running && !scanned && (
        <Paper variant="outlined" sx={{ p: 4, textAlign: 'center' }}>
          <Typography color="text.secondary">
            Marque os discos acima e clique em "Iniciar varredura completa".
          </Typography>
        </Paper>
      )}

      {!running && scanned && items.length === 0 && (
        <Alert severity="success">Nada para limpar com esses filtros. O PC está em ordem!</Alert>
      )}

      {!running &&
        SECTIONS.map((section) => {
          const sectionItems = items.filter((i) => i.kind === section.kind)
          if (sectionItems.length === 0) return null
          return (
            <ResultsCard
              key={section.kind}
              items={sectionItems}
              title={section.title}
              description={section.description}
            />
          )
        })}
    </Stack>
  )
}
