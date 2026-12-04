import type {Circuit} from './circuit';
import {docklands} from './track';
import {paintWorld} from '../art/world';

export interface TrackPack { circuit:Circuit; paint:()=>HTMLCanvasElement }
export const tracks:Record<string,TrackPack>={
  docklands:{circuit:docklands,paint:paintWorld}
};
