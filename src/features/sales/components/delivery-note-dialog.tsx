"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Truck } from "lucide-react";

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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { createDeliveryNoteAction } from "../actions/deliveries";

interface DeliveryNoteOrderLine {
  id: string;
  productId: string;
  quantity: number;
  remainingToDeliver: number;
  product: { name: string; sku: string; unit?: { symbol: string } | null };
}

interface DeliveryNoteDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  order: {
    id: string;
    orderNumber: string;
    items: DeliveryNoteOrderLine[];
  };
  warehouses: { id: string; name: string; code: string }[];
  onSuccess?: () => void;
}

export function DeliveryNoteDialog({
  open,
  onOpenChange,
  order,
  warehouses,
  onSuccess,
}: DeliveryNoteDialogProps) {
  const t = useTranslations("sales.orders");

  const [warehouseId, setWarehouseId] = React.useState<string>(
    warehouses[0]?.id || ""
  );
  const [deliveryDate, setDeliveryDate] = React.useState<string>(
    new Date().toISOString().split("T")[0]
  );
  const [notes, setNotes] = React.useState<string>("");
  const [quantities, setQuantities] = React.useState<Record<string, number>>({});
  const [isSubmitting, setIsSubmitting] = React.useState<boolean>(false);

  React.useEffect(() => {
    if (!open) return;
    const defaults: Record<string, number> = {};
    for (const item of order.items) {
      defaults[item.id] = item.remainingToDeliver;
    }
    setQuantities(defaults);
    setNotes("");
    setDeliveryDate(new Date().toISOString().split("T")[0]);
    setWarehouseId((current) => current || warehouses[0]?.id || "");
  }, [open, order.items, warehouses]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!warehouseId) {
      toast.error(t("deliveryWarehouseRequired"));
      return;
    }

    const lines = order.items
      .map((item) => ({
        orderItemId: item.id,
        quantity: Number(quantities[item.id] || 0),
      }))
      .filter((line) => line.quantity > 0);

    if (lines.length === 0) {
      toast.error(t("deliveryEmptyLines"));
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await createDeliveryNoteAction({
        orderId: order.id,
        warehouseId,
        deliveryDate,
        notes: notes || undefined,
        items: lines,
      });

      if (res.ok) {
        toast.success(t("deliveryCreated", { number: res.data.noteNumber }));
        onOpenChange(false);
        onSuccess?.();
      } else {
        toast.error(res.error || t("deliveryFailed"));
      }
    } catch {
      toast.error(t("deliveryFailed"));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Truck className="h-5 w-5 text-primary" />
            <span>{t("createDeliveryNote")}</span>
          </DialogTitle>
          <DialogDescription>
            {t("deliveryDialogDescription", { orderNumber: order.orderNumber })}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 pt-2">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label>
                {t("deliveryWarehouse")} <span className="text-destructive">*</span>
              </Label>
              <Select value={warehouseId} onValueChange={(val) => setWarehouseId(val || "")}>
                <SelectTrigger>
                  <SelectValue placeholder={t("deliveryWarehousePlaceholder")} />
                </SelectTrigger>
                <SelectContent>
                  {warehouses.map((warehouse) => (
                    <SelectItem key={warehouse.id} value={warehouse.id}>
                      {warehouse.name} ({warehouse.code})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>{t("deliveryDate")}</Label>
              <Input
                type="date"
                value={deliveryDate}
                onChange={(e) => setDeliveryDate(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label className="text-sm font-semibold">{t("deliveryItems")}</Label>
            <div className="rounded-md border bg-card overflow-x-auto">
              <table className="w-full text-sm text-start">
                <thead className="bg-muted/50 border-b text-muted-foreground text-xs">
                  <tr>
                    <th className="py-2 px-3 text-start">{t("product")}</th>
                    <th className="py-2 px-3 text-center w-24">{t("orderedQty")}</th>
                    <th className="py-2 px-3 text-center w-24">{t("deliveredQty")}</th>
                    <th className="py-2 px-3 text-center w-24">{t("remainingQty")}</th>
                    <th className="py-2 px-3 text-center w-32">{t("deliverNowQty")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {order.items.map((item) => (
                    <tr key={item.id}>
                      <td className="py-2 px-3">
                        <div className="font-medium text-foreground">{item.product.name}</div>
                        <div className="text-xs text-muted-foreground font-mono">
                          {item.product.sku}
                        </div>
                      </td>
                      <td className="py-2 px-3 text-center font-mono text-muted-foreground">
                        {item.quantity} {item.product.unit?.symbol || ""}
                      </td>
                      <td className="py-2 px-3 text-center font-mono text-muted-foreground">
                        {Number(item.quantity) - Number(item.remainingToDeliver)}
                      </td>
                      <td className="py-2 px-3 text-center font-mono font-medium">
                        {item.remainingToDeliver}
                      </td>
                      <td className="py-2 px-3">
                        <Input
                          type="number"
                          min="0"
                          max={item.remainingToDeliver}
                          step="any"
                          value={quantities[item.id] ?? 0}
                          onChange={(e) =>
                            setQuantities((prev) => ({
                              ...prev,
                              [item.id]: parseFloat(e.target.value) || 0,
                            }))
                          }
                          className="h-8 text-center font-mono font-bold"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>{t("notes")}</Label>
            <Textarea
              placeholder={t("deliveryNotesPlaceholder")}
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
              {t("cancel")}
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? t("deliverySubmitting") : t("deliveryConfirm")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
