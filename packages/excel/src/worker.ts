import type { PembacaExcel } from '@tampak/core';
import { expose } from 'comlink';
import { readWorkbook } from './baca';

const pembaca: PembacaExcel = { readWorkbook };
expose(pembaca);
