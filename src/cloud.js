// Entry point on Cloudflare. Each visitor gets their own Durable Object (a small private store),
// so nobody shares data and one visitor's changes run one at a time. It erases itself after a day.
import { tourVideo } from './tour-video.js';
import { DurableObject } from 'cloudflare:workers';
import worker, { cookieSid, createApp } from './worker.js';

const DAY = 86_400_000;

export class VisitorBox extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    let queue = Promise.resolve();
    const { storage } = ctx;
    this.app = createApp({
      newSid: (request) => request.headers.get('X-New-Visitor'),
      store: {
        get: async (key) => (await storage.get(key)) ?? null,
        set: async (key, value) => {
          if ((await storage.getAlarm()) === null) await storage.setAlarm(Date.now() + DAY);
          await storage.put(key, value);
        },
        delete: (key) => storage.delete(key),
        withLock: (key, fn) => {
          const run = queue.then(fn, fn);
          queue = run.catch(() => {});
          return run;
        },
      },
    });
  }

  fetch(request) {
    return this.app(request, this.env, this.ctx);
  }

  async alarm() {
    await this.ctx.storage.deleteAll();
  }
}

export default {
  async fetch(request, env, ctx) {
    if (new URL(request.url).pathname === '/tour.mp4') return tourVideo(request, env.ASSETS);
    if (!new URL(request.url).pathname.startsWith('/api/')) return worker.fetch(request, env, ctx);
    if (Number(request.headers.get('Content-Length')) > 10_000) return Response.json({ error: 'Too much data' }, { status: 413 });
    // The visitor may arrive with no cookie, or with one whose data has already been erased.
    const sid = cookieSid(request) || crypto.randomUUID();
    const headers = new Headers(request.headers);
    headers.set('X-New-Visitor', sid);
    try {
      return await env.VISITORS.get(env.VISITORS.idFromName(sid)).fetch(new Request(request, { headers }));
    } catch (err) {
      console.error(err);
      return Response.json({ error: 'Something went wrong in the demo. Try again.' }, { status: 500 });
    }
  },
};
