"use client";

import React, { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { useTranslations } from "next-intl";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { z } from "zod";
import {
  createRoleAction,
  updateRoleAction,
} from "@/features/auth/actions/roles";
import { Loader2 } from "lucide-react";

const roleDialogSchema = z.object({
  name: z.string().min(2, "اسم الدور يجب أن يكون حرفين على الأقل"),
  description: z.string().optional(),
});

type RoleDialogInput = z.infer<typeof roleDialogSchema>;

export interface RoleToEdit {
  id: string;
  name: string;
  description: string | null;
}

interface RoleFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  roleToEdit?: RoleToEdit | null;
}

export function RoleFormDialog({
  open,
  onOpenChange,
  roleToEdit,
}: RoleFormDialogProps) {
  const t = useTranslations("roles");
  const tCommon = useTranslations("common");
  const isEditing = Boolean(roleToEdit);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<RoleDialogInput>({
    resolver: zodResolver(roleDialogSchema),
    values: roleToEdit
      ? { name: roleToEdit.name, description: roleToEdit.description ?? "" }
      : { name: "", description: "" },
  });

  const errorMessage = (code: string) => {
    switch (code) {
      case "RESERVED_ROLE_NAME":
        return t("errorReservedName");
      case "DUPLICATE_ROLE_NAME":
        return t("errorDuplicateName");
      case "VALIDATION_ERROR":
        return t("errorValidation");
      default:
        return tCommon("error");
    }
  };

  const onSubmit = async (data: RoleDialogInput) => {
    setIsSubmitting(true);
    try {
      const payload = {
        name: data.name.trim(),
        description: data.description?.trim() || undefined,
      };

      const res =
        isEditing && roleToEdit
          ? await updateRoleAction({ id: roleToEdit.id, ...payload })
          : await createRoleAction(payload);

      if (res.ok) {
        toast.success(isEditing ? t("roleUpdated") : t("roleCreated"));
        onOpenChange(false);
        reset();
      } else {
        toast.error(errorMessage(res.error));
      }
    } catch {
      toast.error(tCommon("error"));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader className="text-start">
          <DialogTitle>
            {isEditing ? t("editRole") : t("addRole")}
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="space-y-2 text-start">
            <Label htmlFor="roleName">{t("roleName")}</Label>
            <Input
              id="roleName"
              placeholder={t("roleNamePlaceholder")}
              {...register("name")}
            />
            {errors.name && (
              <p className="text-xs text-destructive">{errors.name.message}</p>
            )}
          </div>

          <div className="space-y-2 text-start">
            <Label htmlFor="roleDescription">{t("description")}</Label>
            <Textarea
              id="roleDescription"
              rows={3}
              placeholder={t("descriptionPlaceholder")}
              {...register("description")}
            />
          </div>

          {!isEditing && (
            <p className="rounded-md bg-muted/50 p-3 text-xs text-muted-foreground">
              {t("permissionsAfterCreate")}
            </p>
          )}

          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isSubmitting}
            >
              {tCommon("cancel")}
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? (
                <>
                  <Loader2 className="me-2 h-4 w-4 animate-spin" />
                  {tCommon("loading")}
                </>
              ) : (
                tCommon("save")
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
