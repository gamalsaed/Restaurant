import { z } from "zod";
import prisma from "@/lib/prisma";

const bodySchema = z.object({ email: z.email() });

// Public: the forgot password page needs it before sign-in
export async function POST(request: Request) {
    const body = bodySchema.safeParse(await request.json().catch(() => null));
    if (!body.success) return Response.json({ error: "Invalid email" }, { status: 400 });

    // Better Auth saves emails in lowercase
    const user = await prisma.user.findUnique({
        where: { email: body.data.email.toLowerCase() },
        select: { id: true },
    });

    return Response.json({ exists: !!user });
}
