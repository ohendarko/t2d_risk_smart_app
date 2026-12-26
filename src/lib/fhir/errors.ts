export interface FhirProblem {
  message: string;
  /** True when signing in again is the way forward. */
  signInAgain: boolean;
}

export function statusOf(error: unknown): number | null {
  const status = (error as { status?: unknown } | null)?.status;
  return typeof status === "number" ? status : null;
}

/**
 * A readable message for a failed FHIR request. The original error text holds the request
 * URL, which contains patient ids, so it is not shown or logged.
 */
export function describeFhirError(error: unknown): FhirProblem {
  if (
    error instanceof FilterNotSupportedError ||
    error instanceof UnexpectedAnswerError
  ) {
    return { message: error.message, signInAgain: false };
  }
  const status = statusOf(error);
  if (status === 401) {
    return {
      message: "Your session has expired. Sign in again to continue.",
      signInAgain: true,
    };
  }
  if (status === 403) {
    return {
      message: "Your sign-in does not allow access to these records.",
      signInAgain: false,
    };
  }
  if (status !== null) {
    return {
      message: `The FHIR server could not answer (status ${status}).`,
      signInAgain: false,
    };
  }
  return {
    message: "The FHIR server could not be reached. Check your connection.",
    signInAgain: false,
  };
}

/** The server answered successfully, but not with the patients or a clear "none". */
export class UnexpectedAnswerError extends Error {
  constructor() {
    super("The FHIR server answered, but did not return a patient list.");
    this.name = "UnexpectedAnswerError";
  }
}

export class FilterNotSupportedError extends Error {
  constructor() {
    super(
      'This FHIR server cannot filter by diagnosis. Untick "Type 2 diabetes only" to see all patients.',
    );
    this.name = "FilterNotSupportedError";
  }
}
