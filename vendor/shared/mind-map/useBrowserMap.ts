import { useEffect, useMemo } from 'react';
import { randomUUID } from '../crypto/randomUUID';
import type { LoungeAttachmentManager } from '../lounge/attachmentManager';
import { displayText } from '../localization/messages';
import { browserMapAssets } from './browserAssets';
import { MapController } from './controller';
import { bindMapAssets } from './transfer';
import type { MapUpdate, MapReply } from './model';

export function useBrowserMap(scope: string, peers: LoungeAttachmentManager,
  exchange: ((input: MapUpdate) => Promise<MapReply>) | undefined, platform: string) {
  const controller = useMemo(() => {
    const key = 'remoteai.mind-map.device';
    let device = platform + '-' + randomUUID().slice(0, 12);
    try {
      device = localStorage.getItem(key) || device;
      localStorage.setItem(key, device);
    } catch {
      // Storage-restricted browser sessions can still navigate to other Discover tools.
    }
    return new MapController({ scope, device, peers, exchange, assets: browserMapAssets(scope),
      root: displayText('client.mindMap.root'), read: key => localStorage.getItem(key),
      write: (key, text) => localStorage.setItem(key, text) });
  }, [scope, peers, exchange, platform]);
  useEffect(() => bindMapAssets(peers, controller.options.assets), [peers, controller]);
  return controller;
}
