type EmailTemplateProps = {
    url: string;
};

// Email apps can't read our CSS variables, so these are copied from globals.css
const colors = {
    background: "#FAF8F5",
    foreground: "#291A14",
    card: "#FFFFFF",
    primary: "#AD1719",
    primaryForeground: "#FFFFFF",
    mutedForeground: "#6F5750",
    border: "#E5D9CD",
};

const fontFamily = "Cairo, Tahoma, Arial, sans-serif";

// Always Arabic, even if the customer uses the English site.
// Tables and inline styles because Outlook and Gmail ignore most modern CSS
export function EmailTemplate({ url }: EmailTemplateProps) {
    return (
        <table
            role="presentation"
            lang="ar"
            dir="rtl"
            width="100%"
            cellPadding={0}
            cellSpacing={0}
            style={{ backgroundColor: colors.background, fontFamily }}
        >
            <tbody>
                <tr>
                    <td align="center" style={{ padding: "32px 16px" }}>
                        <table
                            role="presentation"
                            dir="rtl"
                            width="100%"
                            cellPadding={0}
                            cellSpacing={0}
                            style={{
                                maxWidth: "560px",
                                backgroundColor: colors.card,
                                border: `1px solid ${colors.border}`,
                                borderRadius: "14px",
                                borderCollapse: "separate",
                            }}
                        >
                            <tbody>
                                <tr>
                                    <td align="right" style={{ padding: "32px", color: colors.foreground, fontFamily }}>
                                        <p style={{ margin: "0 0 16px", fontSize: "14px", lineHeight: "20px", fontWeight: 600, color: colors.primary }}>
                                            حساب العميل
                                        </p>

                                        <h1 style={{ margin: "0 0 16px", fontSize: "30px", lineHeight: "42px", fontWeight: 700, color: colors.foreground }}>
                                            غيّر كلمة المرور
                                        </h1>

                                        <p style={{ margin: "0 0 24px", fontSize: "16px", lineHeight: "26px", color: colors.mutedForeground }}>
                                            وصلنا طلب لتغيير كلمة مرور حسابك. دوس على الزرار عشان تختار كلمة مرور جديدة. اللينك شغال لمدة ٣٠ دقيقة.
                                        </p>

                                        <table role="presentation" width="100%" cellPadding={0} cellSpacing={0}>
                                            <tbody>
                                                <tr>
                                                    <td align="center" style={{ backgroundColor: colors.primary, borderRadius: "10px" }}>
                                                        <a
                                                            href={url}
                                                            style={{
                                                                display: "block",
                                                                padding: "12px 24px",
                                                                fontFamily,
                                                                fontSize: "16px",
                                                                lineHeight: "24px",
                                                                fontWeight: 600,
                                                                color: colors.primaryForeground,
                                                                textDecoration: "none",
                                                            }}
                                                        >
                                                            اختار كلمة مرور جديدة
                                                        </a>
                                                    </td>
                                                </tr>
                                            </tbody>
                                        </table>

                                        <p style={{ margin: "24px 0 8px", fontSize: "14px", lineHeight: "22px", color: colors.mutedForeground }}>
                                            لو الزرار مش شغال، افتح اللينك ده:
                                        </p>

                                        <p dir="ltr" style={{ margin: 0, fontSize: "14px", lineHeight: "22px", textAlign: "right", wordBreak: "break-all" }}>
                                            <a href={url} style={{ color: colors.primary }}>
                                                {url}
                                            </a>
                                        </p>

                                        <p style={{ margin: "24px 0 0", paddingTop: "24px", borderTop: `1px solid ${colors.border}`, fontSize: "14px", lineHeight: "22px", color: colors.mutedForeground }}>
                                            لو مطلبتش تغيير كلمة المرور، تجاهل الرسالة دي.
                                        </p>
                                    </td>
                                </tr>
                            </tbody>
                        </table>
                    </td>
                </tr>
            </tbody>
        </table>
    );
}
