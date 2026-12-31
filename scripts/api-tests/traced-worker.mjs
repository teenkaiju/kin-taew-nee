import worker from "../../worker/index.ts";

export default {
  ...worker,
  async fetch(request, env, ctx) {
    const { method, url } = request;
    const res = await worker.fetch(request, env, ctx);
    globalThis.__apiCall?.(method, url, res.status);
    return res;
  },
};
