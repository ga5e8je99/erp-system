"use server";

import { revalidatePath } from "next/cache";
import { logger } from "@/lib/logger";
import { requirePermission } from "@/lib/rbac";
import { logAudit } from "@/lib/audit";
import { toSafeError } from "@/lib/safe-error";
import { deliveryNoteSchema, type DeliveryNoteInput } from "../schemas/sales";
import { createDeliveryNoteTransaction } from "../services/delivery-service";

export type ActionResult<T = unknown> =
  | { ok: true; data: T }
  | { ok: false; error: string; fieldErrors?: Record<string, string[]> };

/**
 * Raises a delivery note from a sales order. Delivery notes are the only path that
 * moves ordered goods out of stock, and they roll the order to FULFILLED once every
 * line has shipped in full.
 */
export async function createDeliveryNoteAction(
  input: DeliveryNoteInput
): Promise<ActionResult<{ id: string; noteNumber: string; orderStatus: string }>> {
  try {
    const parsed = deliveryNoteSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: "VALIDATION_ERROR",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }

    const { user: currentUser } = await requirePermission("sales.order.manage");
    const data = parsed.data;

    const result = await createDeliveryNoteTransaction({
      orderId: data.orderId,
      warehouseId: data.warehouseId,
      deliveryDate: data.deliveryDate ? new Date(data.deliveryDate) : new Date(),
      notes: data.notes?.trim() || null,
      items: data.items.map((line) => ({
        orderItemId: line.orderItemId,
        quantity: line.quantity,
      })),
      userId: currentUser.id,
    });

    await logAudit({
      action: "DELIVERY_NOTE_CREATE",
      entity: "DeliveryNote",
      entityId: result.deliveryNote.id,
      userId: currentUser.id,
      after: {
        noteNumber: result.deliveryNote.noteNumber,
        orderId: data.orderId,
        warehouseId: data.warehouseId,
        items: data.items,
        orderStatus: result.orderStatus,
      },
    });

    revalidatePath("/sales/orders");
    revalidatePath(`/sales/orders/${data.orderId}`);
    revalidatePath("/sales/deliveries");
    revalidatePath("/inventory/stock");
    revalidatePath("/inventory/movements");

    return {
      ok: true,
      data: {
        id: result.deliveryNote.id,
        noteNumber: result.deliveryNote.noteNumber,
        orderStatus: result.orderStatus,
      },
    };
  } catch (error) {
    logger.error({ err: error }, "createDeliveryNoteAction error:");
    return { ok: false, error: toSafeError(error, "INTERNAL_ERROR") };
  }
}
