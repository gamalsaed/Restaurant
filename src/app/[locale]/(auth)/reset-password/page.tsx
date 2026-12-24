import { Suspense } from "react";
import ResetPasswordForm from "./_components/reset-password-form";

export default function Page() {
    // The form reads the token from the URL, so it can't be prerendered
    return (
        <Suspense>
            <ResetPasswordForm />
        </Suspense>
    );
}
