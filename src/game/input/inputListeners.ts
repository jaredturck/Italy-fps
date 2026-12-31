export type InputSnapshot = {
  keys: ReadonlySet<string>;
  lookDelta: { dx: number; dy: number };
  jumpPressed: boolean;
};

export type InputHandlers = {
  isEnabled: () => boolean;
  onLook: (dx: number, dy: number) => void;
  onPause: () => void;
  onInventory: () => void;
  onSwitchWeapon: () => void;
  onToggleSmoke: () => void;
  onSelectWeapon: (target: "rifle" | "secondary" | "smoke" | "knife" | "flash") => void;
  onReload: () => void;
  onClearDecals: () => void;
  onPrimaryDown: () => void;
  onPrimaryUp: () => void;
  onSecondaryDown: () => void;
  onSecondaryUp: () => void;
  onInputCleared: () => void;
  onPointerLockReleased: () => void;
};

export type InputListeners = {
  snapshot: InputSnapshot;
  consumeJumpPressed: () => boolean;
  consumeLookDelta: () => { dx: number; dy: number };
  clearTransient: () => void;
  resetLockState: () => void;
  isActive: () => boolean;
  capturePointer: (allowFreeLook?: boolean) => void;
  dispose: () => void;
};

const MOVEMENT_KEYS = new Set(["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowLeft", "ArrowDown", "ArrowRight"]);
const WALK_KEYS = new Set(["ShiftLeft", "ShiftRight"]);

type DragState = {
  id: number;
  x: number;
  y: number;
};

type PointerPoint = {
  x: number;
  y: number;
};

