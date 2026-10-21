import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

import { formatMonth } from '../../utils/date';
import { formatCurrency } from '../../utils/money';
import type { FinancialProjection } from './finance.types';

export function ProjectionChart({ months }: { months: FinancialProjection['months'] }) {
  const chartData = months.map((month) => ({
    ...month,
    label: formatMonth(month.month).replace(/ de \d{4}$/, ''),
  }));

  return (
    <div className="h-72 min-w-0" role="img" aria-label="Gráfico da projeção financeira">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={chartData} margin={{ top: 12, right: 4, left: 4, bottom: 0 }}>
          <CartesianGrid strokeDasharray="4 4" vertical={false} stroke="#e2e8f0" />
          <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fontSize: 11 }} />
          <YAxis hide />
          <Tooltip
            formatter={(value) => formatCurrency(Number(value))}
            labelFormatter={(_label, payload) =>
              payload[0]?.payload.month ? formatMonth(String(payload[0].payload.month)) : ''
            }
            cursor={{ fill: '#f8fafc' }}
          />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          <Bar dataKey="totalCommitted" name="Comprometido" fill="#fb7185" radius={[5, 5, 0, 0]} />
          <Bar
            dataKey="estimatedAvailable"
            name="Disponível"
            fill="#0f766e"
            radius={[5, 5, 0, 0]}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
