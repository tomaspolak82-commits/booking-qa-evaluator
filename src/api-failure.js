// What a failed call of a model means (rules R8 and R18). `status` is the code of the failure, null when no answer came.
// An outage may be repeated. Everything else, also a code nobody expects, needs a person.
export function apiFailure(status) {
  const outage = status === null || status === 408 || status === 429 || (Number.isInteger(status) && status >= 500 && status <= 599);
  return outage ? 'api_unavailable' : 'config_error';
}
