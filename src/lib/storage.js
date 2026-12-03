import { useCallback, useEffect, useRef, useState } from "react";
import { isAbort } from "./api.js";

function read(key, fallback) {
  try {
    const stored = localStorage.getItem(key);
    return stored ? JSON.parse(stored) : fallback;
  } catch {
    return fallback;
  }
}

/** État React persistant dans le stockage local (les erreurs de stockage sont ignorées). */
export function useStoredState(key, initial) {
  const [value, setValue] = useState(() => {
    const stored = read(key, initial);
    return initial && typeof initial === "object" && !Array.isArray(initial) ? { ...initial, ...stored } : stored;
  });
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Stockage plein ou désactivé : l'application reste utilisable sans persistance.
    }
  }, [key, value]);
  return [value, setValue];
}

/** Gère une requête annulable : un seul appel en cours à la fois, annulé au démontage. */
export function useTask() {
  const [running, setRunning] = useState(false);
  const controllerRef = useRef(null);

  const run = useCallback(async (job) => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setRunning(true);
    try {
      return { ok: true, value: await job(controller.signal) };
    } catch (error) {
      if (isAbort(error) || controller.signal.aborted) return { ok: false, cancelled: true };
      return { ok: false, error };
    } finally {
      if (controllerRef.current === controller) {
        controllerRef.current = null;
        setRunning(false);
      }
    }
  }, []);

  const cancel = useCallback(() => controllerRef.current?.abort(), []);
  useEffect(() => () => controllerRef.current?.abort(), []);

  return { running, run, cancel };
}

export function newId() {
  return crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}
