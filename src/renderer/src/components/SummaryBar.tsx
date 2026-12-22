// Barra flutuante no rodapé: aparece quando algo está marcado, mostra o total
// e o botão de limpar (com confirmação).
import { useState } from 'react'
import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Slide, Typography, alpha } from '@mui/material'
import DeleteSweepIcon from '@mui/icons-material/DeleteSweepRounded'
import { formatBytes, totalSize } from '../../../shared/rules'
import type { Safety } from '../../../shared/types'
import { selectedItems, useSweepwise } from '../store'
import { ui } from '../theme'
import { GradientText, SAFETY, SAFETY_ORDER } from './ui'

const COUNT_TEXT: Record<Safety, (n: number) => string> = {
  safe: (n) => (n === 1 ? '1 seguro' : `${n} seguros`),
  caution: (n) => `${n} com atenção`,
  decide: (n) => `${n} para você decidir`
}

export function SummaryBar() {
  // Lemos cada pedaço da store separado e calculamos a seleção aqui.
  // (Um seletor que devolve lista nova a cada chamada faria o React redesenhar sem parar.)
  const lists = useSweepwise((s) => s.lists)
  const selected = useSweepwise((s) => s.selected)
  const busy = useSweepwise((s) => s.busy)
  const clean = useSweepwise((s) => s.clean)
  const setChecked = useSweepwise((s) => s.setChecked)
  const [confirmOpen, setConfirmOpen] = useState(false)

  const items = selectedItems({ lists, selected })
  const size = totalSize(items)
  const bySafety = (s: Safety) => items.filter((i) => i.safety === s)

  return (
    <>
      <Slide direction="up" in={items.length > 0 || busy === 'clean'} mountOnEnter unmountOnExit>
        <Box
          role="region"
          aria-label="Seleção"
          sx={{
            position: 'absolute',
            left: '50%',
            bottom: 24,
            transform: 'translateX(-50%) !important',
            zIndex: 10,
            width: 'min(720px, calc(100% - 48px))',
            display: 'flex',
            alignItems: 'center',
            gap: 2.5,
            pl: 3,
            pr: 1.25,
            py: 1.25,
            borderRadius: '18px',
            background: alpha(ui.raised, 0.82),
            backdropFilter: 'blur(18px) saturate(1.4)',
            border: `1px solid ${ui.lineStrong}`,
            boxShadow: `0 24px 60px -12px rgba(0,0,0,0.7), 0 0 0 1px ${alpha(ui.mint, 0.08)}`
          }}
        >
          <Box sx={{ minWidth: 0 }}>
            <Typography sx={{ fontSize: 11, color: ui.muted, fontWeight: 600, letterSpacing: '0.08em' }}>
              MARCADO PARA LIMPAR
            </Typography>
            <Typography sx={{ fontSize: 26, fontWeight: 700, letterSpacing: '-0.03em', lineHeight: 1.15 }}>
              <GradientText>{formatBytes(size)}</GradientText>
            </Typography>
          </Box>
          <Box sx={{ display: 'flex', gap: 1.5, flex: 1, flexWrap: 'wrap' }}>
            {SAFETY_ORDER.map((s) => {
              const n = bySafety(s).length
              if (n === 0) return null
              return (
                <Box key={s} sx={{ display: 'flex', alignItems: 'center', gap: 0.75, fontSize: 12.5, color: ui.muted }}>
                  <Box sx={{ width: 7, height: 7, borderRadius: 9, bgcolor: SAFETY[s].color }} />
                  {COUNT_TEXT[s](n)}
                </Box>
              )
            })}
          </Box>
          <Button variant="text" onClick={() => setChecked(selected, false)} disabled={busy !== null}>
            Desmarcar
          </Button>
          <Button
            variant="contained"
            size="large"
            startIcon={<DeleteSweepIcon />}
            disabled={items.length === 0 || busy !== null}
            onClick={() => setConfirmOpen(true)}
            sx={{ minHeight: 46, px: 2.5, borderRadius: '12px' }}
          >
            {busy === 'clean' ? 'Limpando...' : 'Mover para a Lixeira'}
          </Button>
        </Box>
      </Slide>

      <Dialog open={confirmOpen} onClose={() => setConfirmOpen(false)} maxWidth="xs" fullWidth>
        <DialogContent sx={{ pt: 4, px: 4 }}>
          <Box
            sx={{
              width: 52,
              height: 52,
              borderRadius: '16px',
              display: 'grid',
              placeItems: 'center',
              mb: 2.5,
              color: ui.mint,
              background: alpha(ui.mint, 0.1),
              border: `1px solid ${alpha(ui.mint, 0.25)}`
            }}
          >
            <DeleteSweepIcon />
          </Box>
          <DialogTitle variant="h5" sx={{ p: 0 }}>
            Mover {formatBytes(size)} para a Lixeira?
          </DialogTitle>
          <Typography color="text.secondary" sx={{ mt: 1.5 }}>
            {items.length} item(ns) vão para a Lixeira do Windows. Dá para restaurar de lá se precisar. O espaço só é
            liberado de verdade quando você esvaziar a Lixeira.
          </Typography>
          {bySafety('decide').length > 0 && (
            <Typography sx={{ mt: 2, p: 1.5, borderRadius: '10px', fontSize: 14, bgcolor: alpha(ui.lilac, 0.08), border: `1px solid ${alpha(ui.lilac, 0.2)}` }}>
              {bySafety('decide').length} item(ns) marcados como "Você decide": pastas e arquivos pessoais. Confira se
              não tem nada importante:
              <Box component="ul" sx={{ m: 0, mt: 1, pl: 2.5, maxHeight: 132, overflowY: 'auto' }}>
                {bySafety('decide').map((i) => (
                  <Box component="li" key={i.id} title={i.path} sx={{ fontSize: 13, overflowWrap: 'anywhere' }}>
                    <b>{i.label}</b> <Box component="span" sx={{ color: ui.muted }}>({formatBytes(i.sizeBytes)})</Box>
                  </Box>
                ))}
              </Box>
            </Typography>
          )}
          {bySafety('caution').length > 0 && (
            <Typography sx={{ mt: 1.5, p: 1.5, borderRadius: '10px', fontSize: 14, bgcolor: alpha(ui.amber, 0.07), border: `1px solid ${alpha(ui.amber, 0.2)}` }}>
              {bySafety('caution').length} item(ns) com "Atenção": funcionam depois, mas algo fica mais lento na
              primeira vez.
            </Typography>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 4, pb: 3.5, pt: 2, gap: 1 }}>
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
    </>
  )
}
