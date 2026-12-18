import { Button, MenuItem, Stack, TextField, Typography } from '@mui/material'
import FolderIcon from '@mui/icons-material/FolderOutlined'
import SearchIcon from '@mui/icons-material/Search'
import { useFaxina } from '../store'
import { ResultsCard } from './ResultsCard'

const MONTH_OPTIONS = [3, 6, 12, 24]

export function StalePanel() {
  const folder = useFaxina((s) => s.folder)
  const months = useFaxina((s) => s.months)
  const busy = useFaxina((s) => s.busy)
  const pickFolder = useFaxina((s) => s.pickFolder)
  const setMonths = useFaxina((s) => s.setMonths)
  const scan = useFaxina((s) => s.scanStale)

  return (
    <Stack spacing={2}>
      <Typography color="text.secondary">
        Escolha uma pasta (Projetos, Downloads...). O Faxina mostra as subpastas que ninguém mexe há algum tempo.
      </Typography>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ alignItems: { sm: 'center' } }}>
        <Button variant="outlined" startIcon={<FolderIcon />} onClick={pickFolder} disabled={busy !== null}>
          Escolher pasta
        </Button>
        <Typography sx={{ flex: 1, minWidth: 0 }} noWrap title={folder ?? ''}>
          {folder ?? 'Nenhuma pasta escolhida'}
        </Typography>
        <TextField
          select
          size="small"
          label="Parada há mais de"
          value={months}
          onChange={(e) => setMonths(Number(e.target.value))}
          sx={{ width: 170 }}
        >
          {MONTH_OPTIONS.map((m) => (
            <MenuItem key={m} value={m}>
              {m < 12 ? `${m} meses` : m === 12 ? '1 ano' : `${m / 12} anos`}
            </MenuItem>
          ))}
        </TextField>
        <Button variant="contained" startIcon={<SearchIcon />} onClick={scan} disabled={!folder || busy !== null}>
          Procurar
        </Button>
      </Stack>
      <ResultsCard
        kind="stale"
        notScannedText="Escolha uma pasta e clique em Procurar."
        emptyText="Nenhuma subpasta parada há tanto tempo. Tudo em uso!"
      />
    </Stack>
  )
}
