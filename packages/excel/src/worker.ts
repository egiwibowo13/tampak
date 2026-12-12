import type { ExcelReader } from '@tampak/core';
import { expose } from 'comlink';
import { readWorkbook } from './read';

const reader: ExcelReader = { readWorkbook };
expose(reader);
