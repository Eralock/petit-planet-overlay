import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
} from "react";
import {
  DEFAULT_PET_SETTINGS,
  PET_WINDOW_SIZE,
  createInitialMotion,
  stepPetMotion,
  triggerPetAction,
  type PetMotion,
  type PetSettings,
  type PetState,
  type WorkArea,
} from "./petStateMachine";
import { PetSprite } from "./PetSprite";
import {
  computeEffectiveHunger,
  createDefaultPetCare,
  dragPetToCursor,
  feedPetManual,
  getPetWorkArea,
  isTauriRuntime,
  loadPetCare,
  loadPetSettings,
  onPetCareChanged,
  onPetFed,
  onPetSettingsChanged,
  savePetSettings,
  setPetEasterEggFullscreen,
  setPetPosition,
  type PetCareState,
} from "../../services/pet";

const EASTER_EGG_CLICKS = 10;
const EASTER_EGG_RESET_MS = 2500;
const EASTER_EGG_DURATION_MS = 3000;

const PREVIEW_STATES: ReadonlyArray<{
  state: PetState;
  label: string;
  expression: PetMotion["expression"];
}> = [
  { state: "idle", label: "Idle", expression: "normal" },
  { state: "walk", label: "Walk", expression: "normal" },
  { state: "run", label: "Run", expression: "normal" },
  { state: "sit", label: "Sit", expression: "normal" },
  { state: "sleep", label: "Sleep", expression: "sleep" },
  { state: "eat", label: "Eat (Miam !)", expression: "eat" },
  { state: "happy", label: "Happy ^w^", expression: "happy" },
  { state: "drag", label: "Drag (o)", expression: "surprised" },
];

const ASSET_LAYERS = [
  "body.png",
  "head.png",
  "pigtail-left.png",
  "pigtail-right.png",
  "particles.png",
  "pose-sit.png",
  "pose-sleep.png",
] as const;

interface ContextMenuState {
  open: boolean;
}

