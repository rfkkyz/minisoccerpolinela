import React, { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

/**
 * AnimatedText component with breathing wave animation.
 * Splits text into words and letters, applying a progressive delay from center outward.
 * Works seamlessly with both variable fonts and static fonts (like Zen Dots).
 */
export function AnimatedText({
  text,
  fontSize,
  minWeight = 300,
  maxWeight = 800,
  animationDuration = 1.8,
  delayMultiplier = 0.05,
  className = "",
  charClassName = "",
  style = {},
  as: Component = "span",
}) {
  const containerRef = useRef(null);

  useEffect(() => {
    if (!containerRef.current) return;

    const spans = containerRef.current.querySelectorAll(".anim-char");
    const numLetters = spans.length;

    spans.forEach((span, i) => {
      const mappedIndex = i - numLetters / 2;
      span.style.animationDelay = `${mappedIndex * delayMultiplier}s`;
    });
  }, [text, delayMultiplier]);

  // Split text into words to prevent unnatural mid-word wrapping on smaller screens
  const words = (text || "").split(" ");

  return (
    <Component
      ref={containerRef}
      aria-label={text}
      className={cn("inline-block", className)}
      style={{
        fontSize: fontSize
          ? typeof fontSize === "number"
            ? `${fontSize}px`
            : fontSize
          : undefined,
        fontFeatureSettings: '"wght"',
        ...style,
      }}
    >
      {words.map((word, wIdx) => (
        <React.Fragment key={wIdx}>
          <span className="inline-block whitespace-nowrap">
            {word.split("").map((char, cIdx) => (
              <span
                key={cIdx}
                className={cn(
                  "anim-char inline-block will-change-transform",
                  charClassName
                )}
                aria-hidden="true"
                style={{
                  animation: `breathWave ${animationDuration}s alternate cubic-bezier(0.37, 0, 0.63, 1) infinite`,
                  animationFillMode: "both",
                  fontVariationSettings: `"wght" ${minWeight}`,
                }}
              >
                {char}
              </span>
            ))}
          </span>
          {wIdx < words.length - 1 && <span className="inline-block">&nbsp;</span>}
        </React.Fragment>
      ))}

      <style>{`
        @keyframes breathWave {
          0% {
            font-variation-settings: "wght" ${minWeight};
            transform: translateY(0px) scale(1);
            opacity: 0.9;
          }
          50% {
            opacity: 0.96;
          }
          100% {
            font-variation-settings: "wght" ${maxWeight};
            transform: translateY(-4px) scale(1.035);
            opacity: 1;
            filter: drop-shadow(0 4px 14px rgba(18, 161, 80, 0.28));
          }
        }
      `}</style>
    </Component>
  );
}

export default AnimatedText;

