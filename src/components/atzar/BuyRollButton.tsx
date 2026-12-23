"use client";

import { useId, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/client";
import { noStateRestore } from "@/components/ui/noStateRestore";

const ROLL_COST = 20;
const QUANTITIES = [1, 3, 5, 10];

export function BuyRollButton({ coins }: { coins: number }) {
  const t = useTranslations("atzar.dashboard.buy");
  const router = useRouter();
  const group = useId();
  const [quantity, setQuantity] = useState(1);
  // How many rolls the last purchase brought.
  const [bought, setBought] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const insufficientFunds = coins < ROLL_COST * quantity;

  function buy() {
    setError(null);
    setBought(null);
    startTransition(async () => {
      const supabase = createClient();
      const { error } = await supabase.rpc("buy_rolls", { quantity });
      if (error) {
        setError(error.message || t("genericError"));
      } else {
        setBought(quantity);
        router.refresh();
      }
    });
  }

  return (
    <div>
      <fieldset className="mb-3 flex gap-2" disabled={pending}>
        <legend className="mb-2 text-xs uppercase tracking-widest text-party-cream/50">
          {t("quantity")}
        </legend>
        {QUANTITIES.map((option) => (
          <label
            key={option}
            className="font-display cursor-pointer border border-atzar-gold/40 px-3 py-1 text-sm tabular-nums text-atzar-gold hover:border-atzar-gold has-checked:border-atzar-gold has-checked:bg-atzar-gold has-checked:text-atzar-black has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-atzar-gold-bright"
          >
            <input
              type="radio"
              name={group}
              value={option}
              checked={quantity === option}
              onChange={() => setQuantity(option)}
              className="sr-only"
            />
            {option}
          </label>
        ))}
      </fieldset>
      <button
        {...noStateRestore}
        onClick={buy}
        disabled={pending || insufficientFunds}
        className="font-display border border-atzar-gold px-5 py-2 text-xs uppercase tracking-widest text-atzar-gold hover:bg-atzar-gold hover:text-atzar-black disabled:opacity-50"
      >
        {t("button", { count: quantity, cost: ROLL_COST * quantity })}
      </button>
      {bought !== null && (
        <p className="mt-2 text-xs uppercase tracking-widest text-atzar-gold-bright">
          {t("success", { count: bought })}
        </p>
      )}
      {error && <p className="mt-2 text-xs text-atzar-red">{error}</p>}
    </div>
  );
}
