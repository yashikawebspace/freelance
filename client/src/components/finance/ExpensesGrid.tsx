import { memo, useMemo } from 'react';
import { Box, Chip, IconButton, Stack, Tooltip, Typography } from '@mui/material';
import { DataGrid, type GridColDef } from '@mui/x-data-grid';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import CheckCircleRounded from '@mui/icons-material/CheckCircleRounded';
import ReceiptRounded from '@mui/icons-material/ReceiptRounded';
import type { ExpenseDTO } from '@fos/shared';
import { formatINRWhole, formatShortDate, formatUSD, isSafeHttpUrl } from '../../lib/format.ts';
import { EXPENSE_LABEL } from './labels.ts';

export const ExpensesGrid = memo(function ExpensesGrid({
  rows,
  loading,
  onDelete,
}: {
  rows: ExpenseDTO[];
  loading: boolean;
  onDelete: (e: ExpenseDTO) => void;
}) {
  const columns = useMemo<GridColDef<ExpenseDTO>[]>(
    () => [
      {
        field: 'date',
        headerName: 'Date',
        width: 96,
        valueFormatter: (v: string) => formatShortDate(v),
      },
      {
        field: 'title',
        headerName: 'Expense',
        flex: 1,
        minWidth: 220,
        renderCell: ({ row }) => (
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', height: '100%', minWidth: 0 }}>
            <Typography variant="body2" noWrap sx={{ fontWeight: 600 }}>
              {row.title}
            </Typography>
            {row.connectsAddedToWallet > 0 && <Chip size="small" color="warning" variant="outlined" label={`+${row.connectsAddedToWallet} Connects`} />}
            {isSafeHttpUrl(row.receiptUrl) && (
              <Tooltip title="Open receipt">
                <IconButton size="small" component="a" href={row.receiptUrl} target="_blank" rel="noopener noreferrer" aria-label={`Receipt for ${row.title}`}>
                  <ReceiptRounded fontSize="small" />
                </IconButton>
              </Tooltip>
            )}
          </Stack>
        ),
      },
      {
        field: 'category',
        headerName: 'Category',
        width: 190,
        valueFormatter: (v: ExpenseDTO['category']) => EXPENSE_LABEL[v] ?? v,
        renderCell: ({ row }) => <Chip size="small" variant="outlined" label={EXPENSE_LABEL[row.category] ?? row.category} />,
      },
      {
        field: 'totalAmountPaise',
        headerName: 'Total (incl. GST)',
        width: 170,
        align: 'right',
        headerAlign: 'right',
        renderCell: ({ row }) => (
          <Box sx={{ textAlign: 'right', lineHeight: 1.25, display: 'flex', flexDirection: 'column', justifyContent: 'center', height: '100%' }}>
            <Typography variant="body2" className="tnum" sx={{ fontWeight: 700 }}>
              {formatINRWhole(row.totalAmountPaise)}
            </Typography>
            <Typography variant="caption" color="text.secondary" className="tnum">
              ≈ {formatUSD(row.totalAmountCents)}
            </Typography>
          </Box>
        ),
      },
      {
        field: 'isTaxDeductible',
        headerName: 'Deductible',
        width: 104,
        align: 'center',
        headerAlign: 'center',
        renderCell: ({ value }) =>
          value ? <CheckCircleRounded fontSize="small" color="success" aria-label="Tax deductible" /> : <Typography variant="caption" color="text.secondary">No</Typography>,
      },
      {
        field: 'actions',
        headerName: '',
        width: 64,
        sortable: false,
        filterable: false,
        disableColumnMenu: true,
        align: 'right',
        renderCell: ({ row }) => (
          <Tooltip title="Delete expense">
            <IconButton size="small" aria-label={`Delete ${row.title}`} onClick={() => onDelete(row)} sx={{ '&:hover': { color: 'error.main' } }}>
              <DeleteOutlineRounded fontSize="small" />
            </IconButton>
          </Tooltip>
        ),
      },
    ],
    [onDelete],
  );

  return (
    <DataGrid
      rows={rows}
      columns={columns}
      loading={loading}
      autoHeight
      rowHeight={56}
      initialState={{ pagination: { paginationModel: { pageSize: 25 } } }}
      pageSizeOptions={[10, 25, 50, 100]}
      disableColumnMenu
      sx={{ '& .MuiDataGrid-cell': { display: 'flex', alignItems: 'center' } }}
      localeText={{ noRowsLabel: 'No expenses logged' }}
    />
  );
});
