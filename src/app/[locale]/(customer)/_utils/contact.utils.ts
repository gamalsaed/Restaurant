// WhatsApp needs the country code, and only mobiles have it: a landline or a short number gives null
export function getWhatsAppUrl(phoneNumber: string) {
    const mobile = phoneNumber.match(/^(?:\+?20|0)(1\d{9})$/)?.[1];
    return mobile ? `https://wa.me/20${mobile}` : null;
}

export const getMapUrl = (address: string) =>
    `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
