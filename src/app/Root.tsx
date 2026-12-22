import type { ReactNode } from 'react';
import { isFramed } from '../lib/frame';
import { FramedNotice } from './FramedNotice';

/** What every React entry point mounts: the page itself, or only the notice when it is in a frame. */
export function Root(props: { children: ReactNode }) {
  return isFramed() ? <FramedNotice /> : props.children;
}
