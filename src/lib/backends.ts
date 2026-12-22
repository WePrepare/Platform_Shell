/**
 * Every backend the platform runs, for the System page.
 *
 * Read from module.json - the list start.bat starts and the HOME card checks -
 * rather than kept by hand. The hand-kept list this replaces stopped at eight
 * backends while the platform ran eighteen, so an operator watching System
 * never saw M11, M16, M20, M21, M22 or M24 go down (Deployment_Analysis
 * FINDINGS A4). A module added to module.json is on the page the same day.
 */
import manifest from "../../module.json" with { type: "json" };

export interface Backend {
  /** The /sys/<id>/... proxy prefix: "m06". */
  id: string;
  label: string;
  port: number;
  /** The module's own health path: most say /health, M07 says /api/health. */
  health: string;
}

interface Dependency {
  module: string;
  name: string;
  base_url: string;
  health_path?: string;
}

export const BACKENDS: Backend[] = (manifest.depends_on as Dependency[])
  .map((m) => ({
    id: m.module.toLowerCase(),
    label: `${m.module} · ${m.name}`,
    port: Number(new URL(m.base_url).port),
    health: m.health_path || "/health",
  }))
  .sort((a, b) => a.id.localeCompare(b.id));
