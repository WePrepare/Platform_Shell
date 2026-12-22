/** The System design canvas (M08), its own app. Read from env, like every other address here;
 *  /system-design frames it and the System page checks it. */
export const SDC_WEB: string =
  import.meta.env.VITE_SDC_URL?.trim() || (import.meta.env.DEV ? "http://127.0.0.1:8787" : "");
