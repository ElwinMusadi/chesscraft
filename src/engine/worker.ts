import { search, type SearchOptions } from './search';

self.onmessage = (event: MessageEvent<{ id: number; fen: string; options?: SearchOptions }>) => {
  const { id, fen, options } = event.data;
  self.postMessage({ id, ...search(fen, options) });
};
