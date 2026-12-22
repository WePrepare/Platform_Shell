/** Do not show a successful sign-out while the HTTP-only session is still valid. */
export async function endSession(request: typeof fetch = fetch): Promise<boolean> {
  try {
    const response = await request("/auth/signout", {
      method: "POST",
      credentials: "same-origin",
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
    });
    return response.ok && (await response.json()).signed_out === true;
  } catch {
    return false;
  }
}
