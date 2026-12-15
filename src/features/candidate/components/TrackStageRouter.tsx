import { lazy, Suspense } from 'react';
import type { SprintTrackId } from '../../../stores/useSprintSession';

const CodeTrackStage = lazy(() => import('./tracks/CodeTrackStage'));
const DesignCanvasStage = lazy(() => import('./tracks/DesignCanvasStage'));
const DataTrackStage = lazy(() => import('./tracks/DataTrackStage'));
const StructuredOpsStage = lazy(() => import('./tracks/StructuredOpsStage'));

export function TrackStageRouter({ track }: { track: SprintTrackId }) {
  return (
    <Suspense
      fallback={
        <div className="flex h-full items-center justify-center bg-white text-xs text-slate-500">
          Initializing interactive workspace...
        </div>
      }
    >
      {(track === 'frontend' || track === 'backend' || track === 'cybersecurity') && (
        <CodeTrackStage track={track} />
      )}
      {track === 'uiux' && <DesignCanvasStage />}
      {(track === 'data-analysis' || track === 'data-science') && (
        <DataTrackStage track={track} />
      )}
      {(track === 'product-management' || track === 'virtual-assistance') && (
        <StructuredOpsStage track={track} />
      )}
    </Suspense>
  );
}