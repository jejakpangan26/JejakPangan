import TandaStatus from '../ui/TandaStatus';
import { getStatusLabel, nadaStatus } from '../../utils/batchStatus';
import TandaUji from './TandaUji';

// Status batch di layar admin dan pabrik. Layar distributor masih memakai
// StatusPill.
export default function StatusBatch({ batch }) {
  const status = <TandaStatus nada={nadaStatus(batch.status)} label={batch.statusLabel ?? getStatusLabel(batch.status)} />;
  if (!batch.isTest) return status;
  return (
    <span className="inline-flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
      {status}
      <TandaUji />
    </span>
  );
}
