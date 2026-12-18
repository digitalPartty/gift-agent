export interface ReasonParts {
  before: string;
  evidence: string;
  after: string;
}

/** Split a recommendation reason around the phrase that is grounded in the user's words. */
export function splitReason(reason: string, phrase: string): ReasonParts {
  const index = phrase ? reason.indexOf(phrase) : -1;
  if (index < 0) {
    return { before: reason, evidence: "", after: "" };
  }
  return {
    before: reason.slice(0, index),
    evidence: phrase,
    after: reason.slice(index + phrase.length),
  };
}
