import * as React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useOnClickOutside } from "usehooks-ts";
import { cn } from "@/lib/utils";

const buttonVariants = {
  initial: {
    gap: 0,
    paddingLeft: ".6rem",
    paddingRight: ".6rem",
  },
  animate: (isSelected) => ({
    gap: isSelected ? ".45rem" : 0,
    paddingLeft: isSelected ? ".9rem" : ".6rem",
    paddingRight: isSelected ? ".9rem" : ".6rem",
  }),
};

const spanVariants = {
  initial: { width: 0, opacity: 0 },
  animate: { width: "auto", opacity: 1 },
  exit: { width: 0, opacity: 0 },
};

const transition = { delay: 0.05, type: "spring", bounce: 0.2, duration: 0.45 };

export function ExpandableTabs({
  tabs,
  className,
  activeColor = "text-[#0A803E]",
  onChange,
  value,
  onTabClick,
}) {
  const [internalSelected, setInternalSelected] = React.useState(0);
  const selected = value !== undefined ? value : internalSelected;
  const outsideClickRef = React.useRef(null);

  useOnClickOutside(outsideClickRef, () => {
    // Keep current selection or allow unselect if desired
  });

  const handleSelect = (index, tab) => {
    if (value === undefined) setInternalSelected(index);
    onChange?.(index);
    if (onTabClick) onTabClick(tab, index);
  };

  const Separator = () => (
    <div className="mx-1 h-[20px] w-[1px] bg-slate-200/80" aria-hidden="true" />
  );

  return (
    <div
      ref={outsideClickRef}
      className={cn(
        "flex items-center gap-1 rounded-full p-1 transition-all duration-300",
        className
      )}
    >
      {tabs.map((tab, index) => {
        if (tab.type === "separator") {
          return <Separator key={`separator-${index}`} />;
        }

        const Icon = tab.icon;
        const isSelected = selected === index;
        return (
          <motion.button
            key={tab.title}
            type="button"
            variants={buttonVariants}
            initial={false}
            animate="animate"
            custom={isSelected}
            onClick={() => handleSelect(index, tab)}
            transition={transition}
            className={cn(
              "relative flex items-center rounded-full h-8 sm:h-9 text-xs sm:text-[13px] font-medium transition-colors duration-200 cursor-pointer select-none",
              isSelected
                ? cn("bg-emerald-500/15 font-bold shadow-xs", activeColor)
                : "text-slate-600 hover:text-[#0E2A20] hover:bg-black/[0.04]"
            )}
          >
            <Icon size={17} className="shrink-0" />
            <AnimatePresence initial={false}>
              {isSelected && (
                <motion.span
                  variants={spanVariants}
                  initial="initial"
                  animate="animate"
                  exit="exit"
                  transition={transition}
                  className="overflow-hidden whitespace-nowrap"
                >
                  {tab.title}
                </motion.span>
              )}
            </AnimatePresence>
          </motion.button>
        );
      })}
    </div>
  );
}

export default ExpandableTabs;