export function createInputListeners(canvas: HTMLCanvasElement, handlers: InputHandlers): InputListeners {
  const keys = new Set<string>();
  const lookDelta = { dx: 0, dy: 0 };
  let jumpPressed = false;
  let wasLocked = false;
  let drag: DragState | null = null;
  let freeLook = false;
  let lastFreePointer: PointerPoint | null = null;
  let ignoreNextShot = false;

  const snapshot: InputSnapshot = {
    keys,
    lookDelta,
    get jumpPressed() { return jumpPressed; }
  };

  function isActive(): boolean {
    return handlers.isEnabled() && (document.pointerLockElement === canvas || document.activeElement === canvas);
  }

  function clearTransient() {
    keys.clear();
    jumpPressed = false;
    drag = null;
    freeLook = false;
    lastFreePointer = null;
    ignoreNextShot = false;
  }

  function clearInput() {
    clearTransient();
    handlers.onInputCleared();
  }

  function applyLook(dx: number, dy: number) {
    lookDelta.dx += dx;
    lookDelta.dy += dy;
    handlers.onLook(dx, dy);
  }

  function keydown(event: KeyboardEvent) {
    if (!isActive()) return;
    if (MOVEMENT_KEYS.has(event.code) || WALK_KEYS.has(event.code) || event.code === "Space") {
      event.preventDefault();
      if (event.code === "Space") {
        if (!event.repeat) jumpPressed = true;
      } else {
        keys.add(event.code);
      }
    } else if (event.code === "KeyQ" && !event.repeat) {
      event.preventDefault();
      handlers.onSwitchWeapon();
    } else if (event.code === "KeyG" && !event.repeat) {
      event.preventDefault();
      handlers.onToggleSmoke();
    } else if (event.code === "Digit1" && !event.repeat) {
      event.preventDefault();
      handlers.onSelectWeapon("rifle");
    } else if (event.code === "Digit2" && !event.repeat) {
      event.preventDefault();
      handlers.onSelectWeapon("secondary");
    } else if (event.code === "KeyI" && !event.repeat) {
      event.preventDefault();
      handlers.onInventory();
    } else if (event.code === "Digit3" && !event.repeat) {
      event.preventDefault();
      handlers.onSelectWeapon("knife");
    } else if (event.code === "Digit5" && !event.repeat) {
      event.preventDefault();
      handlers.onSelectWeapon("smoke");
    } else if (event.code === "Digit4" && !event.repeat) {
      event.preventDefault();
      handlers.onSelectWeapon("flash");
    } else if (event.code === "KeyR" && !event.repeat) {
      event.preventDefault();
      handlers.onReload();
    } else if (event.code === "KeyC" && !event.repeat) {
      event.preventDefault();
      handlers.onClearDecals();
    } else if (event.code === "Escape" && !event.repeat) {
      handlers.onPause();
    }
  }
  function keyup(event: KeyboardEvent) { keys.delete(event.code); }

  function capturePointer(allowFreeLook = false) {
    if (!handlers.isEnabled()) return;
    freeLook = allowFreeLook;
    lastFreePointer = null;
    canvas.focus({ preventScroll: true });
    if (document.pointerLockElement === canvas || !canvas.requestPointerLock) return;
    try {
      const request = canvas.requestPointerLock() as unknown as Promise<void> | undefined;
      request?.catch(() => { /* Drag-to-look remains available if capture is denied. */ });
    } catch { /* Drag-to-look remains available if capture is denied. */ }
  }
  function pointerdown(event: PointerEvent) {
    if (!handlers.isEnabled() || event.button !== 0) return;
    // The click that first focuses the game only captures the mouse.
    ignoreNextShot = !isActive();
    canvas.focus({ preventScroll: true });
    if (document.pointerLockElement === canvas) return;
    // Drag-to-look remains available when pointer lock is unsupported or denied.
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
    if (event.pointerType === "mouse") {
      capturePointer();
    } else {
      try { canvas.setPointerCapture(event.pointerId); } catch { /* Capture may be unavailable. */ }
    }
  }
  function pointermove(event: PointerEvent) {
    if (!handlers.isEnabled() || document.pointerLockElement === canvas) return;
    if (drag && event.pointerId === drag.id) {
      applyLook(event.clientX - drag.x, event.clientY - drag.y);
      drag.x = event.clientX;
      drag.y = event.clientY;
    } else if (freeLook && event.pointerType === "mouse" && document.activeElement === canvas) {
      // Resume remains usable if the browser temporarily denies pointer lock.
      if (lastFreePointer) applyLook(event.clientX - lastFreePointer.x, event.clientY - lastFreePointer.y);
      lastFreePointer = { x: event.clientX, y: event.clientY };
    }
  }
  function pointerup(event: PointerEvent) {
    if (drag?.id === event.pointerId) drag = null;
    lastFreePointer = null;
  }
  function pointercancel(event: PointerEvent) {
    pointerup(event);
    handlers.onPrimaryUp();
  }
  function pointerleave() { lastFreePointer = null; }
  function mousedown(event: MouseEvent) {
    if (!handlers.isEnabled()) return;
    if (event.button === 0) {
      if (ignoreNextShot) {
        ignoreNextShot = false;
        return;
      }
      if (isActive()) handlers.onPrimaryDown();
      return;
    }
    if (event.button !== 2) return;
    event.preventDefault();
    handlers.onSecondaryDown();
  }
  function mouseup(event: MouseEvent) {
    if (event.button === 0) handlers.onPrimaryUp();
    if (event.button === 2) handlers.onSecondaryUp();
  }
  function contextmenu(event: MouseEvent) {
    if (handlers.isEnabled()) event.preventDefault();
  }
  function mousemove(event: MouseEvent) {
    if (handlers.isEnabled() && document.pointerLockElement === canvas) applyLook(event.movementX, event.movementY);
  }
  function lockchange() {
    const locked = document.pointerLockElement === canvas;
    if (locked) {
      drag = null;
      freeLook = false;
      lastFreePointer = null;
    }
    const released = wasLocked && !locked;
    wasLocked = locked;
    if (released) {
      clearInput();
      handlers.onPointerLockReleased();
    }
  }
  function visibilitychange() { if (document.hidden) clearInput(); }

  window.addEventListener("keydown", keydown);
  window.addEventListener("keyup", keyup);
  window.addEventListener("blur", clearInput);
  document.addEventListener("mousemove", mousemove);
  document.addEventListener("pointerlockchange", lockchange);
  document.addEventListener("visibilitychange", visibilitychange);
  canvas.addEventListener("blur", clearInput);
  canvas.addEventListener("pointerdown", pointerdown);
  canvas.addEventListener("pointermove", pointermove);
  canvas.addEventListener("pointerleave", pointerleave);
  canvas.addEventListener("mousedown", mousedown);
  canvas.addEventListener("contextmenu", contextmenu);
  window.addEventListener("mouseup", mouseup);
  window.addEventListener("pointerup", pointerup);
  window.addEventListener("pointercancel", pointercancel);
  canvas.addEventListener("lostpointercapture", pointercancel);

  return {
    snapshot,
    consumeJumpPressed() {
      const pressed = jumpPressed;
      jumpPressed = false;
      return pressed;
    },
    consumeLookDelta() {
      const delta = { dx: lookDelta.dx, dy: lookDelta.dy };
      lookDelta.dx = 0;
      lookDelta.dy = 0;
      return delta;
    },
    clearTransient,
    resetLockState() { wasLocked = false; },
    isActive,
    capturePointer,
    dispose() {
      window.removeEventListener("keydown", keydown);
      window.removeEventListener("keyup", keyup);
      window.removeEventListener("blur", clearInput);
      document.removeEventListener("mousemove", mousemove);
      document.removeEventListener("pointerlockchange", lockchange);
      document.removeEventListener("visibilitychange", visibilitychange);
      canvas.removeEventListener("blur", clearInput);
      canvas.removeEventListener("pointerdown", pointerdown);
      canvas.removeEventListener("pointermove", pointermove);
      canvas.removeEventListener("pointerleave", pointerleave);
      canvas.removeEventListener("mousedown", mousedown);
      canvas.removeEventListener("contextmenu", contextmenu);
      window.removeEventListener("mouseup", mouseup);
      window.removeEventListener("pointerup", pointerup);
      window.removeEventListener("pointercancel", pointercancel);
      canvas.removeEventListener("lostpointercapture", pointercancel);
    }
  };
}
