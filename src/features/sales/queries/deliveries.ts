import { db } from "@/lib/db";
import { Prisma } from "@prisma/client";
import { serializeDecimals } from "@/lib/serialization";
import { clampPagination } from "@/lib/pagination";

export interface GetDeliveryNotesParams {
  page?: number;
  pageSize?: number;
  search?: string;
  orderId?: string;
  customerId?: string;
  warehouseId?: string;
  fromDate?: Date;
  toDate?: Date;
}

export async function getDeliveryNotes(params: GetDeliveryNotesParams = {}) {
  const { page, pageSize, skip, take } = clampPagination(params, 20);
  const { search, orderId, customerId, warehouseId, fromDate, toDate } = params;

  const where: Prisma.DeliveryNoteWhereInput = {};

  if (orderId) where.orderId = orderId;
  if (customerId) where.customerId = customerId;
  if (warehouseId) where.warehouseId = warehouseId;

  if (fromDate || toDate) {
    where.deliveryDate = {
      ...(fromDate ? { gte: fromDate } : {}),
      ...(toDate ? { lte: toDate } : {}),
    };
  }

  if (search && search.trim() !== "") {
    const term = search.trim();
    where.OR = [
      { noteNumber: { contains: term, mode: "insensitive" } },
      { customer: { name: { contains: term, mode: "insensitive" } } },
      { order: { orderNumber: { contains: term, mode: "insensitive" } } },
    ];
  }

  const [total, notes] = await Promise.all([
    db.deliveryNote.count({ where }),
    db.deliveryNote.findMany({
      where,
      skip,
      take,
      orderBy: { deliveryDate: "desc" },
      include: {
        customer: { select: { id: true, code: true, name: true } },
        warehouse: { select: { id: true, code: true, name: true } },
        order: { select: { id: true, orderNumber: true, status: true } },
        items: {
          select: {
            id: true,
            quantity: true,
            product: { select: { id: true, name: true, sku: true } },
          },
        },
      },
    }),
  ]);

  return serializeDecimals({
    items: notes.map((note) => ({
      id: note.id,
      noteNumber: note.noteNumber,
      deliveryDate: note.deliveryDate,
      notes: note.notes,
      customer: note.customer,
      warehouse: note.warehouse,
      order: note.order,
      items: note.items.map((item) => ({
        id: item.id,
        quantity: Number(item.quantity),
        product: item.product,
      })),
      totalQuantity: note.items.reduce(
        (sum, item) => sum + Number(item.quantity),
        0
      ),
    })),
    pagination: {
      page,
      pageSize,
      total,
      totalPages: Math.ceil(total / pageSize),
    },
  });
}
