import { useMemo } from 'react';
import { useBrowserMap } from '../../../../shared/mind-map/useBrowserMap';
import type { MapReply, MapUpdate } from '../../../../shared/mind-map/model';
import type { LoungeAttachmentManager } from '../../../../shared/lounge/attachmentManager';
import { authorizedFetch } from '../api';
import type { AuthSession } from '../types';

const owner = (session: AuthSession | null) => session ? JSON.stringify([session.baseUrl, session.email]) : '';
export function useWebMap(session: AuthSession | null, peers: LoungeAttachmentManager) {
  const scope = owner(session);
  const exchange = useMemo(() => scope ? async (input: MapUpdate): Promise<MapReply> => {
    const response = await authorizedFetch('/sync/mind-map', { method:'PUT',
      headers: { 'Content-Type':'application/json' }, body:JSON.stringify(input) }, current => {
      if (owner(current) !== scope) throw new Error('client.mindMap.pending');
    });
    if (!response.ok) throw new Error('client.mindMap.pending');
    return response.json();
  } : undefined, [scope]);
  return useBrowserMap(scope, peers, exchange, 'Web');
}
