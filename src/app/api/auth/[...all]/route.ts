import { toNextJsHandler } from "better-auth/next-js";
import { requireUser } from "@/lib/api-auth";
import { ApiError, handleApiError } from "@/lib/api-error";
import { auth } from "@/lib/auth";

const handler = toNextJsHandler(auth);

// A blocked account can still sign out or switch to another account
const openPaths = [
    "/api/auth/get-session",
    "/api/auth/sign-out",
    "/api/auth/sign-in/email",
    "/api/auth/sign-in/username",
    "/api/auth/sign-up/email",
];

// Better Auth only checks bans at sign-in, so an open session could still change the profile or password
async function refuseBlocked(request: Request) {
    if (openPaths.includes(new URL(request.url).pathname)) return null;

    try {
        await requireUser();
    } catch (error) {
        // Guests go through, Better Auth checks the session where it needs one
        if (error instanceof ApiError && error.status === 401) return null;
        return handleApiError(error);
    }
    return null;
}

export async function GET(request: Request) {
    return (await refuseBlocked(request)) ?? handler.GET(request);
}

export async function POST(request: Request) {
    return (await refuseBlocked(request)) ?? handler.POST(request);
}
