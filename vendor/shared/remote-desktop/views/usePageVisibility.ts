import { useEffect, useState } from 'react';

export function usePageVisibility(owner = document) {
  const [visible, setVisible] = useState(() => owner.visibilityState === 'visible');
  useEffect(() => {
    const update = () => setVisible(owner.visibilityState === 'visible');
    owner.addEventListener('visibilitychange', update);
    return () => owner.removeEventListener('visibilitychange', update);
  }, [owner]);
  return visible;
}
