// The API of GitHub for the planner, for the publishing and for the review of a round. An error has only the status and the kind of the call, never the text of GitHub.
const PAGE = 100;

export function github({ api, token, fetch }) {
  const call = async (method, path, { body, accept = 'application/vnd.github+json' } = {}) => {
    const response = await fetch(`${api}/${path}`, {
      method, headers: { authorization: `Bearer ${token}`, accept }, ...(body && { body: JSON.stringify(body) }),
    });
    if (!response.ok) throw new Error(`GitHub ${method}: HTTP ${response.status}`);
    return response;
  };
  const json = async (path, options) => (await call('GET', path, options)).json();

  return {
    // The runs created since a time, newest first, with every page: a part of them would make the spent minutes too low.
    async runs(repo, since) {
      const runs = [];
      for (let page = 1; ; page += 1) {
        const { workflow_runs: found } = await json(`repos/${repo}/actions/runs?per_page=${PAGE}&page=${page}&created=${encodeURIComponent(`>=${since}`)}`);
        runs.push(...found.map(shortRun));
        if (found.length < PAGE) return runs;
      }
    },
    runsOf: async (repo, workflow) => (await json(`repos/${repo}/actions/workflows/${workflow}/runs?per_page=${PAGE}`)).workflow_runs.map(shortRun),
    jobs: async (repo, runId) =>
      (await json(`repos/${repo}/actions/runs/${runId}/jobs?per_page=${PAGE}`)).jobs.map(({ name, conclusion }) => ({ runId, name, conclusion })),
    status: (repo) => json(`repos/${repo}/contents/status.json?ref=main`, { accept: 'application/vnd.github.raw+json' }),
    // The text of one file at a commit. The names of folders in the app have brackets.
    file: async (repo, path, commit) =>
      (await call('GET', `repos/${repo}/contents/${path.split('/').map(encodeURIComponent).join('/')}?ref=${commit}`, { accept: 'application/vnd.github.raw+json' })).text(),
    head: async (repo) => (await json(`repos/${repo}/commits/main`)).sha,
    // GitHub takes every input as a text.
    start: (repo, workflow, inputs = {}) => call('POST', `repos/${repo}/actions/workflows/${workflow}/dispatches`, { body: { ref: 'main', inputs } }),
    disable: (repo, workflow) => call('PUT', `repos/${repo}/actions/workflows/${workflow}/disable`),
  };
}

const shortRun = (run) => ({
  id: run.id, title: run.display_title, status: run.status, conclusion: run.conclusion,
  createdAt: run.created_at, startedAt: run.run_started_at, updatedAt: run.updated_at,
});
