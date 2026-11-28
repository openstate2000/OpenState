// Pages render a plain "temporarily unavailable" view when the database cannot
// be reached, instead of relying on the client-side error boundary, which shows
// nothing without JavaScript. Details go to the server log only (NFR-003).
export const UNAVAILABLE = Symbol("unavailable");

export async function load<T>(read: () => Promise<T>): Promise<T | typeof UNAVAILABLE> {
  try {
    return await read();
  } catch (error) {
    console.error("data load failed", error);
    return UNAVAILABLE;
  }
}
