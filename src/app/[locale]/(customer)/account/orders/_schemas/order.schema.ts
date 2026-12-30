import { z } from "zod";

export const orderNumberSchema = z.string()
  .regex(/^[1-9]\d{0,9}$/)
  .transform(Number)
  .pipe(z.int().positive().max(2_147_483_647));
