import type { FieldError } from "react-hook-form";

type ErrorFieldProps = {
    id?: string;
    error?: FieldError;
};

export function ErrorField({ id, error }: ErrorFieldProps) {
    if (!error?.message) return null;

    return (
        <p id={id} role="alert" className="text-xs leading-4.5 font-bold text-destructive">
            {error.message}
        </p>
    );
}
