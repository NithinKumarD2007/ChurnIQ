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
import EmptyState from '../common/EmptyState';

function CustomTooltip({ active, payload, label, yUnit }) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload || {};
  const sampleCount = row.count ?? row.total;
  const isSmall = typeof sampleCount === 'number' && sampleCount > 0 && sampleCount < 15;

  return (
    <div
      style={{
        backgroundColor: '#FFFFFF',
        border: '1px solid #E5E7EB',
        borderRadius: '8px',
        padding: '8px 10px',
        fontSize: '12px',
        boxShadow: '0 2px 6px rgba(15, 23, 42, 0.08)',
      }}
    >
      <div style={{ fontWeight: 600, marginBottom: 4, color: '#172033' }}>
        {label}
        {typeof sampleCount === 'number' && (
          <span style={{ fontWeight: 400, color: '#667085', marginLeft: 6 }}>
            (n = {sampleCount.toLocaleString()})
          </span>
        )}
      </div>
      {payload.map((entry) => (
        <div key={entry.dataKey} style={{ color: entry.color || '#172033', marginTop: 2 }}>
          {entry.name}: <strong>{entry.value}{yUnit}</strong>
        </div>
      ))}
      {isSmall && (
        <div style={{ marginTop: 4, color: '#B54708', fontSize: '11px' }}>
          ⚠ Small sample (n &lt; 15)
        </div>
      )}
    </div>
  );
}

export default function BarMetricChart({
  data,
  xKey,
  bars,
  height = 280,
  emptyTitle = 'No chart data yet',
  emptyDescription = 'Connect historical or predicted records from the backend API to populate this chart.',
  yUnit = '',
  horizontal = false,
  yAxisWidth = 148,
  onBarClick,
}) {
  if (!data || data.length === 0) {
    return <EmptyState title={emptyTitle} description={emptyDescription} />;
  }

  const computedHeight = horizontal ? Math.max(height, data.length * 42 + 64) : height;

  return (
    <div style={{ width: '100%', height: computedHeight }}>
      <ResponsiveContainer width="100%" height="100%">
        {horizontal ? (
          <BarChart
            data={data}
            layout="vertical"
            margin={{ top: 8, right: 20, left: 8, bottom: 8 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" horizontal={false} />
            <XAxis
              type="number"
              tick={{ fontSize: 12, fill: '#667085' }}
              axisLine={{ stroke: '#E5E7EB' }}
              tickLine={false}
              unit={yUnit}
            />
            <YAxis
              type="category"
              dataKey={xKey}
              width={yAxisWidth}
              interval={0}
              tick={{ fontSize: 11.5, fill: '#344054' }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip content={<CustomTooltip yUnit={yUnit} />} />
            <Legend wrapperStyle={{ fontSize: '12px' }} />
            {bars.map((bar) => (
              <Bar
                key={bar.dataKey}
                dataKey={bar.dataKey}
                name={bar.name}
                fill={bar.color}
                radius={[0, 4, 4, 0]}
                style={onBarClick ? { cursor: 'pointer' } : undefined}
                onClick={onBarClick ? (entry) => onBarClick(entry?.payload || entry) : undefined}
              />
            ))}
          </BarChart>
        ) : (
          <BarChart data={data} margin={{ top: 8, right: 16, left: 0, bottom: 16 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" vertical={false} />
            <XAxis
              dataKey={xKey}
              interval={0}
              tick={{ fontSize: 11.5, fill: '#667085' }}
              axisLine={{ stroke: '#E5E7EB' }}
              tickLine={false}
            />
            <YAxis
              tick={{ fontSize: 12, fill: '#667085' }}
              axisLine={false}
              tickLine={false}
              unit={yUnit}
            />
            <Tooltip content={<CustomTooltip yUnit={yUnit} />} />
            <Legend wrapperStyle={{ fontSize: '12px' }} />
            {bars.map((bar) => (
              <Bar
                key={bar.dataKey}
                dataKey={bar.dataKey}
                name={bar.name}
                fill={bar.color}
                radius={[4, 4, 0, 0]}
                style={onBarClick ? { cursor: 'pointer' } : undefined}
                onClick={onBarClick ? (entry) => onBarClick(entry?.payload || entry) : undefined}
              />
            ))}
          </BarChart>
        )}
      </ResponsiveContainer>
    </div>
  );
}
