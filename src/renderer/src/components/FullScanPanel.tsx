// Tela "Varredura completa": escolhe os discos, roda a varredura com
// andamento ao vivo e mostra os resultados separados por tipo.
import { Box, Button, ButtonBase, MenuItem, Paper, Stack, TextField, Typography, alpha } from '@mui/material'
import RadarIcon from '@mui/icons-material/RadarRounded'
import StopIcon from '@mui/icons-material/StopRounded'
import CheckIcon from '@mui/icons-material/CheckCircleRounded'
import SparkleIcon from '@mui/icons-material/AutoAwesomeRounded'
import type { ItemKind } from '../../../shared/types'
import { formatBytes } from '../../../shared/rules'
import { useSweepwise } from '../store'
import { ui } from '../theme'
import { MonthsSelect } from './MonthsSelect'
import { ResultsCard } from './ResultsCard'
import { Metric, ResultsSummary, ScanningCard } from './ScanVisuals'
import { EmptyState, PageHeader, Ring } from './ui'

const GB = 1024 ** 3
const MIN_SIZE_OPTIONS = [100 * 1024 ** 2, 500 * 1024 ** 2, GB, 5 * GB]

/** Uma seção por tipo de item. Um tipo novo não compila até ganhar a sua (Record). */
const SECTIONS: Record<ItemKind, { title: string; description: string }> = {
  cache: { title: 'Caches', description: 'Cópias temporárias que os programas recriam sozinhos.' },
  leftover: {
    title: 'Restos de projetos parados',
    description: 'Pastas que ferramentas de desenvolvimento geram e sabem recriar (node_modules, Library do Unity, .godot).'
  },
  download: {
    title: 'Downloads antigos',
    description: 'Instaladores e arquivos compactados na pasta Downloads que ficaram para trás.'
  },
  stale: {
    title: 'Pastas paradas',
    description: 'Pastas grandes em que nada mudou no período. Confira antes de limpar.'
  }
}

/** A ordem das seções na tela. */
const SECTION_ORDER = ['cache', 'leftover', 'download', 'stale'] as const satisfies readonly ItemKind[]

const PHASE_TEXT = { caches: 'Medindo caches conhecidos', disk: 'Lendo os discos', downloads: 'Olhando a pasta Downloads' }

