import { use } from 'react';
import { FlashContext } from './flashContext';

export function useFlash() {
  const value = use(FlashContext);
  if (!value) throw new Error('useFlash は FlashProvider の中で使ってください');
  return value;
}
