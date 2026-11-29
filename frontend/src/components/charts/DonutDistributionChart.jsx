import {
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import EmptyState from '../common/EmptyState';

export default function DonutDistributionChart({
  data,
  nameKey = 'name',
  valueKey = 'value',
  height = 280,
  emptyTitle = 'No distribution data yet',
  emptyDescription = 'Distribution charts render from real records once connected to the API.',
}) {
  const hasValues = Array.isArray(data) && data.some((item) => Number(item[valueKey]) > 0);
  if (!hasValues) {
    return <EmptyState title={emptyTitle} description={emptyDescription} />;
  }

  return (
    <div style={{ width: '100%', height }}>
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={data}
            dataKey={valueKey}
            nameKey={nameKey}
            innerRadius={62}
            outerRadius={92}
            paddingAngle={2}
          >
            {data.map((entry, idx) => (
              <Cell key={entry[nameKey] || idx} fill={entry.color || '#0F766E'} />
            ))}
          </Pie>
          <Tooltip
            contentStyle={{
              backgroundColor: '#FFFFFF',
              borderColor: '#E5E7EB',
              borderRadius: '8px',
              fontSize: '12px',
            }}
          />
          <Legend wrapperStyle={{ fontSize: '12px' }} />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}
