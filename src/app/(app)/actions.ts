"use server";

import { revalidatePath } from "next/cache";
import { setActiveDivision } from "@/lib/auth";

/** Super-admin: switch the division they are operating on, then refresh the whole app. */
export async function switchDivision(divisionId: string) {
  await setActiveDivision(divisionId);
  revalidatePath("/", "layout");
}