function PetPreviewShowcase() {
  const [activeState, setActiveState] = useState<PetState>("idle");
  const [facing, setFacing] = useState<1 | -1>(1);
  const [scale, setScale] = useState(1);
  const [expressionOverride, setExpressionOverride] = useState<
    PetMotion["expression"] | null
  >(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [easterEggActive, setEasterEggActive] = useState(false);
  const previewClickCountRef = useRef(0);
  const previewResetTimerRef = useRef<number | null>(null);
  const previewEggTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (previewResetTimerRef.current !== null) {
        window.clearTimeout(previewResetTimerRef.current);
      }
      if (previewEggTimerRef.current !== null) {
        window.clearTimeout(previewEggTimerRef.current);
      }
    };
  }, []);

  const effectiveExpression: PetMotion["expression"] =
    expressionOverride ??
    (activeState === "sleep"
      ? "sleep"
      : activeState === "eat"
        ? "eat"
        : activeState === "happy"
          ? "happy"
          : activeState === "drag"
            ? "surprised"
            : "normal");

  const handlePetClick = () => {
    setMenuOpen(false);
    if (easterEggActive) return;

    previewClickCountRef.current += 1;
    if (previewResetTimerRef.current !== null) {
      window.clearTimeout(previewResetTimerRef.current);
    }

    if (previewClickCountRef.current >= EASTER_EGG_CLICKS) {
      previewClickCountRef.current = 0;
      setEasterEggActive(true);
      previewEggTimerRef.current = window.setTimeout(() => {
        setEasterEggActive(false);
      }, EASTER_EGG_DURATION_MS);
      return;
    }

    previewResetTimerRef.current = window.setTimeout(() => {
      previewClickCountRef.current = 0;
    }, EASTER_EGG_RESET_MS);

    setActiveState("happy");
    setExpressionOverride("happy");
    window.setTimeout(() => {
      setExpressionOverride(null);
      setActiveState((prev) => (prev === "happy" ? "idle" : prev));
    }, 1500);
  };

  return (
    <div className="min-h-screen overflow-y-auto bg-[#0F171A] p-6 text-[#F5EFE2]">
      <div className="mx-auto max-w-5xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
          <div>
            <h1 className="font-display text-2xl font-semibold text-[#F6E4B8]">
              Compagnon Bureau — Prévisualisation & Audit Alpha
            </h1>
            <p className="text-xs text-[#A9BAB4]">
              Fond sombre pour vérifier l'absence totale de halo blanc et tester
              chaque état / expression.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => setFacing((f) => (f === 1 ? -1 : 1))}
              className="cursor-pointer rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 hover:bg-white/10"
            >
              Direction : {facing === 1 ? "Droite" : "Gauche"}
            </button>
            <button
              type="button"
              onClick={() =>
                setExpressionOverride((prev) =>
                  prev === "blink" ? null : "blink",
                )
              }
              className="cursor-pointer rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 hover:bg-white/10"
            >
              Tester clignement
            </button>
            <label className="flex items-center gap-2 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5">
              <span>Échelle {Math.round(scale * 100)}%</span>
              <input
                type="range"
                min={0.65}
                max={1.35}
                step={0.05}
                value={scale}
                onChange={(e) => setScale(Number(e.target.value))}
                className="w-24"
              />
            </label>
          </div>
        </header>

        {/* Interactive Stage */}
        <section className="grid gap-4 md:grid-cols-[240px_1fr]">
          <div
            className="relative flex h-[220px] items-center justify-center rounded-2xl border border-[#D4BC82]/30 bg-[#0B1012]"
            onClick={handlePetClick}
            onContextMenu={(e) => {
              e.preventDefault();
              setMenuOpen((v) => !v);
            }}
          >
            <div className="h-[180px] w-[180px]">
              <PetSprite
                state={activeState}
                expression={effectiveExpression}
                facing={facing}
                scale={scale}
                dragTiltDeg={activeState === "drag" ? 14 : 0}
                eatBubbleText="Miam !"
              />
            </div>
            {menuOpen && (
              <div
                className="absolute right-2 top-2 z-20 w-32 rounded-xl border border-[#E5C886]/45 bg-[#15282B]/95 p-1 text-[11px] shadow-xl"
                onClick={(e) => e.stopPropagation()}
              >
                {(["idle", "eat", "sit", "sleep", "run"] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => {
                      setActiveState(st);
                      setExpressionOverride(null);
                      setMenuOpen(false);
                    }}
                    className="block w-full cursor-pointer rounded-md px-2 py-1 text-left hover:bg-white/10"
                  >
                    {st}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-3 rounded-2xl border border-white/10 bg-[#142024] p-4">
            <h2 className="text-sm font-semibold text-[#E3C178]">
              Contrôle interactif (clic = caresse, clic droit = menu)
            </h2>
            <div className="flex flex-wrap gap-2">
              {PREVIEW_STATES.map((item) => (
                <button
                  key={item.state}
                  type="button"
                  onClick={() => {
                    setActiveState(item.state);
                    setExpressionOverride(null);
                  }}
                  className={`cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                    activeState === item.state
                      ? "border-[#E3C178] bg-[#2D4742] text-[#FFF7E6]"
                      : "border-white/10 bg-white/5 text-[#C4D1CC] hover:bg-white/10"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* All 5 core states simultaneously on dark cards */}
        <section className="space-y-2.5">
          <h2 className="text-sm font-semibold text-[#E3C178]">
            États simultanés (idle, walk, run, sit, sleep)
          </h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {PREVIEW_STATES.slice(0, 5).map((item) => (
              <div
                key={item.state}
                className="flex flex-col items-center gap-2 rounded-xl border border-white/10 bg-[#0A0E10] p-3"
              >
                <div className="h-[150px] w-[150px]">
                  <PetSprite
                    state={item.state}
                    expression={item.expression}
                    facing={1}
                  />
                </div>
                <span className="font-mono text-[11px] text-[#CBD6D1]">
                  {item.state}
                </span>
              </div>
            ))}
          </div>
        </section>

        {/* Raw PNG layer inspection on dark checkerboard */}
        <section className="space-y-2.5">
          <h2 className="text-sm font-semibold text-[#E3C178]">
            Calques PNG 32-bit individuels (contrôle alpha / 0 halo)
          </h2>
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-7">
            {ASSET_LAYERS.map((file) => (
              <div
                key={file}
                className="flex flex-col items-center gap-1.5 rounded-xl border border-white/10 p-2"
                style={{
                  backgroundImage:
                    "linear-gradient(45deg, #12171A 25%, #1D2529 25%, #1D2529 50%, #12171A 50%, #12171A 75%, #1D2529 75%)",
                  backgroundSize: "14px 14px",
                }}
              >
                <img
                  src={`/pet/${file}`}
                  alt={file}
                  className="h-24 w-24 object-contain"
                />
                <span className="truncate font-mono text-[10px] text-[#DCE4E0]">
                  {file}
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>
      {easterEggActive && (
        <div className="pet-easter-egg-overlay" aria-hidden="true">
          <div className="pet-easter-egg-wrap">
            <div className="pet-easter-egg-head-frame">
              <PetSprite
                state="happy"
                expression="happy"
                facing={facing}
                scale={1}
                headOnly
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function PetWindow() {
  const isPreview = useMemo(() => {
    if (typeof window === "undefined") return false;
    return new URLSearchParams(window.location.search).get("preview") === "1";
  }, []);

  if (isPreview) {
    return <PetPreviewShowcase />;
  }

  return <DesktopPetRuntime />;
}

function DesktopPetRuntime() {
  const [settings, setSettings] = useState<PetSettings>(DEFAULT_PET_SETTINGS);
  const [care, setCare] = useState<PetCareState>(() => createDefaultPetCare());
  const [eatBubbleText, setEatBubbleText] = useState<string>("Miam !");
  const [menu, setMenu] = useState<ContextMenuState>({ open: false });
  const [easterEggActive, setEasterEggActive] = useState(false);
  const easterEggActiveRef = useRef(false);
  const clickCountRef = useRef(0);
  const clickResetTimerRef = useRef<number | null>(null);
  const easterEggTimerRef = useRef<number | null>(null);
  const easterEggRestorePosRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const [renderState, setRenderState] = useState<{
    state: PetState;
    expression: PetMotion["expression"];
    facing: 1 | -1;
    dragTiltDeg: number;
  }>({
    state: "idle",
    expression: "normal",
    facing: -1,
    dragTiltDeg: 0,
  });

  const settingsRef = useRef<PetSettings>(settings);
  settingsRef.current = settings;
  const careRef = useRef<PetCareState>(care);
  careRef.current = care;

  const workAreaRef = useRef<WorkArea>({
    x: 0,
    y: 0,
    width: 1920,
    height: 1040,
  });

  const motionRef = useRef<PetMotion>(
    createInitialMotion(workAreaRef.current, PET_WINDOW_SIZE),
  );
  const lastSentPosRef = useRef<{ x: number; y: number }>({ x: -9999, y: -9999 });
  const dragRef = useRef<{
    active: boolean;
    moved: boolean;
    startScreenX: number;
    startScreenY: number;
    startPetX: number;
    startPetY: number;
    grabOffsetX: number;
    grabOffsetY: number;
    lastScreenX: number;
    inFlight: boolean;
  }>({
    active: false,
    moved: false,
    startScreenX: 0,
    startScreenY: 0,
    startPetX: 0,
    startPetY: 0,
    grabOffsetX: PET_WINDOW_SIZE / 2,
    grabOffsetY: PET_WINDOW_SIZE / 2,
    lastScreenX: 0,
    inFlight: false,
  });

  const syncVisualFromMotion = useCallback((m: PetMotion) => {
    setRenderState((prev) => {
      const nextTilt = Math.round(m.dragTiltDeg * 10) / 10;
      if (
        prev.state === m.state &&
        prev.expression === m.expression &&
        prev.facing === m.facing &&
        Math.abs(prev.dragTiltDeg - nextTilt) < 0.25
      ) {
        return prev;
      }
      return {
        state: m.state,
        expression: m.expression,
        facing: m.facing,
        dragTiltDeg: nextTilt,
      };
    });
  }, []);

  const pushPositionIfChanged = useCallback((x: number, y: number) => {
    const rx = Math.round(x);
    const ry = Math.round(y);
    if (rx === lastSentPosRef.current.x && ry === lastSentPosRef.current.y) {
      return;
    }
    lastSentPosRef.current = { x: rx, y: ry };
    void setPetPosition(rx, ry);
  }, []);

  // Load persisted settings, care state, work area, and subscribe to live updates
  useEffect(() => {
    let cancelled = false;
    let unlistenSettings: (() => void) | null = null;
    let unlistenCare: (() => void) | null = null;
    let unlistenFed: (() => void) | null = null;

    void Promise.all([loadPetSettings(), loadPetCare(), getPetWorkArea()]).then(
      ([loadedSettings, loadedCare, area]) => {
        if (cancelled) return;
        workAreaRef.current = area;
        setSettings(loadedSettings);
        setCare(loadedCare);
        const initial = createInitialMotion(area, PET_WINDOW_SIZE);
        motionRef.current = initial;
        syncVisualFromMotion(initial);
        pushPositionIfChanged(initial.x, initial.y);
      },
    );

    void onPetSettingsChanged((updated) => {
      if (cancelled) return;
      setSettings(updated);
    }).then((fn) => {
      if (cancelled) fn();
      else unlistenSettings = fn;
    });

    void onPetCareChanged((updatedCare) => {
      if (cancelled) return;
      setCare(updatedCare);
    }).then((fn) => {
      if (cancelled) fn();
      else unlistenCare = fn;
    });

    void onPetFed((payload) => {
      if (cancelled) return;
      setEatBubbleText(payload.leveledUp ? `Niv. ${payload.level} !` : "Miam !");
      setCare((prev) => ({
        ...prev,
        hunger: payload.hunger,
        level: payload.level,
        treats: payload.treats,
        lastFedAt: Date.now(),
      }));
      const next = triggerPetAction(
        motionRef.current,
        "feed",
        workAreaRef.current,
        PET_WINDOW_SIZE,
      );
      motionRef.current = next;
      syncVisualFromMotion(next);
    }).then((fn) => {
      if (cancelled) fn();
      else unlistenFed = fn;
    });

    const refreshWorkArea = () => {
      void getPetWorkArea()
        .then((area) => {
          workAreaRef.current = area;
        })
        .catch(() => undefined);
    };
    const areaTimer = window.setInterval(refreshWorkArea, 1000);

    return () => {
      cancelled = true;
      window.clearInterval(areaTimer);
      if (unlistenSettings) unlistenSettings();
      if (unlistenCare) unlistenCare();
      if (unlistenFed) unlistenFed();
    };
  }, [pushPositionIfChanged, syncVisualFromMotion]);

  // 60 FPS RAF loop
  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dtMs = now - lastTs;
      lastTs = now;

      if (settingsRef.current.enabled && !easterEggActiveRef.current) {
        const effectiveHunger = computeEffectiveHunger(careRef.current);
        const next = stepPetMotion(
          motionRef.current,
          dtMs,
          workAreaRef.current,
          PET_WINDOW_SIZE,
          settingsRef.current,
          Math.random,
          effectiveHunger,
        );
        motionRef.current = next;
        syncVisualFromMotion(next);
        if (!dragRef.current.active && isTauriRuntime()) {
          pushPositionIfChanged(next.x, next.y);
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [pushPositionIfChanged, syncVisualFromMotion]);

  // Close context menu on Escape or blur
  useEffect(() => {
    if (!menu.open) return;
    const close = () => setMenu({ open: false });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("blur", close);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("blur", close);
    };
  }, [menu.open]);

  const triggerEasterEgg = useCallback(() => {
    if (easterEggActiveRef.current) return;

    easterEggActiveRef.current = true;
    setEasterEggActive(true);
    setMenu({ open: false });

    const restorePos = {
      x: motionRef.current.x,
      y: motionRef.current.y,
    };
    easterEggRestorePosRef.current = restorePos;

    void setPetEasterEggFullscreen(
      true,
      restorePos.x,
      restorePos.y,
      settingsRef.current.clickThrough,
    ).catch(() => undefined);

    if (easterEggTimerRef.current !== null) {
      window.clearTimeout(easterEggTimerRef.current);
    }

    easterEggTimerRef.current = window.setTimeout(() => {
      easterEggTimerRef.current = null;
      easterEggActiveRef.current = false;
      setEasterEggActive(false);

      const pos = easterEggRestorePosRef.current;
      lastSentPosRef.current = { x: -9999, y: -9999 };
      void setPetEasterEggFullscreen(
        false,
        pos.x,
        pos.y,
        settingsRef.current.clickThrough,
      ).catch(() => undefined);
    }, EASTER_EGG_DURATION_MS);
  }, []);

  useEffect(() => {
    return () => {
      if (clickResetTimerRef.current !== null) {
        window.clearTimeout(clickResetTimerRef.current);
      }
      if (easterEggTimerRef.current !== null) {
        window.clearTimeout(easterEggTimerRef.current);
      }
      if (easterEggActiveRef.current) {
        easterEggActiveRef.current = false;
        const pos = easterEggRestorePosRef.current;
        void setPetEasterEggFullscreen(
          false,
          pos.x,
          pos.y,
          settingsRef.current.clickThrough,
        ).catch(() => undefined);
      }
    };
  }, []);

  // Pointer drag + click-to-pet
  useEffect(() => {
    const onMouseMove = (e: MouseEvent) => {
      const drag = dragRef.current;
      if (!drag.active) return;

      const dxTotal = e.screenX - drag.startScreenX;
      const dyTotal = e.screenY - drag.startScreenY;
      if (!drag.moved && Math.hypot(dxTotal, dyTotal) >= 5) {
        drag.moved = true;
        setMenu({ open: false });
      }

      if (drag.moved) {
        const stepDx = e.screenX - drag.lastScreenX;
        drag.lastScreenX = e.screenX;

        if (isTauriRuntime()) {
          const next = triggerPetAction(
            motionRef.current,
            "drag-start",
            workAreaRef.current,
            PET_WINDOW_SIZE,
            stepDx,
          );
          motionRef.current = next;
          syncVisualFromMotion(next);

          if (!drag.inFlight) {
            drag.inFlight = true;
            void dragPetToCursor(drag.grabOffsetX, drag.grabOffsetY)
              .then((res) => {
                if (!res) return;
                workAreaRef.current = res.workArea;
                motionRef.current = {
                  ...motionRef.current,
                  x: res.x,
                  y: res.y,
                };
                lastSentPosRef.current = {
                  x: Math.round(res.x),
                  y: Math.round(res.y),
                };
              })
              .catch(() => undefined)
              .finally(() => {
                dragRef.current.inFlight = false;
              });
          }
        } else {
          const area = workAreaRef.current;
          const maxX = Math.max(area.x, area.x + area.width - PET_WINDOW_SIZE);
          const maxY = Math.max(area.y, area.y + area.height - PET_WINDOW_SIZE);
          const targetX = Math.min(
            maxX,
            Math.max(area.x, drag.startPetX + dxTotal),
          );
          const targetY = Math.min(
            maxY,
            Math.max(area.y, drag.startPetY + dyTotal),
          );

          const next = triggerPetAction(
            { ...motionRef.current, x: targetX, y: targetY },
            "drag-start",
            area,
            PET_WINDOW_SIZE,
            stepDx,
          );
          motionRef.current = next;
          syncVisualFromMotion(next);
          pushPositionIfChanged(targetX, targetY);
        }
      }
    };

    const onMouseUp = () => {
      const drag = dragRef.current;
      if (!drag.active) return;
      const wasMoved = drag.moved;
      drag.active = false;
      drag.moved = false;

      if (wasMoved) {
        const next = triggerPetAction(
          motionRef.current,
          "drag-end",
          workAreaRef.current,
          PET_WINDOW_SIZE,
        );
        motionRef.current = next;
        syncVisualFromMotion(next);
        if (isTauriRuntime()) {
          void getPetWorkArea()
            .then((area) => {
              workAreaRef.current = area;
            })
            .catch(() => undefined);
        }
      } else {
        // Click = caresse (happy ^w^ + sparkles) + easter egg au 10e clic
        clickCountRef.current += 1;
        if (clickResetTimerRef.current !== null) {
          window.clearTimeout(clickResetTimerRef.current);
        }

        if (clickCountRef.current >= EASTER_EGG_CLICKS) {
          clickCountRef.current = 0;
          triggerEasterEgg();
          return;
        }

        clickResetTimerRef.current = window.setTimeout(() => {
          clickCountRef.current = 0;
          clickResetTimerRef.current = null;
        }, EASTER_EGG_RESET_MS);

        const next = triggerPetAction(
          motionRef.current,
          "pet",
          workAreaRef.current,
          PET_WINDOW_SIZE,
        );
        motionRef.current = next;
        syncVisualFromMotion(next);
      }
    };

    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
    return () => {
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
    };
  }, [pushPositionIfChanged, syncVisualFromMotion, triggerEasterEgg]);

  const handleMouseDown = (e: ReactMouseEvent<HTMLDivElement>) => {
    if (e.button !== 0 || easterEggActiveRef.current) return;
    if (menu.open) {
      setMenu({ open: false });
      return;
    }
    dragRef.current = {
      active: true,
      moved: false,
      startScreenX: e.screenX,
      startScreenY: e.screenY,
      startPetX: motionRef.current.x,
      startPetY: motionRef.current.y,
      grabOffsetX: e.clientX,
      grabOffsetY: e.clientY,
      lastScreenX: e.screenX,
      inFlight: false,
    };
  };

  const handleContextMenu = (e: ReactMouseEvent<HTMLDivElement>) => {
    e.preventDefault();
    setMenu((prev) => ({ open: !prev.open }));
  };

  const updateAndSave = async (patch: Partial<PetSettings>) => {
    const updated = await savePetSettings(patch, settingsRef.current);
    setSettings(updated);
  };

  const handleMenuAction = (
    action: "auto" | "sit" | "sleep" | "run" | "clickThrough" | "hide",
  ) => {
    setMenu({ open: false });
    if (action === "hide") {
      void updateAndSave({ enabled: false });
      return;
    }
    if (action === "clickThrough") {
      void updateAndSave({ clickThrough: !settingsRef.current.clickThrough });
      return;
    }
    if (action === "auto" || action === "sit" || action === "sleep") {
      void updateAndSave({ behavior: action });
    } else if (action === "run" && settingsRef.current.behavior !== "auto") {
      void updateAndSave({ behavior: "auto" });
    }
    const next = triggerPetAction(
      motionRef.current,
      action,
      workAreaRef.current,
      PET_WINDOW_SIZE,
    );
    motionRef.current = next;
    syncVisualFromMotion(next);
  };

  const handleFeedFromMenu = async () => {
    setMenu({ open: false });
    const res = await feedPetManual().catch(() => null);
    if (res?.fed) {
      setCare(res.care);
    }
  };

  // Scale puppet visually inside the fixed 180x180 window without clipping at 1.35x
  const visualScale = (settings.scale / 1.35) * 0.96 + 0.04;
  const displayHunger = computeEffectiveHunger(care);

  return (
    <div
      className="relative h-screen w-screen select-none overflow-hidden bg-transparent"
      onMouseDown={handleMouseDown}
      onContextMenu={handleContextMenu}
    >
      {easterEggActive ? (
        <div className="pet-easter-egg-overlay" aria-hidden="true">
          <div className="pet-easter-egg-wrap">
            <div className="pet-easter-egg-head-frame">
              <PetSprite
                state="happy"
                expression="happy"
                facing={renderState.facing}
                scale={1}
                headOnly
              />
            </div>
          </div>
        </div>
      ) : (
        <div
          className={`h-full w-full ${renderState.state === "drag" ? "cursor-grabbing" : "cursor-grab"}`}
          title="Clic : caresse · Glisser : déplacer · Clic droit : menu"
        >
          <PetSprite
            state={renderState.state}
            expression={renderState.expression}
            facing={renderState.facing}
            scale={visualScale}
            dragTiltDeg={renderState.dragTiltDeg}
            eatBubbleText={eatBubbleText}
          />
        </div>
      )}

      {menu.open && (
        <div
          role="menu"
          aria-label="Menu du compagnon"
          onMouseDown={(e) => e.stopPropagation()}
          className="absolute inset-x-2.5 bottom-1.5 z-30 flex flex-col gap-0.5 rounded-xl border border-[#E5C886]/55 bg-[#15282B]/95 p-1.5 text-[11px] font-medium text-[#F6F1E7] shadow-[0_10px_28px_rgba(0,0,0,0.55)] backdrop-blur-sm"
        >
          <div className="mb-0.5 rounded-lg bg-black/25 px-2 py-1">
            <div className="flex items-center justify-between text-[10px]">
              <span className="font-semibold text-[#F0C65B]">
                Niv. {care.level}
              </span>
              <span className="font-mono text-[#D5E1DC]">
                Satiété {displayHunger}%
              </span>
            </div>
            <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className={`h-full rounded-full transition-all ${
                  displayHunger < 25 ? "bg-[#E99667]" : "bg-[#88B390]"
                }`}
                style={{ width: `${displayHunger}%` }}
              />
            </div>
          </div>
          <button
            type="button"
            role="menuitem"
            disabled={care.treats <= 0}
            onClick={() => void handleFeedFromMenu()}
            className="flex cursor-pointer items-center justify-between rounded-md bg-[#2A423A]/85 px-2 py-1 text-left text-[#FCE8B2] transition-colors hover:bg-[#355449] disabled:cursor-not-allowed disabled:bg-white/5 disabled:text-white/35"
          >
            <span>
              Nourrir ({care.treats} {care.treats > 1 ? "glands" : "gland"})
            </span>
          </button>
          <div className="my-0.5 h-px bg-white/10" />
          <button
            type="button"
            role="menuitem"
            onClick={() => handleMenuAction("auto")}
            className={`cursor-pointer rounded-md px-2 py-1 text-left transition-colors hover:bg-white/12 ${
              settings.behavior === "auto" ? "text-[#F0C65B]" : ""
            }`}
          >
            Libre
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => handleMenuAction("sit")}
            className={`cursor-pointer rounded-md px-2 py-1 text-left transition-colors hover:bg-white/12 ${
              settings.behavior === "sit" ? "text-[#F0C65B]" : ""
            }`}
          >
            S'asseoir
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => handleMenuAction("sleep")}
            className={`cursor-pointer rounded-md px-2 py-1 text-left transition-colors hover:bg-white/12 ${
              settings.behavior === "sleep" ? "text-[#F0C65B]" : ""
            }`}
          >
            Dormir
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => handleMenuAction("run")}
            className="cursor-pointer rounded-md px-2 py-1 text-left transition-colors hover:bg-white/12"
          >
            Courir
          </button>
          <div className="my-0.5 h-px bg-white/10" />
          <button
            type="button"
            role="menuitem"
            onClick={() => handleMenuAction("clickThrough")}
            className="flex cursor-pointer items-center justify-between rounded-md px-2 py-1 text-left transition-colors hover:bg-white/12"
          >
            <span>Clic à travers</span>
            <span className="font-mono text-[10px] text-[#E3C178]">
              {settings.clickThrough ? "ON" : "OFF"}
            </span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => handleMenuAction("hide")}
            className="cursor-pointer rounded-md px-2 py-1 text-left text-[#F0A49A] transition-colors hover:bg-[#492528]/70"
          >
            Masquer
          </button>
        </div>
      )}
    </div>
  );
}
