import axios from 'axios';

// Turns any error into text for the user. The API always sends { error: { code, message } }.
export function getErrorMessage(err: unknown): string {
  if (axios.isAxiosError(err)) {
    const apiMessage = err.response?.data?.error?.message;
    if (typeof apiMessage === 'string') return apiMessage;
    if (!err.response) return 'Cannot reach the server. Please try again.';
  }
  return 'Something went wrong';
}
