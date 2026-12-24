/** Group discussion's web app (M14), its own app. Read from env, like every other address here; "" when this site
 *  was built without one. /gd frames it, and Practise says when it is not open. */
export const GD_WEB: string =
  import.meta.env.VITE_GD_WEB_URL?.trim() || (import.meta.env.DEV ? "http://localhost:5214" : "");
