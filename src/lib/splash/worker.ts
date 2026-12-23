import { hang, type Order, type Start } from './sail.ts';

let sail: ReturnType<typeof hang> | undefined;
self.onmessage = ({ data }: MessageEvent<Start | Order>) => {
  if (!('canvas' in data)) return sail?.order(data);
  try { sail = hang(data, (news) => self.postMessage(news)); } catch { self.postMessage('no'); }
};
