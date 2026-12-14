import { buildDetail, buildTerrainChunk } from './chunkBuilder';

export type ChunkJob = { id: number; type: 'terrain'; cx: number; cz: number; seg: number } | { id: number; type: 'detail'; cx: number; cz: number };

const post = (msg: unknown, transfer: Transferable[]) => (self as unknown as Worker).postMessage(msg, transfer);

self.onmessage = (e: MessageEvent<ChunkJob>) => {
  const job = e.data;
  if (job.type === 'terrain') {
    const d = buildTerrainChunk(job.cx, job.cz, job.seg);
    const t: Transferable[] = [d.positions.buffer, d.normals.buffer, d.colors.buffer, d.index.buffer];
    if (d.water) t.push(d.water.positions.buffer, d.water.uvs.buffer, d.water.index.buffer);
    post({ id: job.id, data: d }, t);
  } else {
    const d = buildDetail(job.cx, job.cz);
    const t: Transferable[] = [];
    for (const s of [d.conifers, d.broadleaf, d.walls, d.roofs]) t.push(s.matrices.buffer, s.colors.buffer);
    post({ id: job.id, data: d }, t);
  }
};
