export function createTrafficController(traffic) {
  return {
    latest(_request, response) {
      response.json(traffic.latest());
    },
    async validation(_request, response) {
      response.json(await traffic.validation());
    },
    async availability(_request, response) {
      const ai = await traffic.availability();
      response.status(ai.status === 'ready' ? 200 : 503).json(ai);
    },
    async submit(request, response) {
      const job = await traffic.submit(request);
      response.location(`/api/traffic/jobs/${job.id}`).status(202).json(job);
    },
    async status(request, response) {
      response.json(await traffic.status(request.params.id));
    },
    async result(request, response) {
      response.json(await traffic.result(request.params.id));
    },
    async artifact(request, response, next) {
      const { path, filename, contentType } = await traffic.artifact(request.params.id, request.params.name);
      if (!['preview', 'playback'].includes(request.params.name)) response.attachment(filename);
      response.type(contentType).sendFile(path, (error) => {
        if (!error) return;
        if (!response.headersSent) response.removeHeader('Content-Disposition');
        next(error);
      });
    },
  };
}
