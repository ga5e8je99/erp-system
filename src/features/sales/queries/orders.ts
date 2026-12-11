import { db } from "@/lib/db";
import { Prisma, SalesOrderStatus } from "@prisma/client";
import { serializeDecimals } from "@/lib/serialization";
import { clampPagination } from "@/lib/pagination";

export interface GetOrdersParams {
  page?: number;
  pageSize?: number;
  search?: string;
  customerId?: string;
  status?: SalesOrderStatus | "all";
}

export async function getOrders(params: GetOrdersParams = {}) {
  const { page, pageSize, skip, take } = clampPagination(params, 20);
  const {
    search,
    customerId,
    status = "all",
  } = params;

  const where: Prisma.SalesOrderWhereInput = {};

  if (status && status !== "all") {
    where.status = status as SalesOrderStatus;
  }

  if (customerId && customerId !== "all") {
    where.customerId = customerId;
  }

  if (search && search.trim() !== "") {
    const term = search.trim();
    where.OR = [
      { orderNumber: { contains: term, mode: "insensitive" } },
      { customer: { name: { contains: term, mode: "insensitive" } } },
      { notes: { contains: term, mode: "insensitive" } },
    ];
  }

  const [total, items] = await Promise.all([
    db.salesOrder.count({ where }),
    db.salesOrder.findMany({
      where,
      skip,
      take,
      orderBy: { issueDate: "desc" },
      include: {
        customer: { select: { id: true, name: true, code: true } },
        quotation: { select: { id: true, quotationNumber: true } },
        _count: { select: { items: true, invoices: true } },
      },
    }),
  ]);

  return serializeDecimals({
    items: items.map((o) => ({
      ...o,
      subtotal: Number(o.subtotal),
      tax: Number(o.tax),
      total: Number(o.total),
    })),
    pagination: {
      page,
      pageSize,
      total,
      totalPages: Math.ceil(total / pageSize),
    },
  });
}

export async function getOrderById(id: string) {
  const order = await db.salesOrder.findUnique({
    where: { id },
    include: {
      customer: true,
      quotation: true,
      invoices: {
        select: { id: true, invoiceNumber: true, status: true, total: true, paidAmount: true },
      },
      deliveryNotes: {
        orderBy: { deliveryDate: "desc" },
        select: {
          id: true,
          noteNumber: true,
          deliveryDate: true,
          notes: true,
          warehouse: { select: { id: true, name: true, code: true } },
          items: { select: { id: true, orderItemId: true, quantity: true } },
        },
      },
      items: {
        include: {
          product: {
            select: { id: true, name: true, sku: true, costPrice: true, unit: { select: { symbol: true } } },
          },
          deliveryItems: { select: { id: true, quantity: true } },
          invoiceItems: {
            where: { invoice: { status: { not: "VOID" } } },
            select: { id: true, quantity: true },
          },
        },
      },
    },
  });

  if (!order) return null;

  return serializeDecimals({
    ...order,
    subtotal: Number(order.subtotal),
    tax: Number(order.tax),
    total: Number(order.total),
    customer: {
      ...order.customer,
      creditLimit: Number(order.customer.creditLimit),
      balance: Number(order.customer.balance),
    },
    invoices: order.invoices.map((inv) => ({
      ...inv,
      total: Number(inv.total),
      paidAmount: Number(inv.paidAmount),
    })),
    items: order.items.map((item) => {
      const deliveredQuantity = item.deliveryItems.reduce(
        (sum, line) => sum + Number(line.quantity),
        0
      );
      const invoicedQuantity = item.invoiceItems.reduce(
        (sum, line) => sum + Number(line.quantity),
        0
      );
      const quantity = Number(item.quantity);

      return {
        ...item,
        quantity,
        unitPrice: Number(item.unitPrice),
        discount: Number(item.discount || 0),
        taxRate: Number(item.taxRate),
        taxAmount: Number(item.taxAmount),
        total: Number(item.total),
        deliveredQuantity,
        invoicedQuantity,
        remainingToDeliver: Math.max(0, quantity - deliveredQuantity),
        remainingToInvoice: Math.max(0, deliveredQuantity - invoicedQuantity),
      };
    }),
  });
}
