// Visuais de varredura: o anel animado (enquanto procura) e o resumo
// do que foi encontrado (depois).
import type { ReactNode } from 'react'
import { Box, Button, Paper, Typography, alpha } from '@mui/material'
import ShieldIcon from '@mui/icons-material/VerifiedUserRounded'
import type { ScanItem, Safety } from '../../../shared/types'
import { formatBytes, totalSize, withoutNested } from '../../../shared/rules'
import { useSweepwise } from '../store'
import { ui } from '../theme'
import { GradientText, SAFETY } from './ui'

/** Anel girando com brilho, para mostrar que a varredura está rodando. */
export function ScanOrb({ size = 168, children }: { size?: number; children?: ReactNode }) {
  return (
    <Box
      sx={{
        position: 'relative',
        width: size,
        height: size,
        flexShrink: 0,
        '@keyframes sweepwiseSpin': { to: { transform: 'rotate(360deg)' } },
        '@keyframes sweepwisePulse': {
          '0%': { transform: 'scale(0.85)', opacity: 0.55 },
          '100%': { transform: 'scale(1.35)', opacity: 0 }
        }
      }}
    >
      {/* ondas saindo do centro */}
      {[0, 1].map((i) => (
        <Box
          key={i}
          sx={{
            position: 'absolute',
            inset: '18%',
            borderRadius: '50%',
            border: `1px solid ${alpha(ui.mint, 0.5)}`,
            animation: `sweepwisePulse 2.4s ease-out ${i * 1.2}s infinite`
          }}
        />
      ))}
      {/* trilho */}
      <Box sx={{ position: 'absolute', inset: 0, borderRadius: '50%', border: `2px solid rgba(255,255,255,0.06)` }} />
      {/* arco girando (degradê cônico com máscara de anel) */}
      <Box
        sx={{
          position: 'absolute',
          inset: 0,
          borderRadius: '50%',
          background: `conic-gradient(from 0deg, transparent 0deg, ${alpha(ui.mint, 0.0)} 40deg, ${ui.mint} 200deg, #a3e635 300deg, transparent 300deg)`,
          WebkitMask: 'radial-gradient(farthest-side, transparent calc(100% - 3px), #000 calc(100% - 2px))',
          mask: 'radial-gradient(farthest-side, transparent calc(100% - 3px), #000 calc(100% - 2px))',
          animation: 'sweepwiseSpin 1.6s linear infinite',
          filter: `drop-shadow(0 0 8px ${alpha(ui.mint, 0.6)})`
        }}
      />
      {/* miolo */}
      <Box
        sx={{
          position: 'absolute',
          inset: '12%',
          borderRadius: '50%',
          display: 'grid',
          placeItems: 'center',
          textAlign: 'center',
          background: `radial-gradient(circle at 50% 30%, ${alpha(ui.green, 0.14)}, ${ui.panel} 70%)`,
          border: `1px solid ${ui.line}`
        }}
      >
        {children}
      </Box>
    </Box>
  )
}

/** Cartão "procurando...": anel animado + o que está acontecendo. */
export function ScanningCard({
  title,
  detail,
  stats,
  action
}: {
  title: string
  detail?: string
  stats?: ReactNode
  action?: ReactNode
}) {
  return (
    <Paper
      sx={{
        borderRadius: '20px',
        p: { xs: 3, md: 4 },
        display: 'flex',
        alignItems: 'center',
        gap: 4,
        flexWrap: 'wrap',
        background: `radial-gradient(500px 240px at 15% 50%, ${alpha(ui.green, 0.1)}, transparent 70%), ${ui.panel}`
      }}
    >
      <ScanOrb>
        <Box>
          <Typography sx={{ fontSize: 11, letterSpacing: '0.14em', color: ui.mint, fontWeight: 700 }}>PROCURANDO</Typography>
        </Box>
      </ScanOrb>
      <Box sx={{ flex: 1, minWidth: 260 }}>
        <Typography variant="h5">{title}</Typography>
        {detail && (
          <Typography
            noWrap
            title={detail}
            sx={{ mt: 1, fontFamily: ui.mono, fontSize: 12.5, color: ui.muted, maxWidth: '100%' }}
          >
            {detail}
          </Typography>
        )}
        {stats && <Box sx={{ mt: 2.5 }}>{stats}</Box>}
        {action && <Box sx={{ mt: 3 }}>{action}</Box>}
      </Box>
    </Paper>
  )
}

