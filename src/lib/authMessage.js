// Server faults (for example a failed email) arrive with an empty or meaningless message.
export const authMessage = (error) =>
  error.status >= 500 || !/[a-z]{3}/i.test(error.message ?? "")
    ? "The email could not be sent right now. Please try again later."
    : error.message
