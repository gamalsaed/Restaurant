import { connection, type NextRequest } from "next/server";
import { requireCustomer } from "@/lib/api-auth";
import { handleApiError } from "@/lib/api-error";
import {
    addressChangesSchema,
    addressIdSchema,
    addressSchema,
} from "@/shared/_schemas/address.schema";
import {
    createCustomerAddress,
    deleteCustomerAddress,
    getCustomerAddresses,
    updateCustomerAddress,
} from "@/shared/_services/address.service";

// Protected, customers only

// Broken JSON becomes null, so it fails validation instead of giving a 500
const readBody = (request: NextRequest) => request.json().catch(() => null);
const readId = (request: NextRequest) =>
    addressIdSchema.parse(request.nextUrl.searchParams.get("id"));

export async function GET() {
    await connection();
    try {
        const { id: customerId } = await requireCustomer();

        return Response.json({ addresses: await getCustomerAddresses(customerId) });
    } catch (error) {
        return handleApiError(error);
    }
}

export async function POST(request: NextRequest) {
    try {
        const { id: customerId } = await requireCustomer();
        const data = addressSchema.parse(await readBody(request));

        const address = await createCustomerAddress(customerId, data);
        return Response.json({ address }, { status: 201 });
    } catch (error) {
        return handleApiError(error);
    }
}

export async function PATCH(request: NextRequest) {
    try {
        const { id: customerId } = await requireCustomer();
        const id = readId(request);
        const data = addressChangesSchema.parse(await readBody(request));

        const address = await updateCustomerAddress(customerId, id, data);
        return Response.json({ address });
    } catch (error) {
        return handleApiError(error);
    }
}

export async function DELETE(request: NextRequest) {
    try {
        const { id: customerId } = await requireCustomer();
        const id = readId(request);

        await deleteCustomerAddress(customerId, id);
        return Response.json({ id });
    } catch (error) {
        return handleApiError(error);
    }
}
