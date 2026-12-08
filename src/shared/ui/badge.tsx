import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "@/shared/styles/cn";

const badgeVariants = cva(
  "inline-flex w-fit items-center gap-1.5 border border-solid text-xs leading-snug",
  {
    variants: {
      variant: {
        default: "border-transparent bg-primary text-primary-foreground",
        secondary: "border-border bg-secondary text-secondary-foreground",
        outline: "border-input bg-transparent text-foreground",
        grade: "border-border bg-secondary text-muted-foreground",
      },
      shape: {
        pill: "rounded-full px-2.5 py-1 font-medium",
        compact: "rounded-sm px-2 py-0.5 font-normal",
      },
    },
    defaultVariants: { variant: "secondary", shape: "pill" },
  },
);

function Badge({
  className,
  variant,
  shape,
  asChild = false,
  ...props
}: ComponentProps<"span"> & VariantProps<typeof badgeVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot : "span";
  return (
    <Comp
      data-slot="badge"
      className={cn(badgeVariants({ variant, shape }), className)}
      {...props}
    />
  );
}

/** @public Part of the design-system kit; not every variant helper is consumed yet. */
export { Badge, badgeVariants };
