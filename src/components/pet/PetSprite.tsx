import type { CSSProperties } from "react";
import type { PetExpression, PetState } from "./petStateMachine";
import "./pet.css";

interface PetSpriteProps {
  state: PetState;
  expression: PetExpression;
  facing: 1 | -1;
  scale?: number;
  dragTiltDeg?: number;
  eatBubbleText?: string | null;
  headOnly?: boolean;
  className?: string;
}

function FaceExpressionSvg({
  expression,
  showSparkles,
  isRunning,
}: {
  expression: PetExpression;
  showSparkles: boolean;
  isRunning: boolean;
}) {
  if (expression === "normal" && !showSparkles && !isRunning) return null;

  const runEyeShift = isRunning ? 10 : 0;

  return (
    <svg
      viewBox="0 0 512 512"
      className="pet-layer"
      aria-hidden="true"
      focusable="false"
    >
      {/* Forward-looking gaze in run direction (auto-mirrored by facing) */}
      {isRunning && expression === "normal" && (
        <g>
          {/* Mask front-facing eyes & mouth with exact split skin tones */}
          <ellipse cx="194" cy="177" rx="23" ry="20" fill="#FFF2E1" />
          <ellipse cx="282" cy="179" rx="23" ry="20" fill="#FEE0C8" />
          <ellipse cx="238" cy="202" rx="24" ry="12" fill="#FFF2E1" />

          {/* Left eye shifted forward (+13) looking ahead */}
          <path
            d="M 192 174 Q 198 168 205 170"
            fill="none"
            stroke="#4A3229"
            strokeWidth="5.5"
            strokeLinecap="round"
          />
          <ellipse cx="209" cy="179" rx="13.5" ry="13" fill="#4A3229" />
          <circle cx="215" cy="174" r="3.4" fill="#FFF9F0" />

          {/* Right eye shifted forward (+14) with subtle 3/4 turn */}
          <path
            d="M 303 171 Q 310 169 314 175"
            fill="none"
            stroke="#4A3229"
            strokeWidth="5.5"
            strokeLinecap="round"
          />
          <ellipse cx="297" cy="180" rx="11.5" ry="12.5" fill="#4A3229" />
          <circle cx="302" cy="175" r="3.2" fill="#FFF9F0" />

          {/* Cute :3 smile shifted forward (+12) */}
          <path
            d="M 239 200 Q 246 208 253 200 Q 260 208 267 200"
            fill="none"
            stroke="#382524"
            strokeWidth="6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      )}

      {/* Blink: cover open eyes with split-matched skin patches + curved lashes */}
      {expression === "blink" && (
        <g>
          <ellipse cx="194" cy="177" rx="23" ry="20" fill="#FFF2E1" />
          <ellipse cx="282" cy="179" rx="23" ry="20" fill="#FEE0C8" />
          <path
            d={`M ${176 + runEyeShift} 179 Q ${194 + runEyeShift} 189 ${211 + runEyeShift} 178`}
            fill="none"
            stroke="#382524"
            strokeWidth="7.5"
            strokeLinecap="round"
          />
          <path
            d={`M ${264 + runEyeShift} 180 Q ${282 + runEyeShift} 190 ${299 + runEyeShift} 179`}
            fill="none"
            stroke="#382524"
            strokeWidth="7.5"
            strokeLinecap="round"
          />
        </g>
      )}

      {/* Happy (^w^) */}
      {expression === "happy" && (
        <g>
          <ellipse cx="194" cy="177" rx="23" ry="20" fill="#FFF2E1" />
          <ellipse cx="282" cy="179" rx="23" ry="20" fill="#FEE0C8" />
          <ellipse cx="238" cy="202" rx="24" ry="12" fill="#FFF2E1" />
          <path
            d="M 177 182 Q 194 162 211 182"
            fill="none"
            stroke="#382524"
            strokeWidth="7.5"
            strokeLinecap="round"
          />
          <path
            d="M 265 184 Q 282 164 299 184"
            fill="none"
            stroke="#382524"
            strokeWidth="7.5"
            strokeLinecap="round"
          />
          <path
            d="M 222 199 Q 230 212 238 201 Q 246 212 254 199"
            fill="none"
            stroke="#382524"
            strokeWidth="6.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <ellipse cx="171" cy="199" rx="18" ry="11" fill="#F6A28B" opacity="0.48" />
          <ellipse cx="305" cy="201" rx="18" ry="11" fill="#F6A28B" opacity="0.48" />
        </g>
      )}

      {/* Eating: happy crescent eyes, rosy cheeks & alternating chewing mouth */}
      {expression === "eat" && (
        <g>
          <ellipse cx="194" cy="177" rx="23" ry="20" fill="#FFF2E1" />
          <ellipse cx="282" cy="179" rx="23" ry="20" fill="#FEE0C8" />
          <ellipse cx="238" cy="202" rx="26" ry="14" fill="#FFF2E1" />
          <path
            d="M 178 182 Q 194 166 210 182"
            fill="none"
            stroke="#382524"
            strokeWidth="7.5"
            strokeLinecap="round"
          />
          <path
            d="M 266 184 Q 282 168 298 184"
            fill="none"
            stroke="#382524"
            strokeWidth="7.5"
            strokeLinecap="round"
          />
          <ellipse
            cx="170"
            cy="199"
            rx="19"
            ry="12"
            fill="#F69B86"
            className="pet-eat-cheek"
          />
          <ellipse
            cx="306"
            cy="201"
            rx="19"
            ry="12"
            fill="#F69B86"
            className="pet-eat-cheek"
          />
          {/* Open munch mouth */}
          <g className="pet-mouth-open">
            <ellipse
              cx="238"
              cy="204"
              rx="11.5"
              ry="10.5"
              fill="#E77B72"
              stroke="#382524"
              strokeWidth="6"
            />
            <ellipse cx="238" cy="209" rx="6.5" ry="4" fill="#F8B4AA" />
          </g>
          {/* Closed chew :3 smile */}
          <path
            className="pet-mouth-closed"
            d="M 223 202 Q 230.5 212 238 202 Q 245.5 212 253 202"
            fill="none"
            stroke="#382524"
            strokeWidth="6.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      )}

      {/* Surprised (o) during drag */}
      {expression === "surprised" && (
        <g>
          <ellipse cx="238" cy="202" rx="24" ry="12" fill="#FFF2E1" />
          <ellipse
            cx="238"
            cy="204"
            rx="10"
            ry="11.5"
            fill="#F49B8C"
            stroke="#382524"
            strokeWidth="6.5"
          />
          {/* Tiny surprise pop marks */}
          <path
            d="M 358 106 L 372 90 M 372 126 L 392 120"
            stroke="#E3B358"
            strokeWidth="6.5"
            strokeLinecap="round"
          />
        </g>
      )}

      {/* Sparkles burst on pet / happy */}
      {showSparkles && (
        <g>
          <path
            className="pet-sparkle"
            d="M 134 94 L 140 76 L 146 94 L 164 100 L 146 106 L 140 124 L 134 106 L 116 100 Z"
            fill="#F7D778"
            stroke="#382524"
            strokeWidth="3.5"
            strokeLinejoin="round"
          />
          <path
            className="pet-sparkle pet-sparkle-delay"
            d="M 356 84 L 361 70 L 366 84 L 380 89 L 366 94 L 361 108 L 356 94 L 342 89 Z"
            fill="#B7D49C"
            stroke="#382524"
            strokeWidth="3.5"
            strokeLinejoin="round"
          />
          <path
            className="pet-sparkle pet-sparkle-delay-2"
            d="M 248 34 L 253 20 L 258 34 L 272 39 L 258 44 L 253 58 L 248 44 L 234 39 Z"
            fill="#F7B7C2"
            stroke="#382524"
            strokeWidth="3.5"
            strokeLinejoin="round"
          />
        </g>
      )}
    </svg>
  );
}

function SleepZzzSvg() {
  return (
    <svg
      viewBox="0 0 512 512"
      className="pet-layer"
      aria-hidden="true"
      focusable="false"
    >
      <g
        fill="#F8E9C8"
        stroke="#382524"
        strokeWidth="7"
        paintOrder="stroke"
        strokeLinejoin="round"
        fontFamily="var(--font-sans, sans-serif)"
        fontWeight="800"
      >
        <text x="312" y="182" fontSize="34" className="pet-zzz-1">
          Z
        </text>
        <text x="348" y="148" fontSize="27" className="pet-zzz-2">
          z
        </text>
        <text x="374" y="122" fontSize="22" className="pet-zzz-3">
          z
        </text>
      </g>
    </svg>
  );
}

function RunEffectsSvg() {
  return (
    <svg
      viewBox="0 0 512 512"
      className="pet-layer"
      aria-hidden="true"
      focusable="false"
    >
      {/* Trailing breeze speed lines */}
      <g strokeLinecap="round" fill="none">
        <line
          x1="28"
          y1="178"
          x2="96"
          y2="178"
          stroke="#F6E6C2"
          strokeWidth="6.5"
          className="pet-speed-line-1"
        />
        <line
          x1="78"
          y1="268"
          x2="178"
          y2="268"
          stroke="#B8CCA0"
          strokeWidth="6"
          className="pet-speed-line-2"
        />
        <line
          x1="106"
          y1="364"
          x2="196"
          y2="364"
          stroke="#F6E6C2"
          strokeWidth="5.5"
          className="pet-speed-line-3"
        />
      </g>

      {/* Cute kicking dust puffs behind the speeding cloak hem */}
      <g
        fill="#F5EBDC"
        stroke="#382524"
        strokeWidth="5"
        strokeLinejoin="round"
      >
        <path
          className="pet-dust-1"
          d="M 182 476 C 172 476 166 468 169 460 C 171 451 182 447 190 452 C 196 446 207 450 207 459 C 214 462 212 476 202 476 Z"
        />
        <circle cx="158" cy="465" r="10" className="pet-dust-2" />
      </g>
    </svg>
  );
}

function EatTreatSvg() {
  return (
    <svg
      viewBox="0 0 512 512"
      className="pet-layer"
      aria-hidden="true"
      focusable="false"
    >
      {/* Golden acorn with matching forest leaf floating toward mouth */}
      <g className="pet-acorn-treat">
        {/* Leaf */}
        <path
          d="M 254 176 C 271 161 286 169 278 186 C 270 197 257 192 254 176 Z"
          fill="#8CB573"
          stroke="#382524"
          strokeWidth="4.5"
          strokeLinejoin="round"
        />
        <path
          d="M 257 179 Q 268 178 274 174"
          fill="none"
          stroke="#4F7344"
          strokeWidth="3"
          strokeLinecap="round"
        />
        {/* Acorn stem */}
        <path
          d="M 244 178 Q 248 166 254 164"
          fill="none"
          stroke="#6A4423"
          strokeWidth="5.5"
          strokeLinecap="round"
        />
        {/* Golden nut body */}
        <path
          d="M 222 197 C 221 219 231 235 244 238 C 257 235 267 219 266 197 Z"
          fill="#F2C655"
          stroke="#382524"
          strokeWidth="5"
          strokeLinejoin="round"
        />
        {/* Gloss highlight */}
        <ellipse
          cx="235"
          cy="211"
          rx="4.5"
          ry="9"
          transform="rotate(-12 235 211)"
          fill="#FFF4C7"
          opacity="0.85"
        />
        {/* Chestnut cap */}
        <path
          d="M 216 197 C 216 181 229 174 244 174 C 259 174 272 181 272 197 C 258 202 230 202 216 197 Z"
          fill="#9A6234"
          stroke="#382524"
          strokeWidth="5"
          strokeLinejoin="round"
        />
        <path
          d="M 227 183 L 234 195 M 244 179 L 244 196 M 261 183 L 254 195"
          stroke="#6D4120"
          strokeWidth="3.2"
          strokeLinecap="round"
        />
      </g>

      {/* Crumbs & golden sparkles bursting after bite */}
      <circle cx="242" cy="204" r="5" fill="#F4C95D" className="pet-crumb-1" />
      <circle cx="250" cy="200" r="4" fill="#D99838" className="pet-crumb-2" />
      <circle cx="232" cy="208" r="4.2" fill="#FCE29C" className="pet-crumb-3" />
      <circle cx="248" cy="212" r="3.5" fill="#9A6234" className="pet-crumb-4" />
      <path
        className="pet-eat-sparkle-1"
        d="M 272 178 L 275 186 L 283 189 L 275 192 L 272 200 L 269 192 L 261 189 L 269 186 Z"
        fill="#FCE396"
      />
      <path
        className="pet-eat-sparkle-2"
        d="M 210 184 L 212 190 L 218 192 L 212 194 L 210 200 L 208 194 L 202 192 L 208 190 Z"
        fill="#A4D188"
      />
    </svg>
  );
}

function EatBubbleBadge({ text }: { text: string }) {
  const isLevelUp = text.toLowerCase().includes("niv");
  return (
    <div
      className={`pet-eat-bubble pointer-events-none absolute left-1/2 top-1 z-20 -translate-x-1/2 whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-bold tracking-wide shadow-md ${
        isLevelUp
          ? "border-[#F6D36B] bg-[#2C2412]/95 text-[#FFE89E]"
          : "border-[#E5C886]/80 bg-[#15282B]/92 text-[#FFF7E6]"
      }`}
      aria-hidden="true"
    >
      {text}
    </div>
  );
}

export function PetSprite({
  state,
  expression,
  facing,
  scale = 1,
  dragTiltDeg = 0,
  eatBubbleText,
  headOnly = false,
  className = "",
}: PetSpriteProps) {
  const isSit = state === "sit";
  const isSleep = state === "sleep";
  const isEat = state === "eat";
  const isHappy = state === "happy" || expression === "happy";

  const stageStyle: CSSProperties = {
    transform: `scale(${scale})`,
  };

  const facingStyle: CSSProperties = {
    transform: `scaleX(${facing})`,
  };

  const bodyDragStyle: CSSProperties | undefined =
    state === "drag" || Math.abs(dragTiltDeg) > 0.1
      ? {
          transformOrigin: "49.7% 97.1%",
          transform: `rotate(${dragTiltDeg * 0.85}deg)`,
        }
      : undefined;

  const headDragStyle: CSSProperties | undefined =
    state === "drag" || Math.abs(dragTiltDeg) > 0.1
      ? {
          transform: `translate3d(${dragTiltDeg * 0.28}px, 0, 0) rotate(${dragTiltDeg * -0.45}deg)`,
        }
      : undefined;

  return (
    <div
      className={`pet-stage pet-state-${state} ${className}`.trim()}
      style={stageStyle}
      data-pet-state={state}
      data-pet-expression={expression}
    >
      <div className="pet-facing" style={facingStyle}>
        {headOnly ? (
          <>
            <img
              src="/pet/particles.png"
              alt=""
              draggable={false}
              className="pet-layer pet-particles-layer"
            />
            <div className="pet-head-rig">
              <img
                src="/pet/pigtail-left.png"
                alt=""
                draggable={false}
                className="pet-layer pet-pigtail-left"
              />
              <img
                src="/pet/pigtail-right.png"
                alt=""
                draggable={false}
                className="pet-layer pet-pigtail-right"
              />
              <img
                src="/pet/head.png"
                alt="Compagnon Petit Planet"
                draggable={false}
                className="pet-layer"
              />
              <FaceExpressionSvg
                expression={expression}
                showSparkles={isHappy}
                isRunning={false}
              />
            </div>
          </>
        ) : isSit ? (
          <>
            <img
              src="/pet/particles.png"
              alt=""
              draggable={false}
              className="pet-layer pet-particles-layer"
            />
            <img
              src="/pet/pose-sit.png"
              alt="Compagnon assis"
              draggable={false}
              className="pet-layer pet-pose-layer"
            />
          </>
        ) : isSleep ? (
          <img
            src="/pet/pose-sleep.png"
            alt="Compagnon endormi"
            draggable={false}
            className="pet-layer pet-pose-layer"
          />
        ) : (
          <>
            {/* Speed lines & dust puffs when sprinting */}
            {state === "run" && <RunEffectsSvg />}

            {/* Ambient butterfly, leaves & dandelion */}
            <img
              src="/pet/particles.png"
              alt=""
              draggable={false}
              className="pet-layer pet-particles-layer"
            />

            {/* Cloak body with pendulum drag wrapper */}
            <div className="pet-layer" style={bodyDragStyle}>
              <img
                src="/pet/body.png"
                alt=""
                draggable={false}
                className="pet-layer pet-body-layer"
              />
            </div>

            {/* Floating head rig (pigtails behind head, SVG expressions locked to head) */}
            <div className="pet-layer" style={headDragStyle}>
              <div className="pet-head-rig">
                <img
                  src="/pet/pigtail-left.png"
                  alt=""
                  draggable={false}
                  className="pet-layer pet-pigtail-left"
                />
                <img
                  src="/pet/pigtail-right.png"
                  alt=""
                  draggable={false}
                  className="pet-layer pet-pigtail-right"
                />
                <img
                  src="/pet/head.png"
                  alt="Compagnon Petit Planet"
                  draggable={false}
                  className="pet-layer"
                />
                <FaceExpressionSvg
                  expression={expression}
                  showSparkles={isHappy}
                  isRunning={state === "run"}
                />
                {isEat && <EatTreatSvg />}
              </div>
            </div>
          </>
        )}
      </div>

      {/* Un-mirrored overlays so text always reads cleanly */}
      {isSleep && <SleepZzzSvg />}
      {isEat && <EatBubbleBadge text={eatBubbleText || "Miam !"} />}
    </div>
  );
}
