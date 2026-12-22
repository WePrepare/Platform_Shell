// Temporary: shows the roadmap on its own, with sample progress. Delete with rm-preview.html.
import { StrictMode, useState } from "react";
import { createRoot } from "react-dom/client";

import "./src/theme.css";
import { EMPTY_PROGRESS, Roadmap, type ProgrammeId, type Progress } from "./src/roadmap";

document.documentElement.dataset.theme = "light";

function Preview() {
  const [progress, setProgress] = useState<Progress>(EMPTY_PROGRESS);
  const [programme, setProgramme] = useState<ProgrammeId>("cse");
  return (
    <main style={{ maxWidth: 1240, margin: "0 auto", padding: 24 }}>
      <Roadmap progress={progress} onChange={setProgress} programme={programme} onProgramme={setProgramme} />
    </main>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Preview />
  </StrictMode>,
);
