import { Link as RouterLink } from 'react-router';
import { Box, Button, Card, CardContent, Stack, Typography } from '@mui/material';
import SpaceDashboardRounded from '@mui/icons-material/SpaceDashboardRounded';
import RadarRounded from '@mui/icons-material/RadarRounded';
import TravelExploreRounded from '@mui/icons-material/TravelExploreRounded';

export default function NotFoundPage() {
  return (
    <Box sx={{ display: 'grid', placeItems: 'center', py: { xs: 4, md: 10 } }}>
      <Card sx={{ maxWidth: 480, width: '100%', textAlign: 'center' }}>
        <CardContent sx={{ p: { xs: 3, sm: 5 } }}>
          <Box
            sx={(t) => ({
              width: 72,
              height: 72,
              mx: 'auto',
              mb: 2,
              borderRadius: '50%',
              display: 'grid',
              placeItems: 'center',
              color: t.vars.palette.primary.main,
              bgcolor: `rgba(${t.vars.palette.primary.mainChannel} / 0.1)`,
            })}
          >
            <TravelExploreRounded sx={{ fontSize: 36 }} />
          </Box>
          <Typography className="tnum" sx={{ fontSize: '3rem', fontWeight: 800, letterSpacing: '-0.04em', lineHeight: 1, color: 'primary.main' }}>
            404
          </Typography>
          <Typography variant="h5" component="h1" sx={{ mt: 1.5 }}>
            This page doesn't exist
          </Typography>
          <Typography color="text.secondary" sx={{ mt: 1, mb: 3 }}>
            The link may be outdated or mistyped. Let's get you back on track.
          </Typography>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ justifyContent: 'center' }}>
            <Button component={RouterLink} to="/" variant="contained" startIcon={<SpaceDashboardRounded />}>
              Go to Overview
            </Button>
            <Button component={RouterLink} to="/radar" variant="outlined" color="inherit" startIcon={<RadarRounded />}>
              Open Job Radar
            </Button>
          </Stack>
        </CardContent>
      </Card>
    </Box>
  );
}
