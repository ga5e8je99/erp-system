"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ComboboxAsync } from "@/components/shared/combobox-async";
import {
  PurchasingLineItemsEditor,
  PurchasingLineItemState,
} from "./purchasing-line-items-editor";
import {
  createPurchaseInvoiceAction,
  updatePurchaseInvoiceAction,
} from "../actions/invoices";
import type { PurchaseInvoicePayload } from "../types";

interface PurchaseInvoiceFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  invoice?: PurchaseInvoicePayload | null;
  onSuccess?: () => void;
}

export function PurchaseInvoiceFormDialog({
  open,
  onOpenChange,
  invoice,
  onSuccess,
}: PurchaseInvoiceFormDialogProps) {
  const t = useTranslations("purchasing.invoices");
  const isEditing = Boolean(invoice?.id);

  const [supplierId, setSupplierId] = React.useState<string>("");
  const [poId, setPoId] = React.useState<string>("");
  const [receiptId, setReceiptId] = React.useState<string>("");
  const [matchOptions, setMatchOptions] = React.useState<{
    orders: Array<{ id: string; poNumber: string }>;
    receipts: Array<{ id: string; receiptNumber: string; poId: string | null; outstandingQuantity: number }>;
  }>({ orders: [], receipts: [] });
  const [dueDate, setDueDate] = React.useState<string>("");
  const [notes, setNotes] = React.useState<string>("");
  const [discount, setDiscount] = React.useState<number>(0);
  const [items, setItems] = React.useState<PurchasingLineItemState[]>([]);
  const [isSubmitting, setIsSubmitting] = React.useState<boolean>(false);

  React.useEffect(() => {
    if (open) {
      if (invoice) {
        setSupplierId(invoice.supplierId);
        setPoId(invoice.poId || "");
        setReceiptId(invoice.receiptId || "");
        setDueDate(
          new Date(invoice.dueDate).toISOString().split("T")[0]
        );
        setNotes(invoice.notes || "");
        setDiscount(invoice.discount || 0);
        setItems(
          invoice.items.map((i) => ({
            id: i.id,
            productId: i.productId,
            productName: i.product.name,
            sku: i.product.sku,
            unitSymbol: i.product.unit?.symbol || "",
            quantity: i.quantity,
            unitPrice: i.unitPrice,
            discount: i.discount || 0,
            taxRate: i.taxRate,
          }))
        );
      } else {
        setSupplierId("");
        setPoId("");
        setReceiptId("");
        // Default due date: +30 days
        const d = new Date();
        d.setDate(d.getDate() + 30);
        setDueDate(d.toISOString().split("T")[0]);
        setNotes("");
        setDiscount(0);
        setItems([
          {
            id: `line-${Date.now()}`,
            productId: "",
            productName: "",
            unitSymbol: "",
            quantity: 1,
            unitPrice: 0,
            discount: 0,
            taxRate: 14,
          },
        ]);
      }
    }
  }, [open, invoice]);

  const loadSupplierOptions = React.useCallback(async (query: string) => {
    try {
      const res = await fetch(
        `/api/purchasing/suppliers/search?q=${encodeURIComponent(query)}`
      );
      if (!res.ok) return [];
      const data = await res.json();
      return (data.items || []).map((s: { value: string; label: string }) => ({
        value: s.value,
        label: s.label,
      }));
    } catch {
      return [];
    }
  }, []);

  React.useEffect(() => {
    async function loadMatchOptions() {
      if (!open || !supplierId) {
        setMatchOptions({ orders: [], receipts: [] });
        return;
      }
      try {
        const res = await fetch(
          `/api/purchasing/match-options?supplierId=${encodeURIComponent(supplierId)}`
        );
        if (!res.ok) return;
        const data = await res.json();
        setMatchOptions({
          orders: data.orders || [],
          receipts: data.receipts || [],
        });
      } catch {
        setMatchOptions({ orders: [], receipts: [] });
      }
    }
    loadMatchOptions();
  }, [open, supplierId]);

  const visibleReceipts = poId
    ? matchOptions.receipts.filter((receipt) => receipt.poId === poId)
    : matchOptions.receipts;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!supplierId) {
      toast.error("يرجى اختيار المورد أولاً");
      return;
    }

    if (!dueDate) {
      toast.error("يرجى تحديد تاريخ استحقاق الفاتورة");
      return;
    }

    const validItems = items.filter((i) => i.productId && i.quantity > 0);
    if (validItems.length === 0) {
      toast.error("يرجى إضافة صنف واحد على الأقل في الفاتورة");
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        supplierId,
        poId: poId || null,
        receiptId: receiptId || null,
        dueDate,
        discount,
        notes: notes || null,
        items: validItems.map((i) => ({
          productId: i.productId,
          quantity: i.quantity,
          unitPrice: i.unitPrice,
          discount: i.discount,
          taxRate: i.taxRate,
        })),
      };

      if (isEditing && invoice?.id) {
        const res = await updatePurchaseInvoiceAction({
          ...payload,
          id: invoice.id,
        });
        if (res.ok) {
          toast.success("تم تحديث فاتورة المشتريات بنجاح");
          onOpenChange(false);
          onSuccess?.();
        } else {
          toast.error(res.error || "فشل تحديث الفاتورة");
        }
      } else {
        const res = await createPurchaseInvoiceAction(payload);
        if (res.ok) {
          toast.success("تم إنشاء فاتورة المشتريات بنجاح مسودة");
          onOpenChange(false);
          onSuccess?.();
        } else {
          toast.error(res.error || "فشل إنشاء الفاتورة");
        }
      }
    } catch {
      toast.error("حدث خطأ غير متوقع");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {isEditing ? t("editInvoice") : t("addInvoice")}
          </DialogTitle>
          <DialogDescription>
            {isEditing
              ? "تعديل بنود وتفاصيل فاتورة المشتريات المسودة."
              : "تسجيل فاتورة مشتريات مورد جديدة. ترحيل الفاتورة لاحقاً سينشئ قيد اليومية المحاسبي ويزيد رصيد المورد."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 pt-2">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label>
                {t("supplier")} <span className="text-destructive">*</span>
              </Label>
              <ComboboxAsync
                value={supplierId}
                onChange={(val) => setSupplierId(val || "")}
                loadOptions={loadSupplierOptions}
                placeholder={t("selectSupplier")}
                initialOption={
                  invoice?.supplier
                    ? { value: invoice.supplier.id, label: invoice.supplier.name }
                    : undefined
                }
                className="w-full"
              />
            </div>

            <div className="space-y-1.5">
              <Label>
                {t("dueDate")} <span className="text-destructive">*</span>
              </Label>
              <Input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label>{t("matchedOrder")}</Label>
              <Select
                value={poId || "none"}
                onValueChange={(val) => {
                  const next = !val || val === "none" ? "" : val;
                  setPoId(next);
                  setReceiptId("");
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder={t("noMatchedOrder")} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">{t("noMatchedOrder")}</SelectItem>
                  {matchOptions.orders.map((order) => (
                    <SelectItem key={order.id} value={order.id}>
                      {order.poNumber}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-[11px] text-muted-foreground">{t("matchedOrderHint")}</p>
            </div>

            <div className="space-y-1.5">
              <Label>{t("matchedReceipt")}</Label>
              <Select
                value={receiptId || "none"}
                onValueChange={(val) =>
                  setReceiptId(!val || val === "none" ? "" : val)
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder={t("noMatchedReceipt")} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">{t("noMatchedReceipt")}</SelectItem>
                  {visibleReceipts.map((receipt) => (
                    <SelectItem key={receipt.id} value={receipt.id}>
                      {receipt.receiptNumber}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-[11px] text-muted-foreground">{t("matchedReceiptHint")}</p>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>{t("lineItems")}</Label>
            <PurchasingLineItemsEditor
              items={items}
              onChange={setItems}
              documentDiscount={discount}
              onDocumentDiscountChange={setDiscount}
            />
          </div>

          <div className="space-y-1.5">
            <Label>{t("notes")}</Label>
            <Textarea
              placeholder="رقم فاتورة المورد الورقية، شروط الدفع، أو أي ملاحظات أخرى..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
            />
          </div>

          <DialogFooter className="gap-2 sm:gap-0 pt-3">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isSubmitting}
            >
              إلغاء
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting
                ? "جاري الحفظ..."
                : isEditing
                ? "حفظ التعديلات"
                : "حفظ الفاتورة مسودة"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
