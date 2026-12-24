/**
 * The welcome's place in the browser history (src/lib/welcomeHistory.ts): the
 * browser's Back goes to the step before, not out of the app.
 *
 *   npm test
 */
import { createMemoryRouter } from "react-router-dom";
import { goTo, stepBack, viewOf, type WelcomeNavigate } from "../src/lib/welcomeHistory.ts";

const check = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  console.log(`${ok ? "PASS" : "FAIL"} ${name}: ${JSON.stringify(got)}${ok ? "" : " want " + JSON.stringify(want)}`);
  if (!ok) process.exitCode = 1;
};

/** A tab that was on Today and was sent to the welcome. */
function visit() {
  const router = createMemoryRouter(
    [
      { path: "/", element: null },
      { path: "/welcome", element: null },
    ],
    { initialEntries: ["/", "/welcome"], initialIndex: 1 },
  );
  const navigate = ((to: string | number, options?: object) =>
    typeof to === "number" ? router.navigate(to) : router.navigate(to, options)) as WelcomeNavigate;
  return {
    navigate,
    state: () => router.state.location.state,
    view: () => viewOf(router.state.location.state),
    path: () => router.state.location.pathname,
    browserBack: () => router.navigate(-1),
  };
}

check("a first visit is the first step", viewOf(null), { step: 0, done: false });
check("state from somewhere else is the first step", viewOf({ from: "/goals" }), { step: 0, done: false });

const a = visit();
await goTo(a.navigate, a.state(), { step: 1 });
await goTo(a.navigate, a.state(), { step: 2 });
await a.browserBack();
check("browser Back goes to the step before", [a.path(), a.view().step], ["/welcome", 1]);
await a.browserBack();
check("and then to the first step", [a.path(), a.view().step], ["/welcome", 0]);
await a.browserBack();
check("Back on the first step leaves, as before", a.path(), "/");

const b = visit();
await goTo(b.navigate, b.state(), { step: 1 });
await goTo(b.navigate, b.state(), { step: 2 });
await stepBack(b.navigate, b.state());
check("the page's own Back goes to the step before", b.view().step, 1);
await b.browserBack();
check("and adds no extra history", b.view().step, 0);

const c = visit();
await goTo(c.navigate, c.state(), { step: 1 });
await goTo(c.navigate, c.state(), { step: 1, done: true });
check("the finish sheet is its own entry", c.view(), { step: 1, done: true });
await c.browserBack();
check("Back from the sheet returns to the last step", c.view(), { step: 1, done: false });

const d = visit();
await goTo(d.navigate, d.state(), { step: 1 });
await goTo(d.navigate, d.state(), { step: 2, done: true });
await goTo(d.navigate, d.state(), { step: 0 }); // Edit, from the sheet
await goTo(d.navigate, d.state(), { step: 1 });
await stepBack(d.navigate, d.state());
await stepBack(d.navigate, d.state());
check("after Edit, the page's Back stays on the first step", d.view(), { step: 0, done: false });
await d.browserBack();
check("and browser Back returns to the sheet", d.view().done, true);

const e = visit();
await goTo(e.navigate, e.state(), { step: 2, done: true });
await goTo(e.navigate, e.state(), { step: 2 }); // Edit, landing mid-way
await stepBack(e.navigate, e.state());
check("after Edit mid-way, the page's Back goes to the step before, not the sheet", e.view(), { step: 1, done: false });
