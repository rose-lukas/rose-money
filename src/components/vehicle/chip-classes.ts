/**
 * Class string for a radio "chip" label (>= 44 px target). The `<input>` is a
 * visually hidden `peer` sibling placed before this span (UX §6 common rules).
 */
export const chipClass =
  "flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-input bg-background px-3 py-2 text-center text-base transition-colors sm:text-sm " +
  "peer-checked:border-primary peer-checked:bg-primary peer-checked:text-primary-foreground " +
  "peer-focus-visible:ring-3 peer-focus-visible:ring-ring/50 hover:bg-muted peer-checked:hover:bg-primary/90";

/** Native `<textarea>` / `<select>` styling matching `Input`. */
export const fieldClass =
  "w-full min-w-0 rounded-lg border border-input bg-background px-3 py-2 text-base transition-colors outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 sm:text-sm dark:bg-input/30";
