import { cn } from "@/lib/utils";

/** What the chef reacts to on the login form. */
export type MascotMood = "idle" | "email" | "cover" | "peek" | "error" | "success";

const SKIN = "#f7cfa6";
const SKIN_LINE = "#d99a6c";
const INK = "#3b2a22";

const MOUTHS: Record<MascotMood, React.ReactNode> = {
  idle: <path d="M53 86 Q60 91 67 86" fill="none" stroke={INK} strokeWidth="2.2" strokeLinecap="round" />,
  email: <path d="M53 86 Q60 91 67 86" fill="none" stroke={INK} strokeWidth="2.2" strokeLinecap="round" />,
  cover: <ellipse cx="60" cy="87" rx="3" ry="3.4" fill={INK} />,
  peek: <path d="M55 87 Q60 89 65 87" fill="none" stroke={INK} strokeWidth="2.2" strokeLinecap="round" />,
  error: <path d="M53 89 Q60 83 67 89" fill="none" stroke={INK} strokeWidth="2.2" strokeLinecap="round" />,
  success: <path d="M51 84 Q60 96 69 84 Z" fill="#9f1d2c" stroke={INK} strokeWidth="1.6" strokeLinejoin="round" />,
};

/** Hand offsets from their resting place at the bottom edge. */
const HANDS: Record<MascotMood, { left: [number, number]; right: [number, number] }> = {
  idle: { left: [0, 0], right: [0, 0] },
  email: { left: [0, 0], right: [0, 0] },
  error: { left: [0, 0], right: [0, 0] },
  success: { left: [-4, -8], right: [4, -8] },
  cover: { left: [9, -52], right: [-9, -52] },
  peek: { left: [4, -36], right: [-9, -52] },
};

/**
 * A small chef that reacts to the login form.
 * `look` is -1 (left) to 1 (right) and moves the eyes while typing the email.
 */
export function LoginMascot({ mood, look = 0, className }: { mood: MascotMood; look?: number; className?: string }) {
  const eyeX = mood === "email" ? Math.max(-1, Math.min(1, look)) * 4 : 0;
  const eyeY = mood === "email" ? 2.5 : mood === "error" ? 1.5 : 0;
  const hands = HANDS[mood];

  return (
    <svg
      viewBox="0 0 120 120"
      aria-hidden
      className={cn("lg-anim overflow-hidden", mood === "error" && "lg-shake", className)}
    >
      <g className="lg-bob">
        {/* Ears and head */}
        <circle cx="28" cy="70" r="6" fill={SKIN} stroke={SKIN_LINE} strokeWidth="1.5" />
        <circle cx="92" cy="70" r="6" fill={SKIN} stroke={SKIN_LINE} strokeWidth="1.5" />
        <circle cx="60" cy="68" r="32" fill={SKIN} stroke={SKIN_LINE} strokeWidth="1.5" />

        {/* Neckerchief */}
        <path d="M45 97 L60 108 L75 97 Q60 102 45 97 Z" fill="#dc2626" />

        {/* Chef hat */}
        <g fill="#ffffff" stroke="#cbd5e1" strokeWidth="1.5">
          <circle cx="44" cy="25" r="11" />
          <circle cx="76" cy="25" r="11" />
          <circle cx="60" cy="18" r="14" />
          <rect x="38" y="28" width="44" height="13" rx="3" />
        </g>
        <path d="M41 29 h38" stroke="#ffffff" strokeWidth="4" />

        {/* Cheeks */}
        <ellipse cx="40" cy="78" rx="5.5" ry="3.5" fill="#f08a8a" opacity={mood === "error" ? 0.25 : 0.5} />
        <ellipse cx="80" cy="78" rx="5.5" ry="3.5" fill="#f08a8a" opacity={mood === "error" ? 0.25 : 0.5} />

        {/* Eyes: happy arcs on success, otherwise round pupils that follow the email text. */}
        {mood === "success" ? (
          <g fill="none" stroke={INK} strokeWidth="2.6" strokeLinecap="round">
            <path d="M43 66 Q48 60 53 66" />
            <path d="M67 66 Q72 60 77 66" />
          </g>
        ) : (
          <g className="lg-eyes" style={{ transform: `translate(${eyeX}px, ${eyeY}px)` }}>
            <g className="lg-blink">
              <ellipse cx="48" cy="64" rx="4.2" ry="5" fill={INK} />
              <ellipse cx="72" cy="64" rx="4.2" ry="5" fill={INK} />
              <circle cx="49.5" cy="62" r="1.4" fill="#ffffff" />
              <circle cx="73.5" cy="62" r="1.4" fill="#ffffff" />
            </g>
          </g>
        )}

        {/* Eyebrows drop when the login fails. */}
        <g stroke={INK} strokeWidth="2.2" strokeLinecap="round" fill="none">
          <path d={mood === "error" ? "M42 55 L53 57" : "M42 55 Q48 51 53 54"} />
          <path d={mood === "error" ? "M78 55 L67 57" : "M67 54 Q72 51 78 55"} />
        </g>

        {/* Nose, moustache and mouth */}
        <ellipse cx="60" cy="74" rx="3.5" ry="2.8" fill="#eaa27a" />
        <path
          d="M60 79 q-5 -4 -11 -1 q-3 2 -5 0 q3 6 10 4 q4 -1 6 -3 q2 2 6 3 q7 2 10 -4 q-2 2 -5 0 q-6 -3 -11 1 Z"
          fill="#5b3a29"
        />
        {MOUTHS[mood]}
      </g>

      {/* Hands rest at the bottom edge and rise to cover the eyes. */}
      <g className="lg-hand" style={{ transform: `translate(${hands.left[0]}px, ${hands.left[1]}px)` }}>
        <Hand x={39} />
      </g>
      <g className="lg-hand" style={{ transform: `translate(${hands.right[0]}px, ${hands.right[1]}px)` }}>
        <Hand x={81} />
      </g>
    </svg>
  );
}

function Hand({ x }: { x: number }) {
  return (
    <g>
      <rect x={x - 11} y="107" width="22" height="24" rx="10" fill={SKIN} stroke={SKIN_LINE} strokeWidth="1.5" />
      <g stroke={SKIN_LINE} strokeWidth="1.3" strokeLinecap="round">
        <path d={`M${x - 4} 108 v7`} />
        <path d={`M${x + 1} 107.5 v7`} />
        <path d={`M${x + 6} 109 v6`} />
      </g>
    </g>
  );
}
