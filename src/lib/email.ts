import "server-only";

import { Resend } from "resend";

import { EmailTemplate } from "@/app/[locale]/(auth)/forget-password/_components/email-template";

export async function sendPasswordResetEmail(
    email: string,
    url: string,
) {
    const apiKey = process.env.RESEND_API_KEY;
    const from = process.env.RESEND_FROM;

    if (!apiKey || !from) {
        throw new Error("Missing Resend configuration");
    }

    // Next.js doesn't allow a normal import of react-dom/server here
    const { renderToStaticMarkup } = await import("react-dom/server");

    const resend = new Resend(apiKey);

    const { error } = await resend.emails.send({
        from,
        to: email,
        subject: "إعادة تعيين كلمة المرور",
        html: renderToStaticMarkup(EmailTemplate({ url })),
        text: [
            "وصلنا طلب لإعادة تعيين كلمة مرور حسابك.",
            "افتح الرابط التالي لاختيار كلمة مرور جديدة:",
            url,
            "لو أنت مطلبتش ده، تجاهل الرسالة.",
        ].join("\n\n"),
    });

    if (error) {
        console.log(error.message)
        throw new Error(error.message);
    }
}