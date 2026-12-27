import clsx from "clsx";
import { tapSound } from "@/lib/audio/ui-sounds";

export function SoundButton({ className, onClick, ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      className={clsx("arcade-sound-btn", className)}
      onClick={(event) => {
        tapSound();
        onClick?.(event);
      }}
      {...rest}
    />
  );
}
