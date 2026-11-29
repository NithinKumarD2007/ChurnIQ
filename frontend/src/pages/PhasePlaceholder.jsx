import Card from '../components/common/Card';
import StatusBadge from '../components/common/StatusBadge';

export default function PhasePlaceholder({ title, phase, description }) {
  return (
    <Card
      title={title}
      subtitle="Module scaffold ready for upcoming phase implementation"
      action={<StatusBadge variant="neutral">{phase}</StatusBadge>}
    >
      <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--color-text-secondary)', lineHeight: 1.6 }}>
        {description}
      </p>
    </Card>
  );
}
