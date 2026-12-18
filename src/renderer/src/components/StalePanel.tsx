// Tela "Pastas paradas": você escolhe uma pasta e vê as subpastas sem uso.
import { Box, Button, ButtonBase, Paper, Stack, Typography, alpha } from '@mui/material'
import FolderIcon from '@mui/icons-material/FolderOpenRounded'
import SearchIcon from '@mui/icons-material/SearchRounded'
import StopIcon from '@mui/icons-material/StopRounded'
import SparkleIcon from '@mui/icons-material/AutoAwesomeRounded'
import { useSweepwise } from '../store'
import { ui } from '../theme'
import { MonthsSelect } from './MonthsSelect'
import { ResultsCard } from './ResultsCard'
import { ResultsSummary, ScanningCard } from './ScanVisuals'
import { EmptyState, PageHeader } from './ui'

export function StalePanel() {
  const folder = useSweepwise((s) => s.folder)
  const busy = useSweepwise((s) => s.busy)
  const pickFolder = useSweepwise((s) => s.pickFolder)
  const scan = useSweepwise((s) => s.scanStale)
  const cancel = useSweepwise((s) => s.cancelScan)
  const items = useSweepwise((s) => s.lists.stale)
  const scanned = useSweepwise((s) => s.scanned.stale)

  return (
    <Box>
      <PageHeader
        overline="Pastas paradas"
        title="O que ninguém abre há meses"
        description="Escolha uma pasta, como Projetos ou Downloads. O app mostra as subpastas em que nenhum arquivo mudou no período."
      />

      <Paper sx={{ borderRadius: '20px', p: 2.5, mb: 3 }}>
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5} sx={{ alignItems: { md: 'center' } }}>
          <ButtonBase
            onClick={pickFolder}
            disabled={busy !== null}
            sx={{
              flex: 1,
              minWidth: 0,
              justifyContent: 'flex-start',
              gap: 1.5,
              px: 1.75,
              height: 44,
              borderRadius: '10px',
              border: `1px dashed ${folder ? alpha(ui.mint, 0.45) : ui.lineStrong}`,
              background: folder ? alpha(ui.mint, 0.05) : 'transparent',
              '&:hover': { borderColor: ui.mint }
            }}
          >
            <FolderIcon sx={{ color: folder ? ui.mint : ui.muted }} />
            <Typography noWrap title={folder ?? ''} sx={{ fontFamily: folder ? ui.mono : undefined, fontSize: 13.5, color: folder ? ui.text : ui.muted }}>
              {folder ?? 'Escolher pasta...'}
            </Typography>
          </ButtonBase>
          <MonthsSelect disabled={busy !== null} />
          {busy === 'stale' ? (
            <Button
              variant="outlined"
              startIcon={<StopIcon />}
              onClick={cancel}
              sx={{ minHeight: 42, borderColor: alpha(ui.danger, 0.5), color: ui.danger }}
            >
              Cancelar
            </Button>
          ) : (
            <Button
              variant="contained"
              startIcon={<SearchIcon />}
              onClick={scan}
              disabled={!folder || busy !== null}
              sx={{ minHeight: 42 }}
            >
              Procurar
            </Button>
          )}
        </Stack>
      </Paper>

      {busy === 'stale' && <ScanningCard title="Olhando as subpastas" detail={folder ?? undefined} />}

      {busy !== 'stale' && !scanned && (
        <EmptyState
          icon={<FolderIcon />}
          title="Escolha uma pasta para começar"
          text="Boas candidatas: a pasta de projetos, Downloads, Vídeos ou um disco de backup."
        />
      )}

      {busy !== 'stale' && scanned && items.length === 0 && (
        <EmptyState icon={<SparkleIcon />} title="Tudo em uso" text="Nenhuma subpasta parada há tanto tempo." />
      )}

      {busy !== 'stale' && items.length > 0 && (
        <>
          <ResultsSummary items={items} />
          <ResultsCard items={items} title="Subpastas paradas" description={folder ?? undefined} />
        </>
      )}
    </Box>
  )
}
