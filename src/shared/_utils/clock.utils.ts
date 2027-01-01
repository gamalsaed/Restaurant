// "HH:mm" for a formatter that writes it in UTC, so the restaurant's hours stay as they were typed
export function clockToDate(time: string) {
    const [hours, minutes] = time.split(":").map(Number);
    return new Date(Date.UTC(2000, 0, 1, hours, minutes));
}
