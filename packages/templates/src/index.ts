/** The official templates and the shared synonym dictionary. They ship with the app (plan 2.2 #20). */
import { synonymsSchema, type Template, templateSchema } from '@tampak/core';
import synonyms from '../synonyms.json' with { type: 'json' };
import tuitionPayments from '../templates/education/tuition-payments.json' with { type: 'json' };
import cashFlow from '../templates/finance/cash-flow.json' with { type: 'json' };
import menuSales from '../templates/fnb/menu-sales.json' with { type: 'json' };
import attendance from '../templates/hr/attendance.json' with { type: 'json' };
import stockInOut from '../templates/inventory/stock-in-out.json' with { type: 'json' };
import warehouseStock from '../templates/inventory/warehouse-stock.json' with { type: 'json' };
import branchSales from '../templates/sales/branch-sales.json' with { type: 'json' };
import dailySales from '../templates/sales/daily-sales.json' with { type: 'json' };

export const TEMPLATES: Template[] = [
  dailySales,
  branchSales,
  warehouseStock,
  stockInOut,
  cashFlow,
  attendance,
  menuSales,
  tuitionPayments,
].map((t) => templateSchema.parse(t));

export const SYNONYMS = synonymsSchema.parse(synonyms);
