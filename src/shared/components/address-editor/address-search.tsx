"use client";

import { Autocomplete } from "@base-ui/react/autocomplete";
import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { useAddressSearch } from "@/shared/_hooks/use-geocoding";
import type { AddressSuggestion } from "@/shared/_types/geocoding.types";
import { mapTilerKey } from "@/shared/_utils/geocoding.utils";

export function AddressSearch({
  onSelect,
}: {
  onSelect: (suggestion: AddressSuggestion) => void;
}) {
  const t = useTranslations("AddressPage.search");
  const inputId = useId();
  const [value, setValue] = useState("");
  // Only what the customer typed, so picking a suggestion doesn't search for it again
  const [typed, setTyped] = useState("");
  const { suggestions, isSearching, isError, isActive } = useAddressSearch(typed);

  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={inputId}>{t("label")}</Label>
      <Autocomplete.Root
        items={suggestions}
        value={value}
        onValueChange={(newValue, { reason }) => {
          setValue(newValue);
          setTyped(reason === "item-press" ? "" : newValue);
        }}
        itemToStringValue={({ address }: AddressSuggestion) => address.formattedAddress}
        // MapTiler already filtered them
        filter={null}
      >
        <Autocomplete.Input
          id={inputId}
          disabled={!mapTilerKey}
          placeholder={t("placeholder")}
          render={<Input inputSize="lg" />}
        />
        <Autocomplete.Portal hidden={!isActive}>
          <Autocomplete.Positioner align="start" sideOffset={4} className="z-50">
            <Autocomplete.Popup
              aria-busy={isSearching || undefined}
              className="max-h-72 w-(--anchor-width) overflow-y-auto rounded-lg border border-border bg-popover p-1 text-sm text-popover-foreground shadow-floating"
            >
              <Autocomplete.Status>
                {isSearching && (
                  <span className="flex items-center gap-2 px-3 py-2.5 text-muted-foreground">
                    <Spinner />
                    {t("loading")}
                  </span>
                )}
                {!isSearching && isError && (
                  <span className="block px-3 py-2.5 text-destructive">{t("error")}</span>
                )}
                {!isSearching && !isError && suggestions.length === 0 && (
                  <span className="block px-3 py-2.5 text-muted-foreground">{t("empty")}</span>
                )}
              </Autocomplete.Status>
              <Autocomplete.List>
                {(suggestion: AddressSuggestion) => (
                  <Autocomplete.Item
                    key={suggestion.id}
                    value={suggestion}
                    onClick={() => onSelect(suggestion)}
                    className="cursor-pointer rounded-md px-3 py-2.5 outline-none data-highlighted:bg-cream"
                  >
                    {suggestion.address.formattedAddress}
                  </Autocomplete.Item>
                )}
              </Autocomplete.List>
            </Autocomplete.Popup>
          </Autocomplete.Positioner>
        </Autocomplete.Portal>
      </Autocomplete.Root>
    </div>
  );
}
