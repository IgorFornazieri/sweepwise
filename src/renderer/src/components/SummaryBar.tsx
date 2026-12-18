// Barra do topo: quanto está marcado e o botão de limpar (com confirmação).
import { useState } from 'react'
import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  Paper,
  Stack,
  Typography
} from '@mui/material'
import DeleteSweepIcon from '@mui/icons-material/DeleteSweepOutlined'
import { formatBytes, totalSize } from '../../../shared/rules'
import { selectedItems, useFaxina } from '../store'

export function SummaryBar() {
  // Lemos cada pedaço da store separado e calculamos a seleção aqui.
  // (Um seletor que devolve lista nova a cada chamada faria o React redesenhar sem parar.)
  const lists = useFaxina((s) => s.lists)
  const selected = useFaxina((s) => s.selected)
  const busy = useFaxina((s) => s.busy)
  const clean = useFaxina((s) => s.clean)
  const [confirmOpen, setConfirmOpen] = useState(false)

  const items = selectedItems({ lists, selected })
  const size = totalSize(items)
  // Itens que pedem atenção: vale lembrar antes de confirmar.
  const decide = items.filter((i) => i.safety === 'decide').length
  const caution = items.filter((i) => i.safety === 'caution').length

  return (
    <Paper sx={{ p: 2.5, mb: 3, bgcolor: 'primary.main', color: 'primary.contrastText' }}>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ alignItems: { sm: 'center' } }}>
        <div style={{ flex: 1 }}>
          <Typography variant="overline" sx={{ opacity: 0.8 }}>
            Marcado para limpar
          </Typography>
          <Typography variant="h4" sx={{ fontWeight: 700 }}>
            {formatBytes(size)}
          </Typography>
          <Typography variant="body2" sx={{ opacity: 0.85 }}>
            {items.length === 0 ? 'Marque itens nas listas abaixo.' : `${items.length} item(ns) selecionado(s)`}
          </Typography>
        </div>
        <Button
          variant="contained"
          color="secondary"
          size="large"
          startIcon={<DeleteSweepIcon />}
          disabled={items.length === 0 || busy !== null}
          onClick={() => setConfirmOpen(true)}
        >
          {busy === 'clean' ? 'Limpando...' : 'Mover para a Lixeira'}
        </Button>
      </Stack>

      <Dialog open={confirmOpen} onClose={() => setConfirmOpen(false)}>
        <DialogTitle>Mover {formatBytes(size)} para a Lixeira?</DialogTitle>
        <DialogContent>
          <DialogContentText>
            {items.length} item(ns) vão para a Lixeira do Windows. Dá para restaurar de lá se precisar. O espaço só é
            liberado de verdade quando você esvaziar a Lixeira.
          </DialogContentText>
          {decide > 0 && (
            <DialogContentText sx={{ mt: 1.5, color: 'text.primary' }}>
              {decide} item(ns) marcados como "Você decide": pastas e arquivos pessoais. Confira se não tem nada
              importante.
            </DialogContentText>
          )}
          {caution > 0 && (
            <DialogContentText sx={{ mt: 1.5 }}>
              {caution} item(ns) com "Atenção": funcionam depois, mas algo fica mais lento na primeira vez.
            </DialogContentText>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmOpen(false)}>Cancelar</Button>
          <Button
            variant="contained"
            onClick={() => {
              setConfirmOpen(false)
              clean()
            }}
          >
            Mover para a Lixeira
          </Button>
        </DialogActions>
      </Dialog>
    </Paper>
  )
}
