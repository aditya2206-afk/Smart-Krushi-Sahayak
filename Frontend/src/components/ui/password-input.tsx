import { useState, type ComponentProps } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Input } from "@/components/ui/input";
import { t } from "@/lib/skl/i18n";
import { cn } from "@/lib/utils";

export function PasswordInput({
  className,
  confirm = false,
  success = false,
  invalid = false,
  ...props
}: ComponentProps<typeof Input> & {
  confirm?: boolean;
  success?: boolean;
  invalid?: boolean;
}) {
  const [visible, setVisible] = useState(false);
  const showLabel = confirm ? t("Show confirm password") : t("Show password");
  const hideLabel = confirm ? t("Hide confirm password") : t("Hide password");

  return (
    <div className="relative">
      <Input
        {...props}
        type={visible ? "text" : "password"}
        className={cn(success || invalid ? "pr-16" : "pr-10", className)}
      />
      <button
        type="button"
        onClick={() => setVisible((current) => !current)}
        aria-label={visible ? hideLabel : showLabel}
        className="absolute top-1/2 right-3 -translate-y-1/2 text-muted-foreground hover:text-foreground"
      >
        {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  );
}