/** Número pequeno com legenda, usado nos resumos. */
export function Metric({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <Box>
      <Typography sx={{ fontSize: 11.5, color: ui.faint, fontWeight: 600, letterSpacing: '0.06em' }}>
        {label.toUpperCase()}
      </Typography>
      <Typography sx={{ fontFamily: ui.mono, fontSize: 18, fontWeight: 600, color: color ?? ui.text, mt: 0.25 }}>
        {value}
      </Typography>
    </Box>
  )
}

/** Resumo do que foi encontrado: total grande, quanto é de cada selo e "marcar os seguros". */
export function ResultsSummary({ items }: { items: ScanItem[] }) {
  const setChecked = useSweepwise((s) => s.setChecked)
  // withoutNested: uma pasta e algo dentro dela contam uma vez só.
  const total = totalSize(withoutNested(items))
  const sum = (s: Safety) => totalSize(withoutNested(items.filter((i) => i.safety === s)))
  const sumAll = sum('safe') + sum('caution') + sum('decide')
  const safeIds = items.filter((i) => i.safety === 'safe').map((i) => i.id)

  // Barra dividida nas três cores
  const parts = (['safe', 'caution', 'decide'] as Safety[]).map((s) => ({ s, v: sumAll ? sum(s) / sumAll : 0 }))

  return (
    <Paper
      sx={{
        borderRadius: '20px',
        p: { xs: 2.5, md: 3.5 },
        mb: 3,
        position: 'relative',
        overflow: 'hidden',
        background: `radial-gradient(600px 220px at 0% 0%, ${alpha(ui.green, 0.12)}, transparent 70%), ${ui.panel}`
      }}
    >
      <Box sx={{ display: 'flex', alignItems: 'flex-end', gap: 4, flexWrap: 'wrap' }}>
        <Box sx={{ flex: 1, minWidth: 240 }}>
          <Typography sx={{ fontSize: 12, color: ui.muted, fontWeight: 600, letterSpacing: '0.1em' }}>
            DÁ PARA LIBERAR ATÉ
          </Typography>
          <Typography sx={{ fontSize: { xs: 44, md: 56 }, fontWeight: 700, letterSpacing: '-0.045em', lineHeight: 1.05 }}>
            <GradientText>{formatBytes(total)}</GradientText>
          </Typography>
          <Typography sx={{ color: ui.muted, fontSize: 14, mt: 0.5 }}>
            em {items.length} {items.length === 1 ? 'sugestão' : 'sugestões'}
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
          {(['safe', 'caution', 'decide'] as Safety[]).map((s) => (
            <Metric key={s} label={SAFETY[s].label} value={formatBytes(sum(s))} color={SAFETY[s].color} />
          ))}
        </Box>
      </Box>

      <Box sx={{ display: 'flex', gap: 0.5, height: 8, mt: 3 }}>
        {parts
          .filter((p) => p.v > 0)
          .map((p) => (
            <Box
              key={p.s}
              sx={{
                flex: p.v,
                borderRadius: 9,
                bgcolor: SAFETY[p.s].color,
                boxShadow: `0 0 12px ${alpha(SAFETY[p.s].color, 0.45)}`
              }}
            />
          ))}
      </Box>

      {safeIds.length > 0 && (
        <Box sx={{ mt: 3, display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
          <Button variant="contained" startIcon={<ShieldIcon />} onClick={() => setChecked(safeIds, true)}>
            Marcar só os seguros ({formatBytes(sum('safe'))})
          </Button>
          <Typography sx={{ fontSize: 13, color: ui.muted }}>
            Itens "Seguro" são recriados sozinhos pelos programas. Os outros, confira um por um.
          </Typography>
        </Box>
      )}
    </Paper>
  )
}