function clock(ms: number): string {
  const s = Math.floor(ms / 1000)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

export function FullScanPanel() {
  const drives = useSweepwise((s) => s.drives)
  const roots = useSweepwise((s) => s.roots)
  const minBytes = useSweepwise((s) => s.minBytes)
  const busy = useSweepwise((s) => s.busy)
  const progress = useSweepwise((s) => s.progress)
  const items = useSweepwise((s) => s.lists.full)
  const scanned = useSweepwise((s) => s.scanned.full)
  const toggleRoot = useSweepwise((s) => s.toggleRoot)
  const setMinBytes = useSweepwise((s) => s.setMinBytes)
  const start = useSweepwise((s) => s.startFullScan)
  const cancel = useSweepwise((s) => s.cancelScan)

  const running = busy === 'full'

  return (
    <Box>
      <PageHeader
        overline="Varredura completa"
        title="Tudo o que dá para limpar num só lugar"
        description="Passa pelos discos inteiros e encontra caches, restos de projetos, downloads antigos e pastas paradas. Ficam de fora as pastas do Windows, os programas instalados (pela lista do Windows), os jogos das lojas e o OneDrive. Programas copiados sem instalador podem aparecer: confira antes de limpar."
      />

      {/* Configuração: discos e filtros */}
      <Paper sx={{ borderRadius: '20px', p: 2.5, mb: 3 }}>
        <Typography variant="overline" sx={{ color: ui.faint, px: 0.5 }}>
          Discos
        </Typography>
        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 1.5, mt: 1 }}>
          {drives.map((d) => {
            const on = roots.includes(d.root)
            const used = d.totalBytes - d.freeBytes
            return (
              <ButtonBase
                key={d.root}
                onClick={() => toggleRoot(d.root)}
                disabled={running}
                aria-pressed={on}
                sx={{
                  position: 'relative',
                  justifyContent: 'flex-start',
                  gap: 2,
                  p: 1.75,
                  borderRadius: '14px',
                  textAlign: 'left',
                  border: `1px solid ${on ? alpha(ui.mint, 0.45) : ui.line}`,
                  background: on ? `linear-gradient(160deg, ${alpha(ui.mint, 0.1)}, transparent)` : 'transparent',
                  opacity: running && !on ? 0.4 : 1,
                  transition: 'all 150ms',
                  '&:hover': { borderColor: on ? ui.mint : ui.lineStrong }
                }}
              >
                <Ring value={d.totalBytes ? used / d.totalBytes : 0} size={52} stroke={5} id={`ring-${d.root[0]}`}>
                  <Typography sx={{ fontWeight: 700, fontSize: 15 }}>{d.root[0]}:</Typography>
                </Ring>
                <Box sx={{ flex: 1 }}>
                  <Typography sx={{ fontWeight: 600, fontSize: 14 }}>Disco {d.root[0]}</Typography>
                  <Typography sx={{ fontSize: 12.5, color: ui.muted, fontFamily: ui.mono }}>
                    {formatBytes(d.freeBytes)} livres
                  </Typography>
                  <Typography sx={{ fontSize: 12, color: ui.faint, fontFamily: ui.mono }}>
                    de {formatBytes(d.totalBytes)}
                  </Typography>
                </Box>
                <CheckIcon
                  sx={{ position: 'absolute', top: 10, right: 10, fontSize: 18, color: ui.mint, opacity: on ? 1 : 0, transition: 'opacity 150ms' }}
                />
              </ButtonBase>
            )
          })}
        </Box>

        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          spacing={1.5}
          sx={{ alignItems: { sm: 'center' }, mt: 2.5, pt: 2.5, borderTop: `1px solid ${ui.line}` }}
        >
          <MonthsSelect disabled={running} />
          <TextField
            select
            size="small"
            label="Pastas paradas a partir de"
            value={minBytes}
            disabled={running}
            onChange={(e) => setMinBytes(Number(e.target.value))}
            sx={{ width: 220 }}
          >
            {MIN_SIZE_OPTIONS.map((b) => (
              <MenuItem key={b} value={b}>
                {formatBytes(b)}
              </MenuItem>
            ))}
          </TextField>
          <Box sx={{ flex: 1 }} />
          {running ? (
            <Button variant="outlined" startIcon={<StopIcon />} onClick={cancel} sx={{ borderColor: alpha(ui.danger, 0.5), color: ui.danger }}>
              Cancelar
            </Button>
          ) : (
            <Button
              variant="contained"
              size="large"
              startIcon={<RadarIcon />}
              onClick={start}
              disabled={busy !== null || roots.length === 0}
              sx={{ minHeight: 44, px: 2.5 }}
            >
              {scanned ? 'Varrer de novo' : 'Iniciar varredura completa'}
            </Button>
          )}
        </Stack>
      </Paper>

      {running && (
        <ScanningCard
          title={progress ? PHASE_TEXT[progress.phase] : 'Começando...'}
          detail={progress?.currentPath}
          stats={
            progress && (
              <Box sx={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                <Metric label="Arquivos" value={progress.files.toLocaleString('pt-BR')} />
                <Metric label="Lidos" value={formatBytes(progress.bytes)} />
                <Metric label="Sugestões" value={String(progress.found)} color={ui.mint} />
                <Metric label="Tempo" value={clock(progress.elapsedMs)} />
              </Box>
            )
          }
          action={
            <Typography sx={{ fontSize: 12.5, color: ui.faint }}>
              Discos grandes levam alguns minutos. Pode continuar usando o PC enquanto isso.
            </Typography>
          }
        />
      )}

      {!running && !scanned && (
        <EmptyState
          icon={<RadarIcon />}
          title="Pronto para varrer"
          text='Marque os discos acima e clique em "Iniciar varredura completa". Nada é apagado sem você confirmar.'
        />
      )}

      {!running && scanned && items.length === 0 && (
        <EmptyState icon={<SparkleIcon />} title="Tudo em ordem" text="Nada para limpar com esses filtros." />
      )}

      {!running && items.length > 0 && (
        <>
          <ResultsSummary items={items} />
          <Stack spacing={2.5}>
            {SECTION_ORDER.map((kind) => {
              const sectionItems = items.filter((i) => i.kind === kind)
              if (sectionItems.length === 0) return null
              return (
                <ResultsCard
                  key={kind}
                  items={sectionItems}
                  title={SECTIONS[kind].title}
                  description={SECTIONS[kind].description}
                />
              )
            })}
          </Stack>
        </>
      )}
    </Box>
  )
}
