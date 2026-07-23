import { HireMastersManagerV2 } from '@/components/hire/hire-masters-manager-v2';
import { listHireMasterRegistry } from '@/modules/hire';

export default function HireMastersPage() {
  const registry = listHireMasterRegistry();

  return (
    <div className="space-y-6">
      <HireMastersManagerV2 registry={registry} />
    </div>
  );
}
