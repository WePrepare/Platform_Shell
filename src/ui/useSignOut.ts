import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { signOut } from "@ai/core";
import { writeEmail } from "../lib/account";
import { endSession } from "../lib/endSession";

export function useSignOut() {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function leave() {
    if (busy) return;
    setBusy(true);
    setError("");
    if (!(await endSession())) {
      setBusy(false);
      setError("Sign-out could not be confirmed. Check your connection and try again.");
      return;
    }
    writeEmail(null);
    signOut();
    navigate("/signin", { replace: true });
  }
  return { busy, error, leave };
}
